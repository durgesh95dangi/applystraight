// Node-only. This module is intentionally outside the web request dependency graph.
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { PgBoss, type JobWithMetadata } from "pg-boss";
import { createSyncRepository, event, type SyncLane } from "./repository.ts";
import { EXTRACTION_REVISION, planScan } from "./scan-plan.ts";
import { createBoardRepository } from "../ats/repository.ts";
import { importLookup } from "../ats/extraction/import-lookup.ts";
import { extractJobs, type ListingCursor } from "../ats/extraction/engine.ts";
import { saveSiteChecks } from "../ats/site-checks.ts";
import type { ExtractionResult } from "../ats/extraction/types.ts";
import { retestDueBoards } from "../ats/board-retest.ts";
import type { AtsFetch } from "../ats/http.ts";
import { createNormalizationRepository } from "../normalization/repository.ts";
import { Normalizer } from "../normalization/engine.ts";
import { createJobRepository } from "../jobs/repository.ts";
import { refreshEffectiveJobs } from "../jobs/effective.ts";
import type { RunContext } from "../jobs/runs.ts";
import type { SyncSettings } from "../../src/shared/sync.ts";
import { createOperationsWorker } from "../imports/worker.ts";
import { createMonitoringRepository } from "../monitoring/repository.ts";
import { withProviderSlot } from "../ats/provider-slots.ts";
import { createClassificationWorker } from "../intelligence/worker.ts";
import { tagStaleJobs } from "../roles/repository.ts";
import { aiClassifierConfig, startRoleAiLoop } from "../roles/ai-classifier.ts";
import { connectGuarded } from "../pg-client.ts";
import { createListingIndex } from "../jobs/listings.ts";
import { publicationRequirementSql } from "../jobs/publication-rules.ts";
export const queueName = "board-sync";
/** Second native queue: companies graded A/B/C, run by the priority worker. */
export const priorityQueueName = "board-sync-priority";
export const queueFor = (lane: string) =>
  lane === "priority" ? priorityQueueName : queueName;
type Task = JobWithMetadata<{ run_id: string }>;
/**
 * Resumable listing: store where a run stopped, or clear the cursor once a run
 * reaches the end of the list. A failed run with no new cursor keeps the old
 * one, so a retry carries on from the same place (until it is 24 hours old).
 */
export async function saveListingCursor(
  db: Pick<Pool, "query">,
  boardId: string,
  extraction: Pick<ExtractionResult, "cursor" | "status">,
  resumed: boolean,
) {
  if (extraction.cursor)
    await db.query(
      // A fresh listing (not resumed) starts a new 24-hour window.
      "insert into public.sync_listing_cursors(board_id,next_offset,observed_ids,warning_count) values($1,$2,$3,$4) on conflict(board_id) do update set next_offset=excluded.next_offset,observed_ids=excluded.observed_ids,warning_count=excluded.warning_count,updated_at=clock_timestamp(),started_at=case when $5 then sync_listing_cursors.started_at else clock_timestamp() end",
      [
        boardId,
        extraction.cursor.next_offset,
        extraction.cursor.observed_ids.slice(0, 20000),
        extraction.cursor.warning_count,
        resumed,
      ],
    );
  else if (extraction.status !== "failed")
    await db.query(
      "delete from public.sync_listing_cursors where board_id=$1",
      [boardId],
    );
}

export async function fence(client: PoolClient, id: string, token: string) {
  await client.query(
    "select set_config('directapply.sync_run_id',$1,true),set_config('directapply.sync_token',$2,true)",
    [id, token],
  );
  await client.query("select directapply_auth.assert_sync_lease()");
}
export function createSyncWorker(
  pool: Pool,
  fetcher: AtsFetch = fetch,
  checkpoints: {
    checkpoint?: (name: string, id: string) => Promise<void>;
  } = {},
  options: { lane?: SyncLane } = {},
) {
  // Each worker process serves one lane: "daily" (main worker, also runs
  // admin tasks and maintenance) or "priority" (graded A/B/C companies only).
  const lane: SyncLane = options.lane ?? "daily",
    laneQueue = queueFor(lane);
  const repository = createSyncRepository(pool),
    workerId = randomUUID();
  const boss = new PgBoss({
    db: { executeSql: (sql, values) => pool.query(sql, values) },
    schema: "directapply_queue",
    migrate: false,
    createSchema: false,
    schedule: false,
    supervise: true,
    superviseIntervalSeconds: 10,
  });
  boss.on("error", () =>
    console.error(
      JSON.stringify({
        event: "sync.queue_error",
        worker_id: workerId,
        code: "QUEUE_ERROR",
      }),
    ),
  );
  const running = new Map<string, { task: Task; token: string }>();
  const operations = createOperationsWorker(pool, boss, workerId, fetcher),
    monitoring = createMonitoringRepository(pool);
  const classification = createClassificationWorker(pool, boss);
  const listings = createListingIndex(pool);
  /** Runs that ended before this have no rows left in the table. */
  const prunedUntil = new Map<string, string>();
  /** Where the run-history cleanup carries on; null = from the oldest. */
  let runsPrunedTo: string | null = null;
  let lastMonitoring = 0,
    lastTierRefresh = 0;
  let stopping = false;
  let roleAi: ReturnType<typeof startRoleAiLoop> | null = null;
  const laneConcurrency = (config: SyncSettings) =>
    lane === "priority"
      ? Number(config.priority_concurrency ?? 2)
      : config.concurrency;
  async function start(kind = "worker") {
    await boss.start();
    await pool.query("insert into public.sync_workers(id,kind) values($1,$2)", [
      workerId,
      kind,
    ]);
    await event(pool, "worker.started", null, workerId);
  }
  async function heartbeat() {
    await operations.heartbeat();
    await pool.query(
      "update public.sync_workers set heartbeat_at=clock_timestamp() where id=$1",
      [workerId],
    );
    for (const [id, { task, token }] of running) {
      const lease = (
        await pool.query(
          "select 1 from public.sync_runs where id=$1 and lease_token=$2 and status='running' and not cancel_requested and lease_expires_at>clock_timestamp()",
          [id, token],
        )
      ).rowCount;
      if (!lease) {
        await boss.fail(laneQueue, task, { code: "LEASE_LOST" });
        continue;
      }
      const touched = await boss.touch(laneQueue, task);
      if (!touched.affected) continue;
      await pool.query(
        "update public.sync_runs set lease_expires_at=clock_timestamp()+interval '60 seconds' where id=$1 and lease_token=$2 and status='running' and not cancel_requested and lease_expires_at>clock_timestamp()",
        [id, token],
      );
    }
  }
  async function dispatch() {
    // An intent and its native queue job commit together; a restart can safely replay.
    const { client, guard } = await connectGuarded(pool);
    let open = false;
    try {
      await client.query("begin");
      open = true;
      await client.query("set local statement_timeout='15s'");
      const intents = (
        await client.query(
          "select * from public.sync_runs where enqueued_at is null and status='pending' order by priority desc,scheduled_at limit 100 for update skip locked",
        )
      ).rows;
      const cfg = (await repository.settings()).configuration;
      for (const row of intents) {
        if (row.cancel_requested) {
          await client.query(
            "update public.sync_runs set status='cancelled',completed_at=clock_timestamp() where id=$1",
            [row.id],
          );
          continue;
        }
        await boss.send(
          queueFor(row.lane),
          { run_id: row.id },
          {
            id: row.id,
            singletonKey: row.board_id,
            priority: row.priority,
            group: { id: row.provider },
            retryLimit: cfg.max_attempts - 1,
            retryDelay: cfg.retry_first_minutes * 60,
            retryBackoff: true,
            retryDelayMax: cfg.retry_third_minutes * 60,
            expireInSeconds: 180,
            heartbeatSeconds: 60,
            deleteAfterSeconds: cfg.retention_days * 86400,
            retentionSeconds: cfg.retention_days * 86400,
            db: { executeSql: (sql, values) => client.query(sql, values) },
          },
        );
        await client.query(
          "update public.sync_runs set enqueued_at=clock_timestamp(),max_attempts=$2 where id=$1",
          [row.id, cfg.max_attempts],
        );
      }
      await client.query("commit");
      open = false;
    } finally {
      await guard.release(open);
    }
    // Native pg-boss state is authoritative for queue recovery/settlement.
    await pool.query(
      "update public.sync_runs r set status=case when j.state='failed' then 'failed' when j.state='cancelled' then 'cancelled' else 'retry' end,completed_at=case when j.state in ('failed','cancelled') then clock_timestamp() else null end,error_code=case when j.state='failed' then coalesce(r.error_code,'WORKER_LOST') else r.error_code end from directapply_queue.job j where r.id=j.id and j.name in ('board-sync','board-sync-priority') and r.status in ('running','retry','pending') and j.state in ('retry','failed','cancelled') and (r.lease_expires_at is null or r.lease_expires_at<clock_timestamp())",
    );
    const cancelled = (
      await pool.query(
        "select r.id,r.lane from public.sync_runs r where r.cancel_requested and r.status in ('pending','retry') and r.enqueued_at is not null",
      )
    ).rows;
    for (const row of cancelled) {
      await boss.cancel(queueFor(row.lane), row.id);
      await pool.query(
        "update public.sync_runs set status='cancelled',completed_at=clock_timestamp() where id=$1 and status in ('pending','retry')",
        [row.id],
      );
    }
    // A lost process may leave an ingestion lease behind until native recovery.
    await pool.query(
      "update public.job_ingestion_runs i set status=case when i.new_jobs+i.updated_jobs+i.unchanged_jobs>0 then 'partial' else 'failed' end,completed_at=clock_timestamp(),error_code='WORKER_LOST' from public.sync_runs r where i.sync_run_id=r.id and i.status='running' and r.status in ('retry','failed','cancelled')",
    );
  }
  async function retain() {
    await operations.retain();
    const monitorConfiguration = await monitoring.configuration();
    if (
      Date.now() - lastMonitoring >
      monitorConfiguration.monitor_poll_seconds * 1000
    ) {
      await monitoring.sample();
      lastMonitoring = Date.now();
    }
    const config = (await repository.settings()).configuration;
    // One rule (Durga, 30 Dec 2026): a job is deleted job_keep_days after it
    // was posted, open or closed. One worker does it: the daily lane.
    if (lane === "daily") await pruneOldJobs(config.job_keep_days ?? 30);
    try {
      // Taxonomy changes reclassify stored listing titles (no re-scrape needed).
      await listings.reclassify();
      // Role tags: tag jobs with no tag or older rules, then (if enabled)
      // send a few unclear titles to the AI step. Each job is asked once.
      await tagStaleJobs(pool, 500);
      // Boards whose connection test failed are tested again on a backoff;
      // a pass queues their first fetch (no clicks needed).
      await retestDueBoards(pool, fetcher, repository.enqueue);
      // The AI role step runs in its own loop beside the scans (one job at a
      // time on the local model), so maintenance never waits for it.
      if (
        lane === "daily" &&
        !roleAi &&
        !stopping &&
        aiClassifierConfig().enabled
      )
        roleAi = startRoleAiLoop(pool);
      // Posting score and grade: hourly, so a burst of new jobs is caught fast.
      if (Date.now() - lastTierRefresh > 3_600_000) {
        await pool.query("select directapply_auth.refresh_company_grades()");
        lastTierRefresh = Date.now();
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "listings.maintenance_failed",
          worker_id: workerId,
          code: (error as Error).message.slice(0, 200),
        }),
      );
    }
    // now(), not clock_timestamp(): only a fixed time can use the indexes.
    await pool.query(
      "delete from public.sync_events where ctid in(select ctid from public.sync_events where created_at<now()-make_interval(days=>$1) and (run_id is null or exists(select 1 from public.sync_runs r where r.id=run_id and r.status not in ('pending','running','retry'))) limit 5000)",
      [config.log_retention_days],
    );
    await pruneRunRows("sync_observations", config.log_retention_days);
    await pruneRunRows("sync_job_results", config.log_retention_days);
    // Last: a run can go only once its events and results are gone.
    const pruned = (
      await pool.query(
        "select deleted,next_at from directapply_auth.prune_sync_runs($1,$2::timestamptz)",
        [config.retention_days, runsPrunedTo],
      )
    ).rows[0];
    runsPrunedTo = pruned.next_at;
  }
  /** A failure here must not stop the log cleanup, so it is only reported. */
  async function pruneOldJobs(days: number) {
    try {
      const { deleted } = (
        await pool.query(
          "select directapply_auth.prune_old_jobs($1) as deleted",
          [days],
        )
      ).rows[0];
      if (deleted)
        await event(
          pool,
          "jobs.old_deleted",
          null,
          workerId,
          null,
          `deleted=${deleted}`,
        );
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "jobs.cleanup_failed",
          worker_id: workerId,
          code: (error as Error).message.slice(0, 200),
        }),
      );
    }
  }
  /**
   * Deletes the rows of old runs, found through sync_run_history and each
   * table's run_id key. sync_observations has 21 million rows; reading it to
   * find old ones took all its time to find none (28 Dec 2026).
   */
  async function pruneRunRows(
    table: "sync_observations" | "sync_job_results",
    days: number,
  ) {
    const { cutoff } = (
      await pool.query(
        "select (now()-make_interval(days=>$1))::text as cutoff",
        [days],
      )
    ).rows[0];
    const runs = (
      await pool.query(
        `select r.id,r.completed_at::text as completed_at from public.sync_runs r where r.completed_at<$1::timestamptz and r.completed_at>=$2::timestamptz and r.status not in ('pending','running','retry') and exists(select 1 from public.${table} o where o.run_id=r.id) order by r.completed_at limit 200`,
        [cutoff, prunedUntil.get(table) ?? "-infinity"],
      )
    ).rows;
    if (!runs.length) {
      prunedUntil.set(table, cutoff);
      return;
    }
    await pool.query(
      `delete from public.${table} where ctid=any(array(select ctid from public.${table} where run_id=any($1::uuid[]) limit 5000))`,
      [runs.map((run) => run.id)],
    );
    prunedUntil.set(table, runs[0].completed_at);
  }
  async function claim(config: SyncSettings) {
    const { client, guard } = await connectGuarded(pool);
    let open = false;
    try {
      await client.query("begin");
      open = true;
      await client.query("select pg_advisory_xact_lock(681430131)");
      if (
        stopping ||
        (
          await client.query(
            // Each lane has its own limit; admin tasks share the daily one.
            "select ((select count(*) from public.sync_runs where status='running' and lease_expires_at>clock_timestamp() and lane=$1)+(case when $1='daily' then (select count(*) from public.admin_tasks where status='running' and lease_expires_at>clock_timestamp()) else 0 end))::int n",
            [lane],
          )
        ).rows[0].n >= laneConcurrency(config)
      ) {
        await client.query("commit");
        open = false;
        return null;
      }
      const tasks = await boss.fetch<{ run_id: string }>(laneQueue, {
        batchSize: 1,
        includeMetadata: true,
        groupConcurrency: config.provider_concurrency,
        db: { executeSql: (sql, values) => client.query(sql, values) },
      });
      const task = tasks[0];
      if (!task) {
        await client.query("commit");
        open = false;
        return null;
      }
      if (task.data?.run_id !== task.id) throw new Error("INVALID_TASK");
      const token = randomUUID(),
        row = (
          await client.query(
            "update public.sync_runs set status='running',worker_id=$2,lease_token=$3,lease_expires_at=clock_timestamp()+interval '60 seconds',attempt=$4,started_at=coalesce(started_at,clock_timestamp()) where id=$1 returning *",
            [task.id, workerId, token, task.retryCount + 1],
          )
        ).rows[0];
      await event(client, "task.started", task.id, workerId);
      await client.query("commit");
      open = false;
      return { task, token, row };
    } finally {
      await guard.release(open);
    }
  }
  async function settle(
    id: string,
    token: string,
    task: Task,
    status: string,
    complete: boolean,
    newestOnly = false,
  ) {
    const { client, guard } = await connectGuarded(pool);
    let open = false;
    try {
      await client.query("begin");
      open = true;
      await fence(client, id, token);
      const row = (
        await client.query(
          "select * from public.sync_runs where id=$1 for update",
          [id],
        )
      ).rows[0];
      await client.query(
        "update public.job_ingestion_runs set status=$2,completed_at=clock_timestamp(),duration_ms=greatest(0,extract(epoch from clock_timestamp()-started_at)*1000)::int where id=$1",
        [row.ingestion_run_id, status],
      );
      const done = await boss.complete(laneQueue, task, null, {
        db: { executeSql: (sql, values) => client.query(sql, values) },
      });
      if (!done.affected) throw new Error("LEASE_LOST");
      await client.query(
        "update public.sync_runs set status=$3,completed_at=clock_timestamp(),error_code=null where id=$1 and lease_token=$2",
        [id, token, status],
      );
      await client.query(
        "update public.sync_board_settings set last_completed_at=clock_timestamp(),last_fetch_ok_at=clock_timestamp(),last_success_at=case when $2 or $4 then clock_timestamp() else last_success_at end,last_complete_snapshot_at=case when $2 then clock_timestamp() else last_complete_snapshot_at end,consecutive_failures=0,consecutive_empty=case when $4 then consecutive_empty when $3=0 then consecutive_empty+1 else 0 end where board_id=$1",
        [row.board_id, complete, row.observed_count, newestOnly],
      );
      await client.query(
        "update public.sync_workers set completed=completed+1 where id=$1",
        [workerId],
      );
      await event(client, "task.completed", id, workerId);
      await client.query("commit");
      open = false;
    } finally {
      await guard.release(open);
    }
  }
  async function reconcile(
    context: RunContext,
    ids: string[],
    complete: boolean,
    config: SyncSettings,
    policy: string,
  ) {
    const { client, guard } = await connectGuarded(pool);
    let open = false;
    try {
      await client.query("begin");
      open = true;
      await fence(client, context.sync!.id, context.sync!.token);
      const run = (
        await client.query(
          "select * from public.sync_runs where id=$1 for update",
          [context.sync!.id],
        )
      ).rows[0];
      if (run.reconciled_at) {
        await client.query("commit");
        open = false;
        return;
      }
      const eligibility = (
        await client.query(
          "select b.version,b.is_enabled,b.last_successful_test_at,c.status from public.company_boards b join public.companies c on c.id=b.company_id where b.id=$1 for share of b,c",
          [context.board.id],
        )
      ).rows[0];
      if (
        !eligibility?.is_enabled ||
        !eligibility.last_successful_test_at ||
        eligibility.status !== "active" ||
        eligibility.version !== context.board.version
      )
        throw new Error("SOURCE_CHANGED");
      if (
        (
          await client.query(
            "select max(version)::integer v from public.normalization_rule_versions",
          )
        ).rows[0].v !== run.processing_version
      )
        throw new Error("NORMALIZATION_CHANGED");
      // The ids a scan saw are not logged per run (29 Dec 2026): nothing read the
      // log and it was the largest table. public.job_listings keeps the last time
      // each id was seen. Older rows still age out in maintenance.
      // Even invalid content with a trustworthy identity is an observation, never an absence.
      const seen = (
        await client.query(
          "update public.jobs set consecutive_missing=0,first_missing_at=null,last_missing_at=null,last_seen_sync_run_id=$1 where board_id=$2 and external_job_id=any($3::text[]) returning id",
          [run.id, context.board.id, ids],
        )
      ).rows.map((r) => r.id);
      let missing: string[] = [],
        closed: string[] = [],
        anomaly = false;
      if (complete) {
        missing = (
          await client.query(
            "update public.jobs set consecutive_missing=consecutive_missing+1,first_missing_at=coalesce(first_missing_at,clock_timestamp()),last_missing_at=clock_timestamp(),last_missing_sync_run_id=$1 where board_id=$2 and source_status='active' and external_job_id<>all($3::text[]) and last_missing_sync_run_id is distinct from $1 returning id",
            [run.id, context.board.id, ids],
          )
        ).rows.map((r) => r.id);
        const total = (
          await client.query(
            "select count(*)::int n from public.jobs where board_id=$1 and source_status='active'",
            [context.board.id],
          )
        ).rows[0].n;
        anomaly =
          missing.length > 0 &&
          ((ids.length === 0 && config.empty_snapshot_protection) ||
            (missing.length * 100) / Math.max(1, total) >=
              config.mass_closure_percent);
        const approval = (
          await client.query(
            "select anomaly_ids,anomaly_approved_at from public.sync_runs where board_id=$1 and anomaly_approved_at>clock_timestamp()-interval '24 hours' and scheduled_at<(select scheduled_at from public.sync_runs where id=$2) order by anomaly_approved_at desc limit 1",
            [context.board.id, run.id],
          )
        ).rows[0];
        const allowed = anomaly
          ? missing.filter((id) => approval?.anomaly_ids.includes(id))
          : missing;
        closed = (
          await client.query(
            "update public.jobs set source_status='closed',closed_at=clock_timestamp(),closure_reason='missing_from_confirmed_complete_snapshots' where id=any($1::uuid[]) and consecutive_missing>=$2 and first_missing_at<=clock_timestamp()-make_interval(hours=>$3) and ($4::timestamptz is null or first_missing_at<=$4) returning id",
            [
              allowed,
              config.missing_confirmations,
              config.missing_hours,
              anomaly ? (approval?.anomaly_approved_at ?? null) : null,
            ],
          )
        ).rows.map((r) => r.id);
        if (closed.length)
          await client.query(
            "insert into public.job_activity_logs(job_id,actor_type,action,sync_run_id,worker_id) select unnest($1::uuid[]),'system','sync.closed',$2,$3",
            [closed, run.id, workerId],
          );
      }
      await refreshEffectiveJobs(client, [...seen, ...closed]);
      let published: string[] = [];
      if (policy === "auto") {
        await client.query(
          "select set_config('directapply.job_operation','sync_publish',true)",
        );
        // Completeness rule: any never-published, never-admin-edited draft on
        // this board that has the required fields is published (not only jobs
        // created by this run). Others stay draft with review warnings.
        published = (
          await client.query(
            `update public.jobs j set visibility_status='published',published_at=clock_timestamp()
               from public.job_effective_values e
              where e.job_id=j.id and j.board_id=$1 and j.published_at is null and j.last_admin_modified_at is null and j.visibility_status='draft' and j.source_status='active' and j.effective_publication_valid and not j.admin_blocked and not j.duplicate_suppressed
                and ${publicationRequirementSql(config.publication_requirements)}
            returning j.id`,
            [context.board.id],
          )
        ).rows.map((r) => r.id);
        if (published.length)
          await client.query(
            "insert into public.job_activity_logs(job_id,actor_type,action,sync_run_id,worker_id) select unnest($1::uuid[]),'system','sync.published',$2,$3",
            [published, run.id, workerId],
          );
      }
      await client.query(
        "update public.sync_runs set reconciled_at=case when $7 then clock_timestamp() else null end,missing_jobs=$2,closed_jobs=$3,anomaly=$4,anomaly_ids=$5,published_jobs=$6 where id=$1",
        [
          run.id,
          missing.length,
          closed.length,
          anomaly,
          anomaly ? missing : [],
          published.length,
          complete,
        ],
      );
      await event(
        client,
        complete ? "snapshot.reconciled" : "snapshot.incomplete",
        run.id,
        workerId,
        null,
        anomaly ? "ANOMALY_REVIEW_REQUIRED" : null,
      );
      await client.query("commit");
      open = false;
    } finally {
      await guard.release(open);
    }
  }
  async function processTask(
    item: NonNullable<Awaited<ReturnType<typeof claim>>>,
    config: SyncSettings,
  ) {
    const { task, token, row } = item,
      id = task.id,
      { client: lock, guard: lockGuard } = await connectGuarded(pool);
    let lockOpen = false;
    running.set(id, { task, token });
    const ensure = async () => {
      lockGuard.assertHealthy();
      // Keep the lock transaction active during multi-chunk work while preserving 240s dead-worker reaping.
      await lock.query("select 1");
      const r = (
        await pool.query(
          "select id from public.sync_runs where id=$1 and lease_token=$2 and status='running' and lease_expires_at>clock_timestamp() and not cancel_requested",
          [id, token],
        )
      ).rows[0];
      if (!r) throw new Error("CANCELLED_OR_LEASE_LOST");
    };
    let context: RunContext | undefined;
    try {
      await lock.query("begin");
      lockOpen = true;
      await lock.query("set local idle_in_transaction_session_timeout='240s'");
      const acquired = (
        await lock.query(
          "select pg_try_advisory_xact_lock(681430117,hashtext($1)) locked",
          [row.board_id],
        )
      ).rows[0].locked;
      if (!acquired) throw new Error("BOARD_BUSY");
      if (row.reconciled_at) {
        await settle(id, token, task, "completed", true);
        return;
      }
      await ensure();
      const board = await createBoardRepository(pool).get(row.board_id),
        bs = (
          await pool.query(
            "select s.*,coalesce(cs.enabled,false) effective_enabled from public.sync_board_settings s join public.company_boards b on b.id=s.board_id left join public.company_sync_schedules cs on cs.company_id=b.company_id where s.board_id=$1",
            [row.board_id],
          )
        ).rows[0];
      if (
        !board.is_enabled ||
        board.company_status !== "active" ||
        !board.last_successful_test_at ||
        (row.trigger_type === "scheduled" && !bs.effective_enabled)
      ) {
        await pool.query(
          "update public.sync_runs set status='skipped',error_code='SOURCE_INELIGIBLE',completed_at=clock_timestamp() where id=$1 and lease_token=$2",
          [id, token],
        );
        await boss.complete(laneQueue, task);
        return;
      }
      await pool.query(
        "update public.sync_board_settings set last_started_at=clock_timestamp() where board_id=$1",
        [row.board_id],
      );
      const { client, guard: irGuard } = await connectGuarded(pool);
      let ir,
        irOpen = false;
      try {
        await client.query("begin");
        irOpen = true;
        await client.query("select pg_advisory_xact_lock(681430120)");
        await client.query(
          "update public.job_ingestion_runs set status='partial',completed_at=clock_timestamp(),error_code='WORKER_LOST' where sync_run_id=$1 and status='running'",
          [id],
        );
        await client.query(
          "update public.job_ingestion_runs set status='failed',completed_at=clock_timestamp(),error_code='LEASE_EXPIRED' where board_id=$1 and status in ('pending','running') and lease_expires_at<clock_timestamp()",
          [board.id],
        );
        if (
          (
            await client.query(
              "select 1 from public.job_ingestion_runs where board_id=$1 and status in ('pending','running')",
              [board.id],
            )
          ).rowCount
        )
          throw new Error("BOARD_BUSY");
        ir = (
          await client.query(
            "insert into public.job_ingestion_runs(company_id,board_id,source_provider,trigger_type,status,sync_run_id) values($1,$2,$3,$4,'running',$5) returning id,lease_token",
            [board.company_id, board.id, board.provider, row.trigger_type, id],
          )
        ).rows[0];
        await client.query(
          "update public.sync_runs set ingestion_run_id=$2 where id=$1",
          [id, ir.id],
        );
        await client.query("commit");
        irOpen = false;
      } finally {
        await irGuard.release(irOpen);
      }
      context = {
        id: ir.id,
        token: ir.lease_token,
        actor: null,
        board,
        sync: { id, token },
      };
      const normalizer = new Normalizer(
        (await createNormalizationRepository(pool).configuration()).snapshot,
      );
      await pool.query(
        "update public.sync_runs set processing_version=$2 where id=$1 and lease_token=$3",
        [id, normalizer.snapshot.version, token],
      );
      await event(pool, "extraction.started", id, workerId);
      // Resumable listing: carry on from the last run's cursor (24 h at most).
      const resume =
        (
          await pool.query<ListingCursor>(
            "select next_offset,observed_ids,warning_count from public.sync_listing_cursors where board_id=$1 and started_at>clock_timestamp()-interval '24 hours'",
            [board.id],
          )
        ).rows[0] ?? null;
      // What this scan needs to read (scan-plan.ts).
      const known = (
        await pool.query(
          "select (select count(*)::int from public.job_listings where board_id=$1 and closed_at is null) open_listings,(select version from public.classification_settings where id) roles_version,(select count(*)::int from public.title_tech_checks where is_tech) tech_titles,l.etag,l.state_key,l.full_read_at from (select 1) one left join public.board_list_state l on l.board_id=$1",
          [board.id],
        )
      ).rows[0];
      const stateKey = [
        EXTRACTION_REVISION,
        board.version,
        normalizer.snapshot.version,
        known.roles_version,
        known.tech_titles,
      ].join(":");
      const plan = planScan({
        provider: board.provider,
        now: Date.now(),
        scheduled: row.trigger_type === "scheduled",
        lastFetchOkAt: bs.last_fetch_ok_at,
        lastFullReadAt:
          known.full_read_at > bs.last_complete_snapshot_at
            ? known.full_read_at
            : (bs.last_complete_snapshot_at ?? known.full_read_at),
        openListings: known.open_listings,
        resuming: resume !== null,
        storedEtag: known,
        stateKey,
      });
      context.maxNewJobAgeDays = plan.maxNewJobAgeDays;
      const lookup = importLookup(pool, board, plan);
      const extraction = await withProviderSlot(
        pool,
        board.provider,
        config.provider_concurrency,
        () =>
          extractJobs(board, fetcher, {
            timeoutMs: config.request_timeout_seconds * 1000,
            greenhouseExistingIds: lookup.existingIds,
            greenhouseKnownUpdatedAt: lookup.knownUpdatedAt,
            greenhouseListingContext: lookup.listingContext,
            needsPostingDate: lookup.needsPostingDate,
            needsDetail: lookup.needsDetail,
            siteKnown: lookup.siteKnown,
            maxNewJobAgeDays: plan.maxNewJobAgeDays,
            etag: plan.etag,
            releasedAfter: plan.releasedAfter,
            stopWhenKnown: plan.mode === "newest_first",
            fullList: plan.mode === "full",
            resume,
            resumable: true,
          }),
      );
      await saveListingCursor(pool, board.id, extraction, resume !== null);
      if (extraction.unchanged) {
        // 304: what we saw last time is still listed, and a job that was
        // missing then is still missing, so it can be confirmed closed.
        extraction.observed_ids = (
          await pool.query(
            "select external_job_id from public.jobs where board_id=$1 and source_status='active' and consecutive_missing=0",
            [board.id],
          )
        ).rows.map((job) => job.external_job_id);
        extraction.received = known.open_listings;
      }
      if (plan.mode !== "full")
        await event(
          pool,
          "extraction.planned",
          id,
          workerId,
          null,
          `mode=${plan.mode};unchanged=${extraction.unchanged === true};newest_only=${extraction.newest_only === true};requests=${extraction.request_count ?? 0}`,
        );
      await event(
        pool,
        "extraction.completed",
        id,
        workerId,
        null,
        extraction.error?.code ?? null,
      );
      if (extraction.incremental) {
        const stats = extraction.incremental;
        await event(
          pool,
          "extraction.incremental",
          id,
          workerId,
          null,
          `listed=${extraction.received ?? 0};new_in_window=${stats.new_in_window};outside_window=${stats.outside_window};unknown_date=${stats.unknown_date};tracked_unchanged_skipped=${stats.tracked_unchanged_skipped};indexed_no_role_skipped=${stats.indexed_no_role_skipped};tracked_refreshed=${stats.tracked_refreshed};detail_requests=${stats.detail_requests}${stats.early_stopped === undefined ? "" : `;early_stopped=${stats.early_stopped};pages_skipped=${stats.pages_skipped ?? 0}`}`,
        );
      }
      await ensure();
      await pool.query(
        "update public.sync_runs set source_records=$2,observed_count=$3,extracted_count=$4,snapshot_complete=$5,identity_complete=$6,warnings=$7,request_count=$9,response_bytes=$10,retrieval_ms=$11 where id=$1 and lease_token=$8",
        [
          id,
          extraction.received,
          new Set(extraction.observed_ids).size,
          extraction.extracted,
          extraction.snapshot_complete,
          extraction.identity_complete,
          JSON.stringify(extraction.warnings.slice(0, 20)),
          token,
          extraction.request_count,
          extraction.response_bytes,
          extraction.retrieval_ms,
        ],
      );
      await pool.query(
        "update public.job_ingestion_runs set source_records_received=$2,extracted_records=$3,normalization_version=$4,snapshot_complete=$5,excluded_records=$6,lease_expires_at=clock_timestamp()+interval '2 minutes' where id=$1",
        [
          ir.id,
          extraction.received,
          extraction.extracted,
          normalizer.snapshot.version,
          extraction.snapshot_complete,
          extraction.excluded_records,
        ],
      );
      // Thin index of every listed job (all roles), before role admission.
      // A failure here must not block ingestion of admitted jobs.
      try {
        if (extraction.unchanged) await listings.touch(board.id);
        else
          await listings.record(
            board,
            extraction.jobs,
            extraction.observed_ids,
            extraction.status === "success" &&
              extraction.snapshot_complete &&
              extraction.identity_complete,
          );
      } catch (error) {
        await event(
          pool,
          "listings.failed",
          id,
          workerId,
          null,
          (error as Error).message.slice(0, 200),
        );
      }
      await createJobRepository(pool).ingestJobs(
        context,
        extraction.jobs,
        normalizer,
        ensure,
      );
      await checkpoints.checkpoint?.("after_ingestion", id);
      await event(pool, "normalization.completed", id, workerId);
      await event(pool, "ingestion.completed", id, workerId);
      await ensure();
      const counts = (
        await pool.query(
          "select * from public.job_ingestion_runs where id=$1",
          [ir.id],
        )
      ).rows[0];
      if (extraction.site)
        await saveSiteChecks(
          pool,
          board.id,
          extraction.site,
          extraction.snapshot_complete,
          counts.failed_jobs > 0,
        );
      await pool.query(
        "update public.sync_runs set new_jobs=(select count(*) from public.sync_job_results where run_id=$1 and outcome='new'),updated_jobs=(select count(*) from public.sync_job_results where run_id=$1 and outcome='updated'),normalization_only_updates=(select count(*) from public.sync_job_results where run_id=$1 and outcome='normalization'),unchanged_jobs=(select count(*) from public.sync_job_results where run_id=$1 and outcome='unchanged'),skipped_jobs=$5,failed_jobs=$6 where id=$1 and lease_token=$7 and $2::int>=0 and $3::int>=0 and $4::int>=0",
        [
          id,
          counts.new_jobs,
          counts.updated_jobs,
          counts.unchanged_jobs,
          counts.skipped_jobs + extraction.skipped,
          counts.failed_jobs,
          token,
        ],
      );
      // Mapping failures need not hide observations, but storage failures/configuration
      // changes prevent a snapshot being used to close other records.
      const complete =
        extraction.snapshot_complete &&
        extraction.identity_complete &&
        counts.failed_jobs === 0 &&
        counts.skipped_jobs === 0;
      await pool.query(
        "update public.sync_runs set snapshot_complete=$3 where id=$1 and lease_token=$2",
        [id, token, complete],
      );
      if (extraction.status !== "failed")
        await reconcile(
          context,
          [...new Set(extraction.observed_ids)],
          complete,
          config,
          bs.publication_policy === "inherit"
            ? config.publication_policy
            : bs.publication_policy,
        );
      await checkpoints.checkpoint?.("after_reconciliation", id);
      // The whole list was read. Its ETag is kept only when it was clean and
      // everything in it is stored: then an unchanged list needs no reading.
      if (
        !extraction.unchanged &&
        !extraction.newest_only &&
        !extraction.error &&
        !extraction.cursor
      )
        await pool.query(
          "insert into public.board_list_state(board_id,etag,state_key) values($1,$2,$3) on conflict(board_id) do update set etag=excluded.etag,state_key=excluded.state_key,full_read_at=clock_timestamp()",
          [
            board.id,
            complete ? (extraction.list_etag ?? null) : null,
            stateKey,
          ],
        );
      // An early stop (newest-first list, the rest already seen) or a date
      // filter is a clean run whose snapshot is incomplete: it closes nothing
      // but is not partial.
      const earlyStopped =
        extraction.newest_only === true &&
        extraction.identity_complete &&
        counts.failed_jobs === 0 &&
        counts.skipped_jobs === 0;
      const partial =
        extraction.status !== "success" || !(complete || earlyStopped);
      await pool.query(
        "update public.job_ingestion_runs set status=$2,completed_at=clock_timestamp(),duration_ms=greatest(0,extract(epoch from clock_timestamp()-started_at)*1000)::int,error_code=$3 where id=$1",
        [
          ir.id,
          partial ? "partial" : "completed",
          extraction.error?.code ?? null,
        ],
      );
      // A timeout that left a cursor is not a failure: the next run carries on.
      if (extraction.error && !extraction.cursor)
        throw Object.assign(new Error(extraction.error.code), {
          retryAfterMs: extraction.error.retry_after_ms,
        });
      await ensure();
      await settle(
        id,
        token,
        task,
        partial ? "partial" : "completed",
        complete,
        earlyStopped,
      );
    } catch (error) {
      const candidate =
        (error as { code?: string }).code ?? (error as Error).message;
      const code = /^[A-Z][A-Z_]{1,59}$/.test(candidate)
        ? candidate
        : /^[0-9A-Z]{5}$/.test(candidate)
          ? "DATABASE_" + candidate
          : "SYNC_FAILED";
      const current = (
        await pool.query(
          "select cancel_requested,lease_token from public.sync_runs where id=$1",
          [id],
        )
      ).rows[0];
      if (current?.lease_token === token) {
        if (current.cancel_requested) {
          await boss.cancel(laneQueue, task);
          await pool.query(
            "update public.sync_runs set status='cancelled',completed_at=clock_timestamp() where id=$1 and lease_token=$2",
            [id, token],
          );
        } else {
          const retry = task.retryCount < task.retryLimit;
          await boss.fail(laneQueue, task, { code });
          const delay = Math.max(
            (error as { retryAfterMs?: number }).retryAfterMs ?? 0,
            [
              config.retry_first_minutes * 60000,
              config.retry_second_minutes * 60000,
              config.retry_third_minutes * 60000,
            ][Math.min(task.retryCount, 2)] *
              (0.9 + Math.random() * 0.2),
          );
          if (retry)
            await pool.query(
              "update directapply_queue.job set start_after=greatest(start_after,clock_timestamp()+$2*interval '1 millisecond') where name=$3 and id=$1 and state='retry'",
              [id, delay, laneQueue],
            );
          await pool.query(
            "update public.sync_runs set status=$3,error_code=$4,snapshot_complete=case when reconciled_at is null then false else snapshot_complete end,completed_at=case when $3='failed' then clock_timestamp() else null end,lease_expires_at=clock_timestamp() where id=$1 and lease_token=$2",
            [id, token, retry ? "retry" : "failed", code],
          );
        }
        if (context)
          await pool.query(
            "update public.job_ingestion_runs set status=case when new_jobs+updated_jobs+unchanged_jobs>0 then 'partial' else 'failed' end,error_code=$2,completed_at=clock_timestamp() where id=$1 and status='running'",
            [context.id, code],
          );
        await pool.query(
          "update public.sync_board_settings set last_completed_at=clock_timestamp(),last_failed_at=clock_timestamp(),consecutive_failures=consecutive_failures+1 where board_id=$1",
          [row.board_id],
        );
        await pool.query(
          "update public.sync_workers set failed=failed+1 where id=$1",
          [workerId],
        );
        await event(pool, "task.failed", id, workerId, null, code);
        if (task.retryCount < task.retryLimit)
          await event(pool, "task.retry_scheduled", id, workerId, null, code);
      }
    } finally {
      running.delete(id);
      await lockGuard.release(lockOpen);
    }
  }
  async function tick() {
    await dispatch();
    const config = (await repository.settings()).configuration;
    const tasks: Promise<void>[] = [];
    for (let i = 0; i < laneConcurrency(config); i++) {
      const item = await claim(config);
      if (!item) break;
      tasks.push(processTask(item, config));
    }
    await Promise.all(tasks);
    if (lane === "daily") {
      await operations.tick();
      await classification.tick();
    }
    return tasks.length;
  }
  async function stop() {
    stopping = true;
    await roleAi?.stop();
    await pool.query(
      "update public.sync_workers set stopped_at=clock_timestamp() where id=$1",
      [workerId],
    );
    await event(pool, "worker.stopped", null, workerId);
    await boss.stop({ graceful: true, timeout: 30000 });
  }
  return {
    workerId,
    lane,
    boss,
    start,
    heartbeat,
    dispatch,
    tick,
    stop,
    repository,
    retain,
    operations,
    monitoring,
    classification,
  };
}
