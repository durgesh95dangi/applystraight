import type { Pool } from "pg";
import type { CompanyBoard } from "../../src/shared/ats.ts";
import { IngestionError, type IngestionRun } from "../../src/shared/jobs.ts";
export type RunContext = {
  id: string;
  token: string;
  board: CompanyBoard;
  actor: string | null;
  sync?: { id: string; token: string };
  /** Scheduled scans: the age limit for new jobs (server/sync/scan-plan.ts). */
  maxNewJobAgeDays?: number;
};
export const runColumns =
  "r.role_review_exclusions,r.excluded_records,case when r.source_records_received is null then null else greatest(0,r.source_records_received-r.excluded_records) end eligible_records," +
  "r.id,r.company_id,r.board_id,r.source_provider,r.triggered_by,r.trigger_type,r.status,r.started_at,r.completed_at,r.duration_ms,r.source_records_received,r.extracted_records,r.normalized_records,r.new_jobs,r.updated_jobs,r.normalization_only_updates,r.unchanged_jobs,r.skipped_jobs,r.failed_jobs,r.duplicate_source_records,r.potential_duplicate_candidates,r.normalization_version,r.snapshot_complete,r.error_code,r.error_message,r.warnings";
export function runDto(row: Record<string, unknown>): IngestionRun {
  return {
    ...row,
    started_at: (row.started_at as Date).toISOString(),
    completed_at: row.completed_at
      ? (row.completed_at as Date).toISOString()
      : null,
  } as IngestionRun;
}
export function createRunRepository(pool: Pool) {
  async function get(id: string) {
    const row = (
      await pool.query(
        `select ${runColumns},c.name company_name,b.board_name,coalesce(u.name,'System worker') triggered_by_name from public.job_ingestion_runs r left join public.companies c on c.id=r.company_id left join public.company_boards b on b.id=r.board_id left join directapply_auth."user" u on u.id=r.triggered_by where r.id=$1`,
        [id],
      )
    ).rows[0];
    if (!row)
      throw new IngestionError(
        404,
        "RUN_NOT_FOUND",
        "This ingestion run does not exist.",
      );
    return runDto(row);
  }
  async function start(board: CompanyBoard, actor: string) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("set local statement_timeout='8s'");
      await client.query("select pg_advisory_xact_lock(681430120)");
      await client.query(
        `with expired as(select id from public.job_ingestion_runs where status in ('pending','running') and lease_expires_at<clock_timestamp() for update skip locked) update public.job_ingestion_runs r set status=case when new_jobs+updated_jobs+normalization_only_updates+unchanged_jobs>0 then 'partial' else 'failed' end,error_code='LEASE_EXPIRED',error_message='The previous request ended before completion. Committed records remain safe to retry.',completed_at=clock_timestamp(),duration_ms=greatest(0,(extract(epoch from clock_timestamp()-started_at)*1000)::integer) from expired where r.id=expired.id`,
      );
      let code: string | null = null,
        message: string | null = null;
      for (const [key, max] of [
        ["ingestion:actor:" + actor, 8],
        ["ingestion:global", 30],
      ] as const) {
        const row = (
          await client.query(
            'insert into directapply_auth."rateLimit"(key,count,"lastRequest") values($1,1,$2) on conflict(key) do update set count=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then 1 else directapply_auth."rateLimit".count+1 end,"lastRequest"=case when directapply_auth."rateLimit"."lastRequest"<$2-60000 then $2 else directapply_auth."rateLimit"."lastRequest" end returning count',
            [key, Date.now()],
          )
        ).rows[0];
        if (row.count > max) {
          code = "INGESTION_RATE_LIMIT";
          message = "Too many imports. Wait one minute before trying again.";
        }
      }
      const active = (
        await client.query(
          "select count(*)::int total,count(*) filter(where board_id=$1)::int same_board from public.job_ingestion_runs where status in ('pending','running')",
          [board.id],
        )
      ).rows[0];
      if (!code && active.same_board) {
        code = "INGESTION_IN_PROGRESS";
        message = "This board already has an import running.";
      }
      if (
        !code &&
        (
          await client.query(
            "select 1 from public.sync_runs where board_id=$1 and status='running' and lease_expires_at>clock_timestamp()",
            [board.id],
          )
        ).rowCount
      ) {
        code = "INGESTION_IN_PROGRESS";
        message =
          "This board is being synchronized. Review the synchronization queue.";
      }
      if (!code && active.total >= 2) {
        code = "INGESTION_CONCURRENCY_LIMIT";
        message = "Two imports are already running. Try again shortly.";
      }
      const row = (
        await client.query(
          "insert into public.job_ingestion_runs(company_id,board_id,source_provider,triggered_by,status,error_code,error_message,completed_at,duration_ms) values($1,$2,$3,$4,$5,$6,$7,case when $6::text is null then null else clock_timestamp() end,case when $6::text is null then null else 0 end) returning id,lease_token",
          [
            board.company_id,
            board.id,
            board.provider,
            actor,
            code ? "failed" : "running",
            code,
            message,
          ],
        )
      ).rows[0];
      await client.query(
        "insert into directapply_auth.security_audit_log(event,outcome,actor_id,target_id) values('jobs.ingestion_started',$1,$2,$3)",
        [code ? "failure" : "success", actor, board.id],
      );
      await client.query("commit");
      return {
        context: {
          id: row.id,
          token: row.lease_token,
          board,
          actor,
        } as RunContext,
        rejected: !!code,
      };
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  async function metadata(
    context: RunContext,
    data: {
      source_records_received: number | null;
      extracted_records: number;
      normalization_version: string | null;
      snapshot_complete: boolean;
      duplicate_source_records: number;
      excluded_records?: number;
      warnings: string[];
    },
  ) {
    const row = await pool.query(
      "update public.job_ingestion_runs set source_records_received=$3,extracted_records=$4,normalization_version=$5,snapshot_complete=$6,duplicate_source_records=$7,warnings=$8,excluded_records=$9,lease_expires_at=clock_timestamp()+interval '2 minutes' where id=$1 and lease_token=$2 and status='running' returning id",
      [
        context.id,
        context.token,
        data.source_records_received,
        data.extracted_records,
        data.normalization_version,
        data.snapshot_complete,
        data.duplicate_source_records,
        JSON.stringify(data.warnings.slice(0, 20)),
        data.excluded_records ?? 0,
      ],
    );
    if (!row.rowCount)
      throw new IngestionError(
        409,
        "LEASE_LOST",
        "This import lease expired. Review its history before retrying.",
      );
  }
  async function finish(
    context: RunContext,
    sourceStatus: string,
    error?: { code: string; message: string },
    extraSkipped = 0,
  ) {
    await pool.query(
      `update public.job_ingestion_runs set status=case when $3::text is not null and new_jobs+updated_jobs+normalization_only_updates+unchanged_jobs=0 then 'failed' when $3::text is not null or $5::text='partial' or skipped_jobs+$6>0 or failed_jobs>0 then 'partial' else 'completed' end,skipped_jobs=skipped_jobs+$6,error_code=$3,error_message=$4,completed_at=clock_timestamp(),duration_ms=greatest(0,(extract(epoch from clock_timestamp()-started_at)*1000)::integer) where id=$1 and lease_token=$2 and status='running'`,
      [
        context.id,
        context.token,
        error?.code ?? null,
        error?.message ?? null,
        sourceStatus,
        extraSkipped,
      ],
    );
    const run = await get(context.id);
    await pool.query(
      "insert into directapply_auth.security_audit_log(event,outcome,actor_id,target_id) values('jobs.ingestion_completed',$1,$2,$3)",
      [
        run.status === "failed" ? "failure" : "success",
        context.actor,
        context.board.id,
      ],
    );
    return run;
  }
  return { get, start, metadata, finish };
}
