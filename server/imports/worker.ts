import type { Pool, PoolClient } from "pg";
import type { PgBoss, JobWithMetadata } from "pg-boss";
import { randomUUID } from "node:crypto";
import {
  createImportRepository,
  queueAdminTask,
  operationsQueue,
  adminAudit,
} from "./repository.ts";
import { createCompanyRepository } from "../companies/repository.ts";
import { createBoardRepository } from "../ats/repository.ts";
import { testConnection } from "../ats/tester.ts";
import type { AtsFetch } from "../ats/http.ts";
import type { ImportPreferences } from "../../src/shared/imports.ts";
import { withProviderSlot } from "../ats/provider-slots.ts";
type Task = JobWithMetadata<{ task_id: string }>;
export function createOperationsWorker(
  pool: Pool,
  boss: PgBoss,
  workerId: string,
  fetcher: AtsFetch = fetch,
) {
  const imports = createImportRepository(pool),
    active = new Map<string, { token: string; task: Task }>();
  async function scope(
    client: PoolClient,
    row: Record<string, any>,
    token: string,
  ) {
    await client.query(
      "select set_config('directapply.admin_task_id',$1,true),set_config('directapply.admin_task_token',$2,true),set_config('directapply.actor_id',$3,true)",
      [row.id, token, row.requested_by],
    );
    await client.query("select directapply_auth.assert_admin_task()");
  }
  async function heartbeat() {
    for (const [id, item] of active) {
      const valid = (
        await pool.query(
          "select 1 from public.admin_tasks where id=$1 and lease_token=$2 and status='running' and lease_expires_at>clock_timestamp() and not cancel_requested",
          [id, item.token],
        )
      ).rowCount;
      if (!valid) {
        await boss.fail(operationsQueue, item.task, { code: "LEASE_LOST" });
        continue;
      }
      if ((await boss.touch(operationsQueue, item.task)).affected)
        await pool.query(
          "update public.admin_tasks set lease_expires_at=clock_timestamp()+interval '60 seconds' where id=$1 and lease_token=$2 and lease_expires_at>clock_timestamp()",
          [id, item.token],
        );
    }
  }
  async function dispatch() {
    const client = await pool.connect();
    try {
      await client.query("begin");
      const pending = (
        await client.query(
          "select * from public.admin_tasks where status='pending' and enqueued_at is null order by created_at limit 100 for update skip locked",
        )
      ).rows;
      for (const row of pending) {
        if (row.cancel_requested) {
          await client.query(
            "update public.admin_tasks set status='cancelled',completed_at=clock_timestamp() where id=$1",
            [row.id],
          );
          continue;
        }
        await boss.send(
          operationsQueue,
          { task_id: row.id },
          {
            id: row.id,
            priority: row.priority,
            group: { id: "admin-operations" },
            retryLimit: 3,
            retryDelay: 300,
            retryBackoff: true,
            retryDelayMax: 3600,
            expireInSeconds: 180,
            heartbeatSeconds: 60,
            deleteAfterSeconds: 7776000,
            db: { executeSql: (sql, values) => client.query(sql, values) },
          },
        );
        await client.query(
          "update public.admin_tasks set enqueued_at=clock_timestamp() where id=$1",
          [row.id],
        );
      }
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
    await pool.query(
      "update public.admin_tasks t set status=case when j.state='failed' then 'failed' when j.state='cancelled' then 'cancelled' else 'retry' end,error_code=case when j.state='failed' then coalesce(t.error_code,'WORKER_LOST') else t.error_code end,completed_at=case when j.state in ('failed','cancelled') then clock_timestamp() else null end from directapply_queue.job j where j.id=t.id and j.name='admin-operations' and t.status in ('pending','running','retry') and (t.lease_expires_at is null or t.lease_expires_at<clock_timestamp()) and j.state in ('retry','failed','cancelled')",
    );
    const cancelled = (
      await pool.query(
        "select id from public.admin_tasks where cancel_requested and status in ('pending','retry') and enqueued_at is not null",
      )
    ).rows;
    for (const row of cancelled) {
      await boss.cancel(operationsQueue, row.id);
      await pool.query(
        "update public.admin_tasks set status='cancelled',completed_at=clock_timestamp() where id=$1 and status in ('pending','retry')",
        [row.id],
      );
    }
    await pool.query(
      "update public.company_import_batches b set status=case when cancel_requested then 'cancelled' else 'failed' end,error_summary='A background import task failed. Review and retry the failed rows.',completed_at=clock_timestamp() where status in ('pending','running','validating') and not exists(select 1 from public.admin_tasks t where t.batch_id=b.id and t.kind in ('company_validate','company_import') and t.status in ('pending','running','retry')) and exists(select 1 from public.admin_tasks t where t.batch_id=b.id and t.status in ('failed','cancelled'))",
    );
  }
  async function importChunk(row: Record<string, any>, token: string) {
    async function fencedQuery(sql: string, values: unknown[]) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        await scope(client, row, token);
        const result = await client.query(sql, values);
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    }
    const batch = (
        await pool.query(
          "select * from public.company_import_batches where id=$1",
          [row.batch_id],
        )
      ).rows[0],
      preferences = batch.import_configuration as ImportPreferences;
    await fencedQuery(
      "update public.company_import_batches set status='running',started_at=coalesce(started_at,clock_timestamp()) where id=$1",
      [batch.id],
    );
    const rows = (
      await pool.query(
        "select * from public.company_import_rows where batch_id=$1 and processing_status='pending' order by row_number limit 25",
        [batch.id],
      )
    ).rows;
    const scoped = (client: PoolClient) => scope(client, row, token),
      companies = createCompanyRepository(pool, scoped),
      boards = createBoardRepository(pool, scoped);
    for (const input of rows) {
      const guard = await pool.connect();
      try {
        await guard.query("begin");
        await scoped(guard);
        await guard.query("commit");
      } catch (error) {
        await guard.query("rollback");
        throw error;
      } finally {
        guard.release();
      }
      if (
        input.is_excluded ||
        input.validation_status !== "valid" ||
        (!input.validated_input.board && !preferences.allow_without_ats)
      ) {
        await fencedQuery(
          "update public.company_import_rows set processing_status=$2,processed_at=clock_timestamp() where id=$1 and processing_status='pending'",
          [input.id, input.is_excluded ? "excluded" : "skipped"],
        );
        continue;
      }
      const data = input.validated_input;
      try {
        let company = (
            await pool.query(
              "select * from public.companies where website_domain=$1",
              [data.domain],
            )
          ).rows[0],
          companyAction = company ? "reuse" : "create",
          boardAction = data.board ? "create" : "none";
        if (company && preferences.existing_companies === "skip") {
          await fencedQuery(
            "update public.company_import_rows set processing_status='skipped',company_id=$2,company_action='skip',processed_at=clock_timestamp() where id=$1",
            [input.id, company.id],
          );
          continue;
        }
        if (!company) {
          try {
            company = await companies.write(row.requested_by, data.company);
          } catch (error) {
            if ((error as { code?: string }).code !== "DUPLICATE_COMPANY")
              throw error;
            company = (
              await pool.query(
                "select * from public.companies where website_domain=$1",
                [data.domain],
              )
            ).rows[0];
            companyAction = "reuse";
          }
        }
        if (!company) throw new Error("COMPANY_NOT_FOUND");
        if (
          preferences.existing_companies === "update" &&
          companyAction !== "create"
        ) {
          const updates = Object.fromEntries(
            preferences.update_fields
              .filter(
                (field) =>
                  data.company[field] != null &&
                  data.company[field] !== "" &&
                  data.company[field] !== company[field],
              )
              .map((field) => [field, data.company[field]]),
          );
          if (Object.keys(updates).length) {
            company = await companies.write(
              row.requested_by,
              updates,
              company.id,
              company.version,
            );
            companyAction = "update";
          }
        }
        let board: Record<string, any> | null = null;
        if (data.board && preferences.add_boards) {
          board =
            (
              await pool.query(
                "select * from public.company_boards where provider=$1 and api_region=$2 and lower(board_identifier)=lower($3)",
                [
                  data.board.provider,
                  data.board.api_region,
                  data.board.board_identifier,
                ],
              )
            ).rows[0] ?? null;
          if (board && board.company_id !== company.id)
            throw new Error("BOARD_OWNERSHIP_CONFLICT");
          if (board) boardAction = "reuse";
          else {
            try {
              board = await boards.write(row.requested_by, {
                company_id: company.id,
                provider: data.board.provider,
                api_region: data.board.api_region,
                board_identifier: data.board.board_identifier,
                // JSON API boards detected from a preset careers URL carry settings.
                ...(data.board.source_config
                  ? { source_config: data.board.source_config }
                  : {}),
                board_name: data.board.board_name,
                board_url: data.board.board_url,
                is_enabled: true,
              });
            } catch (error) {
              if ((error as { code?: string }).code !== "DUPLICATE_BOARD")
                throw error;
              board = (
                await pool.query(
                  "select * from public.company_boards where provider=$1 and api_region=$2 and lower(board_identifier)=lower($3)",
                  [
                    data.board.provider,
                    data.board.api_region,
                    data.board.board_identifier,
                  ],
                )
              ).rows[0];
              if (board?.company_id !== company.id)
                throw new Error("BOARD_OWNERSHIP_CONFLICT");
              boardAction = "reuse";
            }
          }
        }
        const client = await pool.connect();
        try {
          await client.query("begin");
          await scoped(client);
          await client.query(
            "update public.company_import_rows set processing_status='completed',company_id=$2,board_id=$3,company_action=$4,board_action=$5,error_code=null,error_message=null,processed_at=clock_timestamp() where id=$1",
            [
              input.id,
              company.id,
              board?.id ?? null,
              companyAction,
              boardAction,
            ],
          );
          if (
            board &&
            company.status === "active" &&
            board.is_enabled &&
            preferences.test_connections &&
            (board.connection_status === "connected" ||
              preferences.test_connections)
          )
            await queueAdminTask(
              client,
              "connection_verify",
              row.requested_by,
              batch.id,
              board.id,
              input.id,
            );
          await client.query("commit");
        } catch (error) {
          await client.query("rollback");
          throw error;
        } finally {
          client.release();
        }
      } catch (error) {
        if (
          (error as { code?: string }).code === "42501" ||
          (error as Error).message === "LEASE_LOST"
        )
          throw error;
        const candidate =
            (error as { code?: string }).code ?? (error as Error).message,
          code = /^[A-Z][A-Z_]{1,60}$/.test(candidate)
            ? candidate
            : "ROW_PROCESSING_FAILED";
        await fencedQuery(
          "update public.company_import_rows set processing_status='failed',error_code=$2,error_message=$3,processed_at=clock_timestamp() where id=$1 and processing_status='pending'",
          [
            input.id,
            code,
            code === "BOARD_OWNERSHIP_CONFLICT"
              ? "The board belongs to another company."
              : "The record could not be imported. Review current company and board configuration, then retry.",
          ],
        );
      }
    }
  }
  async function verify(row: Record<string, any>, token: string) {
    const scoped = (client: PoolClient) => scope(client, row, token),
      boards = createBoardRepository(pool, scoped),
      board = await boards.get(row.board_id);
    if (!board.is_enabled) return { skipped: true };
    const config = (
      await pool.query(
        "select configuration from public.sync_settings where id",
      )
    ).rows[0].configuration;
    const result =
        row.batch_id && board.connection_status === "connected"
          ? {
              status: "connected" as const,
              provider: board.provider,
              board_identifier: board.board_identifier,
              job_count: board.last_test_job_count,
              http_status: board.last_http_status,
              response_time_ms: board.last_response_time_ms ?? 0,
              tested_at: board.last_tested_at!,
              error_code: null,
              error_message: null,
            }
          : await withProviderSlot(
              pool,
              board.provider,
              config.provider_concurrency,
              () => testConnection(board, fetcher),
            ),
      updated =
        row.batch_id && board.connection_status === "connected"
          ? board
          : await boards.write(
              row.requested_by,
              {},
              board.id,
              board.version,
              result,
            );
    void updated;
    if (result.status !== "connected")
      throw new Error(result.error_code ?? "CONNECTION_FAILED");
    return {
      status: result.status,
      job_count: result.job_count,
      response_time_ms: result.response_time_ms,
      provider: board.provider,
      region: board.api_region,
    };
  }
  async function settle(
    task: Task,
    row: Record<string, any>,
    token: string,
    result: Record<string, unknown>,
  ) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await scope(client, row, token);
      await client.query(
        "update public.admin_tasks set status='completed',completed_at=clock_timestamp(),result=$3 where id=$1 and lease_token=$2",
        [row.id, token, JSON.stringify(result)],
      );
      const done = await boss.complete(operationsQueue, task, result, {
        db: { executeSql: (sql, values) => client.query(sql, values) },
      });
      if (!done.affected) throw new Error("LEASE_LOST");
      if (row.kind === "company_import") {
        const remaining = (
          await client.query(
            "select count(*)::int n from public.company_import_rows where batch_id=$1 and processing_status='pending'",
            [row.batch_id],
          )
        ).rows[0].n;
        await client.query(
          "update public.company_import_batches b set processed_rows=x.processed,skipped_rows=x.skipped,failed_rows=x.failed,companies_created=(select count(*) from public.companies c where c.created_import_batch_id=b.id),companies_updated=x.updated,companies_reused=x.reused,boards_created=(select count(*) from public.company_boards board where board.created_import_batch_id=b.id),boards_reused=x.boards_reused,status=case when $2>0 then 'running' when x.failed>0 then 'partial' else 'completed' end,completed_at=case when $2=0 then clock_timestamp() else null end from (select count(*) filter(where processing_status<>'pending')::int processed,count(*) filter(where processing_status in ('skipped','excluded'))::int skipped,count(*) filter(where processing_status='failed')::int failed,count(distinct company_id) filter(where company_action='update')::int updated,count(distinct r.company_id) filter(where company_action='reuse' and not exists(select 1 from public.companies c where c.id=r.company_id and c.created_import_batch_id=$1))::int reused,count(distinct r.board_id) filter(where board_action='reuse' and not exists(select 1 from public.company_boards board where board.id=r.board_id and board.created_import_batch_id=$1))::int boards_reused from public.company_import_rows r where batch_id=$1) x where b.id=$1",
          [row.batch_id, remaining],
        );
        if (remaining)
          await queueAdminTask(
            client,
            "company_import",
            row.requested_by,
            row.batch_id,
          );
      }
      await adminAudit(
        client,
        row.requested_by,
        "task.completed",
        row.id,
        { kind: row.kind },
        undefined,
        row.batch_id ?? row.id,
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  async function tick() {
    await dispatch();
    const client = await pool.connect();
    let task: Task | undefined,
      row: Record<string, any> | undefined,
      token = "";
    try {
      await client.query("begin");
      await client.query("select pg_advisory_xact_lock(681430131)");
      const cfg = (
          await client.query(
            "select configuration from public.sync_settings where id",
          )
        ).rows[0].configuration,
        total = (
          await client.query(
            "select (select count(*) from public.sync_runs where status='running' and lease_expires_at>clock_timestamp())+(select count(*) from public.admin_tasks where status='running' and lease_expires_at>clock_timestamp()) total",
          )
        ).rows[0].total;
      if (Number(total) >= cfg.concurrency) {
        await client.query("commit");
        return false;
      }
      task = (
        await boss.fetch<{ task_id: string }>(operationsQueue, {
          includeMetadata: true,
          batchSize: 1,
          groupConcurrency: 1,
          db: { executeSql: (sql, values) => client.query(sql, values) },
        })
      )[0];
      if (!task) {
        await client.query("commit");
        return false;
      }
      if (task.data.task_id !== task.id) throw new Error("INVALID_TASK");
      token = randomUUID();
      row = (
        await client.query(
          "update public.admin_tasks set status='running',worker_id=$2,lease_token=$3,lease_expires_at=clock_timestamp()+interval '60 seconds',attempt=$4,started_at=clock_timestamp() where id=$1 returning *",
          [task.id, workerId, token, task.retryCount + 1],
        )
      ).rows[0];
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
    if (!row || !task) return false;
    active.set(row.id, { token, task });
    try {
      if (row.cancel_requested) {
        await boss.cancel(operationsQueue, task);
        await pool.query(
          "update public.admin_tasks set status='cancelled',completed_at=clock_timestamp() where id=$1 and lease_token=$2",
          [row.id, token],
        );
        return true;
      }
      let result = {};
      if (row.kind === "company_validate")
        await imports.validateBatch(row.batch_id, (client) =>
          scope(client, row!, token),
        );
      else if (row.kind === "company_import") await importChunk(row, token);
      else result = await verify(row, token);
      await settle(task, row, token, result);
    } catch (error) {
      const candidate =
          (error as { code?: string }).code ?? (error as Error).message,
        code = /^[A-Z][A-Z_]{1,60}$/.test(candidate)
          ? candidate
          : "OPERATION_FAILED";
      const state = (
        await pool.query(
          "select cancel_requested,lease_token from public.admin_tasks where id=$1",
          [row.id],
        )
      ).rows[0];
      if (state?.lease_token === token) {
        if (state.cancel_requested) {
          await boss.cancel(operationsQueue, task);
          await pool.query(
            "update public.admin_tasks set status='cancelled',completed_at=clock_timestamp() where id=$1 and lease_token=$2",
            [row.id, token],
          );
        } else {
          const fail = await boss.fail(operationsQueue, task, { code });
          if (fail.affected)
            await pool.query(
              "update public.admin_tasks set status=$3,error_code=$4,lease_expires_at=clock_timestamp(),completed_at=case when $3='failed' then clock_timestamp() else null end where id=$1 and lease_token=$2",
              [
                row.id,
                token,
                task.retryCount < task.retryLimit ? "retry" : "failed",
                code,
              ],
            );
        }
        await adminAudit(
          pool,
          row.requested_by,
          "task.failed",
          row.id,
          { kind: row.kind, code },
          undefined,
          row.batch_id ?? row.id,
        );
      }
    } finally {
      active.delete(row.id);
    }
    return true;
  }
  async function retain() {
    const config = await imports.configuration();
    await pool.query(
      "update public.company_import_batches set status='expired',cancel_requested=true,completed_at=clock_timestamp() where confirmed_at is null and status in ('uploaded','preview','validating') and created_at<clock_timestamp()-make_interval(hours=>$1)",
      [config.upload_ttl_hours],
    );
    await pool.query(
      "update public.admin_tasks t set cancel_requested=true where status in ('pending','running','retry') and exists(select 1 from public.company_import_batches b where b.id=t.batch_id and b.status='expired')",
    );
    await pool.query(
      "delete from public.company_import_rows where ctid in(select r.ctid from public.company_import_rows r join public.company_import_batches b on b.id=r.batch_id where (b.status='expired' or (b.status in ('completed','partial','cancelled','failed') and b.completed_at<clock_timestamp()-make_interval(days=>$1))) and not exists(select 1 from public.admin_tasks t where t.batch_id=b.id and t.status in ('pending','running','retry')) limit 1000)",
      [config.artifact_retention_days],
    );
    await pool.query(
      "delete from public.operational_alerts where id in(select id from public.operational_alerts where status='resolved' and resolved_at<clock_timestamp()-make_interval(days=>$1) limit 1000)",
      [config.alert_retention_days],
    );
  }
  return { tick, dispatch, heartbeat, retain };
}
