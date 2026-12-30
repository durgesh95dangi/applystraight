import type { Pool, PoolClient } from "pg";
import { shortCache } from "../short-cache.ts";
import { CompanyError } from "../../src/shared/companies.ts";
import type { Provider } from "../../src/shared/ats.ts";
import {
  scanSettingsProblem,
  syncDefaults,
  syncInput,
  type SyncSettings,
} from "../../src/shared/sync.ts";
const uuid = (v: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const active = "('pending','running','retry')";
/** Daily lane = every company once a day; priority lane = graded A/B/C. */
export type SyncLane = "daily" | "priority";
export function publicSyncRun(row: Record<string, any>) {
  const copy = { ...row };
  delete copy.lease_token;
  delete copy.anomaly_ids;
  return copy;
}
export async function event(
  db: Pick<PoolClient, "query">,
  name: string,
  run: string | null = null,
  worker: string | null = null,
  actor: string | null = null,
  code: string | null = null,
) {
  const result = await db.query(
    "with inserted as(insert into public.sync_events(event,run_id,worker_id,actor_id,code) values($1,$2,$3,$4,$5) returning event,run_id,worker_id,code,created_at) select i.*,r.board_id,r.company_id,r.provider from inserted i left join public.sync_runs r on r.id=i.run_id",
    [name, run, worker, actor, code],
  );
  if (
    typeof process !== "undefined" &&
    process.env.SYNC_STRUCTURED_LOGS === "1"
  )
    console.info(JSON.stringify(result.rows[0]));
}
export function createSyncRepository(pool: Pool) {
  async function settings() {
    return (await pool.query("select * from public.sync_settings where id"))
      .rows[0] as { version: number; configuration: SyncSettings };
  }
  async function enqueue(
    board: string,
    actor: string | null,
    trigger = "manual_sync",
    client: Pick<PoolClient, "query"> = pool,
    lane: SyncLane = "daily",
  ): Promise<Record<string, any>> {
    if (client === pool) {
      const transaction = await pool.connect();
      try {
        await transaction.query("begin");
        const row = await enqueue(board, actor, trigger, transaction, lane);
        await transaction.query("commit");
        return row;
      } catch (error) {
        await transaction.query("rollback");
        throw error;
      } finally {
        transaction.release();
      }
    }
    await client.query("select pg_advisory_xact_lock(681430131)");
    if (!uuid(board))
      throw new CompanyError(400, "INVALID_INPUT", "Invalid board ID.");
    const b = (
      await client.query(
        "select b.*,c.status company_status,coalesce(cs.enabled,false) sync_enabled,s.priority from public.company_boards b join public.companies c on c.id=b.company_id join public.sync_board_settings s on s.board_id=b.id left join public.company_sync_schedules cs on cs.company_id=b.company_id where b.id=$1",
        [board],
      )
    ).rows[0];
    if (
      !b ||
      !b.is_enabled ||
      !b.last_successful_test_at ||
      b.company_status !== "active" ||
      (trigger === "scheduled" && !b.sync_enabled)
    )
      throw new CompanyError(
        409,
        "INELIGIBLE_BOARD",
        "The company and connected board must be active. Scheduled synchronization must be enabled.",
      );
    const row = (
      await client.query(
        // A run not yet handed to a queue moves to the priority lane if asked.
        `insert into public.sync_runs(board_id,company_id,provider,trigger_type,requested_by,priority,lane) values($1,$2,$3,$4,$5,$6,$7) on conflict(board_id) where status in ${active} do update set priority=greatest(sync_runs.priority,excluded.priority),lane=case when sync_runs.enqueued_at is null and excluded.lane='priority' then 'priority' else sync_runs.lane end returning *`,
        [
          board,
          b.company_id,
          b.provider,
          trigger,
          actor,
          actor ? 100 : b.priority,
          lane,
        ],
      )
    ).rows[0];
    await event(client, "sync.enqueued", row.id, null, actor);
    await client.query("select directapply_auth.sync_priority($1,$2)", [
      row.id,
      row.priority,
    ]);
    return row;
  }
  async function enqueueProvider(provider: Provider, actor: string) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("select pg_advisory_xact_lock(681430131)");
      const result = await client.query(
        `with candidates as materialized (
           select b.id board_id,b.company_id,b.provider
           from public.company_boards b
           join public.companies c on c.id=b.company_id
           join public.sync_board_settings s on s.board_id=b.id
           where b.provider=$1 and b.is_enabled and b.last_successful_test_at is not null and c.status='active'
           order by b.id
         ), queued as (
           insert into public.sync_runs(board_id,company_id,provider,trigger_type,requested_by,priority)
           select board_id,company_id,provider,'manual_sync',$2,100 from candidates
           on conflict(board_id) where status in ${active}
           do update set priority=greatest(sync_runs.priority,excluded.priority)
           returning id,board_id,company_id,provider,priority
         ), priorities as materialized (
           select q.id,directapply_auth.sync_priority(q.id,q.priority)
           from queued q
         ), events as (
           insert into public.sync_events(event,run_id,worker_id,actor_id,code)
           select 'sync.enqueued',p.id,null,$2,null from priorities p
           returning run_id
         )
         select count(*)::int boards,count(distinct company_id)::int companies,
           (select count(*)::int from events) events from queued`,
        [provider, actor],
      );
      await client.query("commit");
      return result.rows[0] as {
        boards: number;
        companies: number;
        events: number;
      };
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  /**
   * Queue due scans. The daily lane (main worker) gives every active company a
   * scan once per daily_hours, skipping companies already scanned inside that
   * window. The priority lane (priority worker) scans companies graded A/B/C
   * on their grade's cycle. Each worker schedules only its own lane, so if
   * the priority worker is down its companies still get the daily scan.
   */
  async function schedule(lanes: SyncLane[] = ["daily"]) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("select pg_advisory_xact_lock(681430130)");
      let count = 0;
      const boardsOf = async (company: string) =>
        (
          await client.query(
            "select b.id from public.company_boards b join public.sync_board_settings s on s.board_id=b.id where b.company_id=$1 and b.is_enabled and b.last_successful_test_at is not null order by b.id",
            [company],
          )
        ).rows as { id: string }[];
      if (lanes.includes("priority")) {
        const due = (
          await client.query(
            "select cs.* from public.company_sync_schedules cs join public.companies c on c.id=cs.company_id where cs.enabled and c.status='active' and cs.priority_next_run_at<=clock_timestamp() and directapply_auth.grade_rank(coalesce(cs.grade_override,cs.grade))>0 order by directapply_auth.grade_rank(coalesce(cs.grade_override,cs.grade)) desc,cs.priority_next_run_at,cs.company_id limit 500 for update of cs skip locked",
          )
        ).rows;
        for (const company of due) {
          const boards = await boardsOf(company.company_id);
          for (const board of boards) {
            await enqueue(board.id, null, "scheduled", client, "priority");
            count++;
          }
          // A priority scan also counts as today's scan: push the daily one
          // back so the company isn't scanned twice in the same cycle.
          await client.query(
            "update public.company_sync_schedules set priority_last_queued_at=case when $2::boolean then clock_timestamp() else priority_last_queued_at end,last_queued_at=case when $2::boolean then clock_timestamp() else last_queued_at end,priority_next_run_at=directapply_auth.next_priority_run(coalesce(grade_override,grade),clock_timestamp()),next_run_at=case when $2::boolean and frequency_mode='adaptive' then greatest(next_run_at,directapply_auth.next_daily_run(frequency_mode,timezone,daily_times,clock_timestamp())) else next_run_at end where company_id=$1",
            [company.company_id, boards.length > 0],
          );
        }
      }
      if (lanes.includes("daily")) {
        const due = (
          await client.query(
            // recent = last completed scan from either lane inside the daily window.
            "select cs.*,(select max(r.completed_at) from public.sync_runs r where r.company_id=cs.company_id and r.status='completed' and r.completed_at>clock_timestamp()-make_interval(secs=>directapply_auth.scan_setting('daily_hours',24)*3600*0.9)) recent from public.company_sync_schedules cs join public.companies c on c.id=cs.company_id where cs.enabled and c.status='active' and cs.next_run_at<=clock_timestamp() order by cs.next_run_at,cs.company_id limit 1000 for update of cs skip locked",
          )
        ).rows;
        for (const company of due) {
          if (company.recent && company.frequency_mode === "adaptive") {
            // Already scanned this cycle (priority lane or Sync Now).
            await client.query(
              "update public.company_sync_schedules set next_run_at=directapply_auth.next_daily_run(frequency_mode,timezone,daily_times,$2) where company_id=$1",
              [company.company_id, company.recent],
            );
            continue;
          }
          const boards = await boardsOf(company.company_id);
          for (const board of boards) {
            await enqueue(board.id, null, "scheduled", client, "daily");
            count++;
          }
          await client.query(
            "update public.company_sync_schedules set last_queued_at=case when $2::boolean then clock_timestamp() else last_queued_at end,next_run_at=directapply_auth.next_daily_run(frequency_mode,timezone,daily_times,clock_timestamp()) where company_id=$1",
            [company.company_id, boards.length > 0],
          );
        }
      }
      await client.query("commit");
      return count;
    } catch (e) {
      await client.query("rollback");
      throw e;
    } finally {
      client.release();
    }
  }
  // Internal worker safety configuration only; no public settings endpoint.
  async function saveSettings(actor: string, input: unknown, board?: string) {
    if (board)
      throw new CompanyError(
        410,
        "COMPANY_SCHEDULE_REQUIRED",
        "Configure the company's daily schedule.",
      );
    const data = syncInput(input),
      client = await pool.connect();
    try {
      await client.query("begin");
      const old = (
        await client.query(
          "select * from public.sync_settings where id for update",
        )
      ).rows[0];
      if (old.version !== data.version)
        throw new CompanyError(409, "VERSION_CONFLICT", "Settings changed.");
      const { version: _, ...changes } = data;
      const merged = { ...old.configuration, ...changes } as SyncSettings;
      if (
        merged.retry_second_minutes < merged.retry_first_minutes ||
        merged.retry_third_minutes < merged.retry_second_minutes
      )
        throw new CompanyError(
          400,
          "INVALID_CONFIGURATION",
          "Retry delays must be nondecreasing.",
        );
      const scanProblem = scanSettingsProblem({ ...syncDefaults, ...merged });
      if (scanProblem)
        throw new CompanyError(400, "INVALID_CONFIGURATION", scanProblem);
      await client.query(
        "update public.sync_settings set configuration=configuration||$1::jsonb,version=version+1,updated_by=$2,updated_at=clock_timestamp() where id",
        [JSON.stringify(changes), actor],
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  async function action(
    id: string,
    action: string,
    actor: string,
    reason?: unknown,
  ) {
    if (!uuid(id))
      throw new CompanyError(
        400,
        "INVALID_INPUT",
        "Invalid synchronization ID.",
      );
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("select pg_advisory_xact_lock(681430131)");
      const row = (
        await client.query(
          "select * from public.sync_runs where id=$1 for update",
          [id],
        )
      ).rows[0];
      if (!row)
        throw new CompanyError(404, "NOT_FOUND", "Synchronization not found.");
      if (action === "cancel") {
        if (!["pending", "running", "retry"].includes(row.status))
          throw new CompanyError(
            409,
            "TASK_FINISHED",
            "This task has finished.",
          );
        await client.query(
          "update public.sync_runs set cancel_requested=true where id=$1",
          [id],
        );
      } else if (action === "priority") {
        if (
          !["pending", "retry"].includes(row.status) ||
          !Number.isInteger(reason) ||
          Number(reason) < 0 ||
          Number(reason) > 100
        )
          throw new CompanyError(
            400,
            "INVALID_PRIORITY",
            "Choose a priority from 0 to 100 for a queued task.",
          );
        await client.query(
          "update public.sync_runs set priority=$2 where id=$1",
          [id, reason],
        );
        await client.query("select directapply_auth.sync_priority($1,$2)", [
          id,
          reason,
        ]);
      } else if (action === "retry") {
        if (!["failed", "partial", "cancelled", "skipped"].includes(row.status))
          throw new CompanyError(
            409,
            "NOT_RETRYABLE",
            "Only finished unsuccessful tasks can be retried.",
          );
        await enqueue(row.board_id, actor, "manual_sync", client);
      } else if (action === "approve") {
        if (!row.anomaly || !row.reconciled_at || row.anomaly_approved_at)
          throw new CompanyError(
            409,
            "NO_ANOMALY",
            "There is no unreviewed complete snapshot to approve.",
          );
        if (
          typeof reason !== "string" ||
          reason.trim().length < 10 ||
          reason.length > 1000
        )
          throw new CompanyError(
            400,
            "REASON_REQUIRED",
            "Explain why this closure cohort is safe (10–1000 characters).",
          );
        await client.query(
          "update public.sync_runs set anomaly_approved_by=$2,anomaly_approved_at=clock_timestamp(),review_reason=$3 where id=$1",
          [id, actor, reason.trim()],
        );
      } else
        throw new CompanyError(
          400,
          "INVALID_ACTION",
          "Unknown synchronization action.",
        );
      await event(client, "sync." + action, id, null, actor);
      await client.query("commit");
    } catch (e) {
      await client.query("rollback");
      throw e;
    } finally {
      client.release();
    }
  }
  /** Queue state, today's runs and, with a period start, that period's runs. */
  // Kept for 30 seconds: the sync pages refresh often (30 Dec 2026).
  function statistics(periodStart: Date | null = null) {
    const minute = periodStart ? Math.floor(periodStart.getTime() / 60000) : 0;
    return shortCache(`sync.stats:${minute}`, 30_000, () =>
      countStatistics(periodStart),
    );
  }
  async function countStatistics(periodStart: Date | null = null) {
    const day =
      "(date_trunc('day',clock_timestamp() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')";
    return (
      await pool.query(
        `select
      count(*) filter(where status='completed' and completed_at>=coalesce($1::timestamptz,'-infinity'))::int completed_period,count(*) filter(where status='failed' and completed_at>=coalesce($1::timestamptz,'-infinity'))::int failed_period,
      coalesce(sum(new_jobs) filter(where completed_at>=coalesce($1::timestamptz,'-infinity')),0)::int new_period,
      (select count(*)::int from public.company_boards) configured_boards,
      (select count(*)::int from public.company_boards b join public.companies c on c.id=b.company_id join public.company_sync_schedules cs on cs.company_id=b.company_id where cs.enabled and b.is_enabled and b.last_successful_test_at is not null and c.status='active') automatic_boards,
      (select count(*)::int from public.sync_workers where kind='worker' and stopped_at is null and heartbeat_at>clock_timestamp()-interval '90 seconds') active_workers,
      (select min(cs.next_run_at) from public.company_sync_schedules cs join public.companies c on c.id=cs.company_id where cs.enabled and c.status='active' and exists(select 1 from public.company_boards b where b.company_id=c.id and b.is_enabled and b.last_successful_test_at is not null)) next_sync_at,
      (select count(*)::int from public.company_boards b join public.companies c on c.id=b.company_id join public.company_sync_schedules cs on cs.company_id=b.company_id where cs.enabled and b.is_enabled and b.last_successful_test_at is not null and c.status='active' and cs.next_run_at<=clock_timestamp()) due_boards,
      (select count(*)::int from public.sync_workers where kind='worker' and stopped_at is null and heartbeat_at>clock_timestamp()-interval '90 seconds') active_workers,
      count(*) filter(where status='pending')::int pending,count(*) filter(where status='running' and lease_expires_at>clock_timestamp())::int running,count(*) filter(where status='retry')::int retry,count(*) filter(where status='failed')::int failed,count(*) filter(where status='completed')::int completed,
      count(*) filter(where status='completed' and completed_at>=${day})::int completed_today,count(*) filter(where status='failed' and completed_at>=${day})::int failed_today,
      coalesce(sum(new_jobs) filter(where completed_at>=${day}),0)::int new_today,coalesce(sum(updated_jobs) filter(where completed_at>=${day}),0)::int updated_today,
      coalesce(sum(closed_jobs) filter(where completed_at>=${day}),0)::int closed_today,coalesce(sum(reopened_jobs) filter(where completed_at>=${day}),0)::int reopened_today,
      max(completed_at) filter(where status='completed') last_success_at,
      extract(epoch from clock_timestamp()-min(scheduled_at) filter(where status in ('pending','retry'))) oldest_wait_seconds from public.sync_runs`,
        [periodStart],
      )
    ).rows[0];
  }
  async function overview(params: URLSearchParams) {
    const allowed = [
      "tab",
      "board",
      "page",
      "provider",
      "status",
      "trigger_type",
      "company_id",
      "board_id",
      "company",
      "from",
      "to",
      "priority",
      "snapshot_complete",
    ];
    if (
      [...params.keys()].some(
        (key) => !allowed.includes(key) || params.getAll(key).length > 1,
      )
    )
      throw new CompanyError(
        400,
        "INVALID_FILTER",
        "Unknown or repeated synchronization filter.",
      );
    const page = Number(params.get("page") || 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000)
      throw new CompanyError(400, "INVALID_INPUT", "Invalid page.");
    const filters: string[] = [],
      values: unknown[] = [];
    const bind = (value: unknown) => {
      values.push(value);
      return "$" + values.length;
    };
    if (params.get("tab") === "Queue")
      filters.push("r.status in ('pending','running','retry')");
    if (params.get("tab") === "History")
      filters.push("r.status not in ('pending','running','retry')");
    for (const key of [
      "provider",
      "status",
      "trigger_type",
      "company_id",
      "board_id",
    ]) {
      const value = params.get(key);
      if (value) {
        if (value.length > 100 || (key.endsWith("_id") && !uuid(value)))
          throw new CompanyError(400, "INVALID_INPUT", "Invalid filter.");
        values.push(value);
        filters.push(`r.${key}=$${values.length}`);
      }
    }
    if (params.get("company")) {
      if (params.get("company")!.length > 200)
        throw new CompanyError(
          400,
          "INVALID_FILTER",
          "Company search is too long.",
        );
      filters.push(
        `exists(select 1 from public.companies c where c.id=r.company_id and c.name ilike ${bind("%" + params.get("company") + "%")})`,
      );
    }
    for (const key of ["from", "to"])
      if (params.get(key)) {
        const date = params.get(key)!;
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          !Number.isFinite(Date.parse(date)) ||
          new Date(date).toISOString().slice(0, 10) !== date
        )
          throw new CompanyError(
            400,
            "INVALID_FILTER",
            "Choose a valid UTC date.",
          );
        filters.push(
          `r.scheduled_at ${key === "from" ? ">=" : "<"} ${bind(date)}::timestamptz ${key === "to" ? "+interval '1 day'" : ""}`,
        );
      }
    if (params.has("priority")) {
      const p = Number(params.get("priority"));
      if (!Number.isInteger(p) || p < 0 || p > 100)
        throw new CompanyError(
          400,
          "INVALID_PRIORITY",
          "Priority must be between 0 and 100.",
        );
      filters.push(`r.priority=${bind(p)}`);
    }
    if (params.get("snapshot_complete")) {
      if (!["true", "false"].includes(params.get("snapshot_complete")!))
        throw new CompanyError(
          400,
          "INVALID_FILTER",
          "Choose complete or incomplete snapshots.",
        );
      filters.push(
        `(r.snapshot_complete and r.identity_complete)=${bind(params.get("snapshot_complete") === "true")}`,
      );
    }
    const where = filters.length ? "where " + filters.join(" and ") : "";
    const total = (
      await pool.query(
        `select count(*)::int n from public.sync_runs r ${where}`,
        values,
      )
    ).rows[0].n;
    const runs = (
      await pool.query(
        `select r.*,b.board_name,c.name company_name,q.state queue_state,q.startafter retry_at,extract(epoch from coalesce(r.started_at,clock_timestamp())-r.scheduled_at)::int waiting_seconds,extract(epoch from coalesce(r.completed_at,clock_timestamp())-r.started_at)::int duration_seconds from public.sync_runs r join public.company_boards b on b.id=r.board_id join public.companies c on c.id=r.company_id left join directapply_auth.sync_queue_state() q on q.id=r.id ${where} order by r.scheduled_at desc,r.id limit 25 offset $${values.length + 1}`,
        [...values, (page - 1) * 25],
      )
    ).rows;
    // Leases and the complete source-identity set never cross the browser boundary.
    for (const row of runs) {
      delete row.lease_token;
      delete row.anomaly_ids;
    }
    const stats = await statistics();
    const workers = (
      await pool.query(
        "select w.*,heartbeat_at>clock_timestamp()-interval '90 seconds' and stopped_at is null healthy,(select count(*)::int from public.sync_runs r where r.worker_id=w.id and r.status='running' and r.lease_expires_at>clock_timestamp()) active_tasks from public.sync_workers w order by heartbeat_at desc limit 100",
      )
    ).rows;
    return {
      stats,
      workers,
      runs,
      total,
      page,
      page_size: 25,
    };
  }
  async function detail(id: string) {
    if (!uuid(id))
      throw new CompanyError(
        400,
        "INVALID_INPUT",
        "Invalid synchronization ID.",
      );
    const row = (
      await pool.query(
        "select r.*,b.board_name,c.name company_name,ir.normalization_version,ir.potential_duplicate_candidates,ir.normalized_records,ir.excluded_records from public.sync_runs r join public.company_boards b on b.id=r.board_id join public.companies c on c.id=r.company_id left join public.job_ingestion_runs ir on ir.id=r.ingestion_run_id where r.id=$1",
        [id],
      )
    ).rows[0];
    if (!row)
      throw new CompanyError(404, "NOT_FOUND", "Synchronization not found.");
    delete row.lease_token;
    delete row.anomaly_ids;
    return {
      run: row,
      events: (
        await pool.query(
          "select event,code,worker_id,actor_id,created_at from public.sync_events where run_id=$1 order by id desc limit 200",
          [id],
        )
      ).rows,
    };
  }
  return {
    settings,
    enqueue,
    enqueueProvider,
    schedule,
    saveSettings,
    action,
    overview,
    detail,
    statistics,
  };
}
