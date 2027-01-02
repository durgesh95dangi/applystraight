import { createCompanyScheduleRepository } from "../server/sync/company-schedules.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { Pool } from "pg";
import { createSyncWorker, fence } from "../server/sync/worker.ts";
import { createSyncService } from "../server/sync/service.ts";
import { createJobManagement } from "../server/jobs/management.ts";
import { createRunRepository } from "../server/jobs/runs.ts";
// US postings: jobs only elsewhere and not remote are not stored (30 Dec 2026).
import {
  usAshbyPosting as ashbyPosting,
  usLeverPosting as leverPosting,
} from "../tests/fixtures/providers.ts";
export async function verifySyncEdges({
  owner,
  web,
  runtime,
  repo,
  board,
  actor,
  report,
  config,
}) {
  const record = (name) => report.checks.push(name);
  let rows = [ashbyPosting(21, "edge-sync")],
    mode = "normal",
    point = null,
    worker;
  const fake = async (url) =>
    new URL(url).pathname.endsWith("/process-crash")
      ? Response.json({
          jobs: [21, 22, 23].map((id) => ashbyPosting(id, "process-crash")),
        })
      : new URL(url).pathname.endsWith("/lock-terminated")
        ? Response.json({
            jobs: [21, 22].map((id) => ashbyPosting(id, "lock-terminated")),
          })
        : mode === "partial" &&
            Number(new URL(url).searchParams.get("skip") ?? 0) > 0
          ? new Response("", { status: 503 })
          : mode === "failed"
            ? new Response("", { status: 503 })
            : Response.json(mode === "partial" ? rows : { jobs: rows });
  worker = createSyncWorker(runtime, fake, {
    checkpoint: async (name, id) => {
      if (point?.name === name) {
        const handler = point;
        point = null;
        await handler.fn(id);
      }
    },
  });
  await worker.start();
  const b = await board("ashby", "edge-sync"),
    get = async (id) =>
      (await owner.query("select * from public.sync_runs where id=$1", [id]))
        .rows[0];
  const run = async (target = b) => {
    const queued = await repo.enqueue(target.id, actor);
    await worker.tick();
    return get(queued.id);
  };
  const setCompanyEnabled = async (enabled) => {
    const schedules = createCompanyScheduleRepository(web),
      current = await schedules.get(b.company_id);
    return schedules.save(b.company_id, actor, {
      version: current.version,
      enabled,
      timezone: "UTC",
      daily_times: ["09:00"],
    });
  };
  try {
    const loginPassword = randomUUID();
    await owner.query(
      "create role sync_qa_login login nosuperuser nocreatedb nocreaterole password '" +
        loginPassword +
        "'",
    );
    await owner.query("grant directapply_worker to sync_qa_login");
    const loginPool = new Pool({
      ...config,
      user: "sync_qa_login",
      password: loginPassword,
      options: "-c role=directapply_worker",
    });
    const loginWorker = createSyncWorker(loginPool, fake);
    try {
      await loginWorker.start();
      await loginWorker.repository.schedule();
      await loginWorker.dispatch();
      await loginWorker.retain();
      await loginWorker.tick();
      await loginWorker.heartbeat();
    } finally {
      await loginWorker.stop();
      await loginPool.end();
    }
    record(
      "dedicated non-owner worker LOGIN can schedule dispatch retain and heartbeat",
    );
    let r = await run();
    assert.equal(r.status, "completed");
    // A crash after ingestion commits must retain unique per-logical-run outcomes.
    point = {
      name: "after_ingestion",
      fn: async () => {
        throw new Error("TEST_INTERRUPTION");
      },
    };
    rows.push(ashbyPosting(22, "edge-sync"));
    r = await run();
    assert.equal(r.status, "retry");
    await owner.query(
      "update directapply_queue.job set start_after=clock_timestamp()-interval '1 second' where id=$1",
      [r.id],
    );
    await worker.tick();
    r = await get(r.id);
    assert.equal(r.status, "completed");
    assert.equal(r.new_jobs, 1);
    assert.equal(r.unchanged_jobs, 1);
    record(
      "interruption after ingestion retries without duplicate rows or counts",
    );
    point = {
      name: "after_reconciliation",
      fn: async () => {
        throw new Error("TEST_INTERRUPTION");
      },
    };
    rows = [ashbyPosting(21, "edge-sync")];
    r = await run();
    assert.equal(r.status, "retry");
    const before = (
      await owner.query(
        "select consecutive_missing from public.jobs where board_id=$1 and external_job_id=$2",
        [b.id, ashbyPosting(22).id],
      )
    ).rows[0].consecutive_missing;
    await owner.query(
      "update directapply_queue.job set start_after=clock_timestamp()-interval '1 second' where id=$1",
      [r.id],
    );
    await worker.tick();
    assert.equal((await get(r.id)).status, "completed");
    assert.equal(
      (
        await owner.query(
          "select consecutive_missing from public.jobs where board_id=$1 and external_job_id=$2",
          [b.id, ashbyPosting(22).id],
        )
      ).rows[0].consecutive_missing,
      before,
    );
    record(
      "interruption after reconciliation finalizes without another missing observation",
    );
    // Invalid content is still seen; invalid identities make the snapshot unsafe.
    rows = [ashbyPosting(21, "edge-sync", { title: "" })];
    r = await run();
    assert.equal(r.status, "partial");
    assert.equal(r.missing_jobs, 0);
    assert.equal(
      (
        await owner.query(
          "select consecutive_missing from public.jobs where board_id=$1 and external_job_id=$2",
          [b.id, ashbyPosting(21).id],
        )
      ).rows[0].consecutive_missing,
      0,
    );
    record(
      "invalid mapped title retains reliable observation and prevents closures",
    );
    rows = [
      ashbyPosting(21, "edge-sync", { id: null, jobUrl: null, applyUrl: null }),
    ];
    r = await run();
    assert.equal(r.identity_complete, false);
    assert.equal(r.missing_jobs, 0);
    record("invalid identity blocks missing reconciliation");
    rows = Array.from({ length: 250 }, (_, index) =>
      leverPosting(1000 + index, "edge-sync"),
    );
    mode = "partial";
    r = await run(await board("lever", "edge-pagination"));
    assert.equal(r.status, "retry");
    assert.equal(r.snapshot_complete, false);
    assert.equal(r.missing_jobs, 0);
    assert.equal(r.closed_jobs, 0);
    await repo.action(r.id, "cancel", actor);
    await worker.dispatch();
    mode = "normal";
    record(
      "later provider page failure retains valid jobs without missing reconciliation",
    );
    rows = [];
    point = {
      name: "after_ingestion",
      fn: async () => {
        const snapshot = (
          await owner.query(
            "select configuration_snapshot from public.normalization_rule_versions order by version desc limit 1",
          )
        ).rows[0].configuration_snapshot;
        const next = snapshot.version + 1;
        await owner.query(
          "insert into public.normalization_rule_versions(version,configuration_snapshot) values($1,$2)",
          [next, JSON.stringify({ ...snapshot, version: next })],
        );
      },
    };
    r = await run();
    assert.equal(r.status, "retry");
    assert.equal(r.error_code, "NORMALIZATION_CHANGED");
    assert.equal(r.snapshot_complete, false);
    assert.equal(r.missing_jobs, 0);
    await repo.action(r.id, "cancel", actor);
    await worker.dispatch();
    record(
      "empty snapshot cannot reconcile after normalization configuration changes",
    );
    rows = [ashbyPosting(21, "edge-sync"), ashbyPosting(22, "edge-sync")];
    let reached, release;
    const ready = new Promise((resolve) => (reached = resolve)),
      hold = new Promise((resolve) => (release = resolve));
    point = {
      name: "after_ingestion",
      fn: async () => {
        reached();
        await hold;
      },
    };
    const queued = await repo.enqueue(b.id, actor),
      pending = worker.tick();
    await ready;
    const handler = createSyncService(web, async () => ({ id: actor })),
      path = "/api/admin/companies/" + b.company_id + "/sync";
    const response = await handler(
      new Request("http://local" + path, { method: "POST" }),
      path,
    );
    const publicRun = (await response.json()).runs[0];
    assert.equal(Object.hasOwn(publicRun, "lease_token"), false);
    record("Sync Now hides active worker lease tokens");
    const manual = await createRunRepository(web).start(
      await (
        await import("../server/ats/repository.ts")
      )
        .createBoardRepository(web)
        .get(b.id),
      actor,
    );
    assert.equal(manual.rejected, true);
    record("manual import cannot overlap automated board ingestion");
    await repo.action(queued.id, "cancel", actor);
    release();
    await pending;
    assert.equal((await get(queued.id)).status, "cancelled");
    record("running cancellation is cooperative and prevents reconciliation");
    let reached2, release2;
    const ready2 = new Promise((resolve) => (reached2 = resolve)),
      hold2 = new Promise((resolve) => (release2 = resolve));
    point = {
      name: "after_ingestion",
      fn: async () => {
        reached2();
        await hold2;
      },
    };
    const stale = await repo.enqueue(b.id, actor),
      processing = worker.tick();
    await ready2;
    await owner.query(
      "update public.sync_runs set lease_expires_at=clock_timestamp()-interval '5 seconds' where id=$1",
      [stale.id],
    );
    await worker.heartbeat();
    assert.equal(
      (
        await owner.query(
          "select lease_expires_at>clock_timestamp() valid from public.sync_runs where id=$1",
          [stale.id],
        )
      ).rows[0].valid,
      false,
    );
    const c = await runtime.connect();
    try {
      await c.query("begin");
      await assert.rejects(async () =>
        fence(c, stale.id, (await get(stale.id)).lease_token),
      );
      await c.query("rollback");
    } finally {
      c.release();
    }
    release2();
    await processing;
    await repo.action(stale.id, "cancel", actor);
    await worker.dispatch();
    record("expired attempt cannot be revived or fence a transaction");
    await setCompanyEnabled(true);
    const priority = await repo.enqueue(b.id, null, "scheduled");
    await worker.dispatch();
    await repo.enqueue(b.id, actor);
    assert.equal(
      (
        await owner.query(
          "select priority from directapply_queue.job where id=$1",
          [priority.id],
        )
      ).rows[0].priority,
      100,
    );
    await repo.action(priority.id, "priority", actor, 7);
    assert.equal(
      (
        await owner.query(
          "select priority from directapply_queue.job where id=$1",
          [priority.id],
        )
      ).rows[0].priority,
      7,
    );
    await repo.action(priority.id, "cancel", actor);
    await worker.dispatch();
    record(
      "priority promotion and administrator adjustment update native queue",
    );
    await setCompanyEnabled(false);
    await owner.query(
      "update public.company_sync_schedules set next_run_at=clock_timestamp()-interval '1 minute' where company_id=(select company_id from public.company_boards where id=$1)",
      [b.id],
    );
    assert.equal(await repo.schedule(), 0);
    r = await run();
    assert.equal(r.status, "completed");
    await setCompanyEnabled(true);
    record(
      "disabled company schedule blocks scheduling and permits explicit Sync Now",
    );
    const management = createJobManagement(web),
      job = (
        await owner.query(
          "select * from public.jobs where board_id=$1 order by external_job_id limit 1",
          [b.id],
        )
      ).rows[0];
    await management.overrides(actor, job.id, {
      expected_version: job.admin_version,
      values: { title_normalized: "Administrator corrected title" },
      reason: "Preserve the editorial title during source updates.",
    });
    const corrected = (
      await owner.query("select * from public.jobs where id=$1", [job.id])
    ).rows[0];
    await management.action(actor, job.id, {
      expected_version: corrected.admin_version,
      action: "hide",
    });
    const manualJob = await management.manual(actor, {
      company_id: b.company_id,
      input: {
        title: "Manual verification job",
        description_html: "<p>Build reliable software.</p>",
        apply_url: "https://careers.example.test/manual",
      },
      selections: {},
    });
    await owner.query(
      "update public.sync_board_settings set publication_policy='auto' where board_id=$1",
      [b.id],
    );
    rows = [
      ashbyPosting(21, "edge-sync", { title: "Changed source title" }),
      ashbyPosting(22, "edge-sync"),
      ashbyPosting(23, "edge-sync"),
    ];
    r = await run();
    assert.equal(r.published_jobs, 1);
    const preserved = (
      await owner.query(
        "select j.visibility_status,e.title_normalized from public.jobs j join public.job_effective_values e on e.job_id=j.id where j.id=$1",
        [job.id],
      )
    ).rows[0];
    assert.equal(preserved.visibility_status, "hidden");
    assert.equal(preserved.title_normalized, "Administrator corrected title");
    assert.equal(
      (
        await owner.query(
          "select source_status,consecutive_missing from public.jobs where id=$1",
          [manualJob.id],
        )
      ).rows[0].consecutive_missing,
      0,
    );
    record(
      "auto-publication affects new eligible jobs and preserves overrides hidden drafts and manual jobs",
    );
    const duplicate = (
      await owner.query(
        "select id,admin_version from public.jobs where board_id=$1 and external_job_id=$2",
        [b.id, ashbyPosting(22).id],
      )
    ).rows[0];
    const canonical = (
      await owner.query(
        "select id from public.jobs where board_id=$1 and external_job_id=$2",
        [b.id, ashbyPosting(23).id],
      )
    ).rows[0];
    await management.transaction(actor, async (client) => {
      await client.query(
        "update public.jobs set duplicate_suppressed=true,canonical_job_id=$2 where id=$1",
        [duplicate.id, canonical.id],
      );
    });
    await run();
    assert.equal(
      (
        await owner.query(
          "select duplicate_suppressed from public.jobs where id=$1",
          [duplicate.id],
        )
      ).rows[0].duplicate_suppressed,
      true,
    );
    record("synchronization preserves confirmed duplicate suppression");
    // A separate process is killed while holding the ingestion checkpoint. Real DB
    // leases and native queue expiration then recover under another worker.
    const crashBoard = await board("ashby", "process-crash");
    const crash = await repo.enqueue(crashBoard.id, actor);
    const child = spawn(
      process.execPath,
      ["--experimental-strip-types", "scripts/sync-crash-fixture.mjs"],
      {
        env: { ...process.env, SYNC_TEST_CONFIG: JSON.stringify(config) },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let readyText = "";
    const crashedReady = new Promise((resolve, reject) => {
      child.stdout.on("data", (buffer) => {
        readyText += buffer;
        if (readyText.includes("CHECKPOINT_READY")) resolve();
      });
      child.once("error", reject);
      child.once("exit", (code) => {
        if (!readyText.includes("CHECKPOINT_READY"))
          reject(new Error("Fixture exited " + code));
      });
    });
    await crashedReady;
    const exited = once(child, "exit");
    child.kill("SIGKILL");
    await exited;
    await owner.query(
      "update public.sync_runs set lease_expires_at=clock_timestamp()-interval '2 minutes' where id=$1",
      [crash.id],
    );
    await owner.query(
      "update directapply_queue.job set started_on=clock_timestamp()-interval '10 minutes',heartbeat_on=clock_timestamp()-interval '10 minutes' where id=$1",
      [crash.id],
    );
    await owner.query(
      "update directapply_queue.queue set monitor_claim_on=null,monitor_on=null where name='board-sync'",
    );
    await worker.boss.supervise("board-sync");
    await owner.query(
      "update directapply_queue.job set start_after=clock_timestamp()-interval '1 second' where id=$1 and state='retry'",
      [crash.id],
    );
    await worker.tick();
    assert.equal((await get(crash.id)).status, "completed");
    assert.equal(
      (
        await owner.query(
          "select count(*)::int n from public.jobs where board_id=$1",
          [crashBoard.id],
        )
      ).rows[0].n,
      3,
    );
    record(
      "killed independent worker recovers through native expiration and retry",
    );
    await owner.query(
      "insert into public.sync_events(event,created_at) values('old.fixture',clock_timestamp()-interval '400 days')",
    );
    await worker.retain();
    assert.equal(
      (
        await owner.query(
          "select count(*)::int n from public.sync_events where event='old.fixture'",
        )
      ).rows[0].n,
      0,
    );
    record("retention prunes old logs while preserving permanent jobs");
    const observed = async (old) =>
      (
        await owner.query(
          `select count(*)::int n from public.sync_observations where run_id${old ? "=" : "<>"}$1`,
          [crash.id],
        )
      ).rows[0].n;
    // Scans no longer log the ids they saw. Rows from before still age out.
    assert.equal((await observed(true)) + (await observed(false)), 0);
    await owner.query(
      `insert into public.sync_observations(run_id, external_job_id)
       select id, 'before-' || n from generate_series(1, 3) n,
         (select id from public.sync_runs where id = $1
          union all
          (select id from public.sync_runs where id <> $1 limit 1)) runs`,
      [crash.id],
    );
    const kept = await observed(false);
    assert.ok((await observed(true)) > 0 && kept > 0);
    await owner.query(
      "update public.sync_runs set completed_at=clock_timestamp()-interval '400 days' where id=$1",
      [crash.id],
    );
    // The worker above already found nothing old; a new one starts afresh.
    const pruner = createSyncWorker(runtime, fake);
    await pruner.start();
    try {
      await pruner.retain();
      assert.equal(await observed(true), 0);
      await pruner.retain();
      assert.equal(await observed(false), kept);
      assert.ok(await get(crash.id));
    } finally {
      await pruner.stop();
    }
    record("retention prunes the rows of old runs only, and keeps the runs");
    const crashJobs = (
      await owner.query(
        "select id from public.jobs where board_id=$1 order by id",
        [crashBoard.id],
      )
    ).rows;
    const expiredJobId = crashJobs[0].id;
    await owner.query(
      "insert into public.job_overrides(job_id,field_name,override_value,source_value_at_creation,reason,created_by,updated_by) values($1,'title_normalized','\"Expired\"'::jsonb,'\"Original\"'::jsonb,'Retention fixture',$2,$2)",
      [expiredJobId, actor],
    );
    const ageClient = await owner.connect();
    try {
      await ageClient.query("begin");
      await ageClient.query("set local session_replication_role = replica");
      await ageClient.query(
        "update public.jobs set first_seen_at=clock_timestamp()-interval '25 hours' where id=$1",
        [expiredJobId],
      );
      await ageClient.query("commit");
    } catch (error) {
      await ageClient.query("rollback");
      throw error;
    } finally {
      ageClient.release();
    }
    await worker.retain();
    assert.equal(
      (
        await owner.query(
          "select count(*)::int n from public.jobs where id=$1",
          [expiredJobId],
        )
      ).rows[0].n,
      1,
    );
    assert.equal(
      (
        await owner.query(
          "select count(*)::int n from public.jobs where board_id=$1",
          [crashBoard.id],
        )
      ).rows[0].n,
      3,
    );
    record("worker retention keeps jobs younger than 30 days");

    // A job goes 30 days after it was posted, open or closed.
    const setJob = async (id, sql, values = []) => {
      const client = await owner.connect();
      try {
        await client.query("begin");
        await client.query("set local session_replication_role = replica");
        await client.query(`update public.jobs set ${sql} where id=$1`, [
          id,
          ...values,
        ]);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    };
    const postedAgo = (days) =>
      `source_published_at=clock_timestamp()-interval '${days} days'`;
    const left = async () =>
      (
        await owner.query(
          "select id from public.jobs where board_id=$1 order by id",
          [crashBoard.id],
        )
      ).rows.map((row) => row.id);
    const [oldJob, recentJob, openJob] = crashJobs.map((row) => row.id);
    await setJob(oldJob, postedAgo(31));
    await setJob(recentJob, postedAgo(29));
    // An open copy still points to the old job: the old job has to wait.
    await setJob(openJob, "canonical_job_id=$2,duplicate_suppressed=true", [
      oldJob,
    ]);
    await worker.retain();
    assert.equal((await left()).length, 3);
    await setJob(openJob, "canonical_job_id=null,duplicate_suppressed=false");
    await worker.retain();
    assert.deepEqual(await left(), [recentJob, openJob].sort());
    const orphans = (
      await owner.query(
        "select (select count(*) from public.job_overrides where job_id=$1)+(select count(*) from public.classification_tasks where job_id=$1)+(select count(*) from public.job_effective_values where job_id=$1)+(select count(*) from public.job_activity_logs where job_id=$1)+(select count(*) from directapply_auth.job_source_payloads where job_id=$1) n",
        [oldJob],
      )
    ).rows[0].n;
    assert.equal(Number(orphans), 0);
    // The floor: nobody can ask for less than 7 days.
    await setJob(recentJob, postedAgo(5));
    await runtime.query("select directapply_auth.prune_old_jobs(0)");
    assert.equal((await left()).length, 2);
    // Without a posting date the day we found it counts.
    await setJob(
      openJob,
      "source_published_at=null,first_seen_at=clock_timestamp()-interval '31 days'",
    );
    await worker.retain();
    assert.deepEqual(await left(), [recentJob]);
    record("jobs are deleted 30 days after posting, younger ones stay");

    // Run history: 30 days, except runs a job still points to.
    const finished = (
      await owner.query(
        "select r.id,exists(select 1 from public.jobs j where r.id in (j.created_sync_run_id,j.last_seen_sync_run_id,j.last_missing_sync_run_id) or j.last_ingestion_run_id=r.ingestion_run_id) or exists(select 1 from public.job_activity_logs l where l.sync_run_id=r.id) used from public.sync_runs r where r.status not in ('pending','running','retry')",
      )
    ).rows;
    const used = finished.filter((row) => row.used).map((row) => row.id),
      unused = finished.filter((row) => !row.used).map((row) => row.id);
    assert.ok(used.length > 0 && unused.length > 1);
    const recentRun = unused.pop();
    const countRuns = async (ids) =>
      (
        await owner.query(
          "select count(*)::int n from public.sync_runs where id=any($1::uuid[])",
          [ids],
        )
      ).rows[0].n;
    const saved = (
      await owner.query(
        "select id,completed_at::text completed_at from public.sync_runs where id=any($1::uuid[])",
        [used],
      )
    ).rows;
    await owner.query(
      "update public.sync_runs set completed_at=clock_timestamp()-interval '31 days' where id=any($1::uuid[])",
      [[...used, ...unused]],
    );
    await owner.query(
      "update public.sync_runs set completed_at=clock_timestamp()-interval '29 days' where id=$1",
      [recentRun],
    );
    await owner.query(
      "update public.sync_events set created_at=clock_timestamp()-interval '31 days' where run_id=any($1::uuid[])",
      [[...used, ...unused, recentRun]],
    );
    const cleaner = createSyncWorker(runtime, fake);
    await cleaner.start();
    try {
      await cleaner.retain();
      await cleaner.retain();
    } finally {
      await cleaner.stop();
    }
    assert.equal(await countRuns(unused), 0);
    assert.equal(await countRuns(used), used.length);
    assert.equal(await countRuns([recentRun]), 1);
    for (const row of saved)
      await owner.query(
        "update public.sync_runs set completed_at=$2::timestamptz where id=$1",
        [row.id, row.completed_at],
      );
    record("unused runs older than 30 days are deleted, used ones stay");
    const lockKillBoard = await board("ashby", "lock-terminated");
    const lockKillRun = await repo.enqueue(lockKillBoard.id, actor);
    point = {
      name: "after_ingestion",
      fn: async () => {
        const terminated = (
          await owner.query(
            "select pg_terminate_backend(l.pid) from pg_locks l join pg_stat_activity a on a.pid=l.pid where l.locktype='advisory' and l.classid=681430117::oid and l.objsubid=2 and l.granted and a.state='idle in transaction' and a.pid<>pg_backend_pid()",
          )
        ).rowCount;
        assert.ok(terminated > 0);
        await new Promise((resolve) => setTimeout(resolve, 100));
      },
    };
    await worker.tick();
    assert.equal((await get(lockKillRun.id)).status, "retry");
    assert.equal((await get(lockKillRun.id)).error_code, "DATABASE_57P01");
    await owner.query(
      "update directapply_queue.job set start_after=clock_timestamp()-interval '1 second' where id=$1 and state='retry'",
      [lockKillRun.id],
    );
    await worker.tick();
    assert.equal((await get(lockKillRun.id)).status, "completed");
    record(
      "terminated advisory-lock connection fails cleanly without crashing worker",
    );
  } finally {
    await worker.stop();
  }
}
