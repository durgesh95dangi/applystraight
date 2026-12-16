// Verifies the posting score, grades, burst boost and the two scan lanes
// (daily + priority) added 15 Dec 2026. Run: npm run test:scan-lanes
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { createSyncWorker } from "../server/sync/worker.ts";
import { createSyncRepository } from "../server/sync/repository.ts";
import { createCompanyRepository } from "../server/companies/repository.ts";
import { createBoardRepository } from "../server/ats/repository.ts";
import { createCompanyScheduleRepository } from "../server/sync/company-schedules.ts";
import { officialBoardUrl } from "../src/shared/ats.ts";
import { ashbyPosting } from "../tests/fixtures/providers.ts";

const root = await mkdtemp(join(tmpdir(), "directapply-lanes-")),
  password = randomBytes(32).toString("hex");
const db = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port: 55446,
  user: "postgres",
  password,
  persistent: false,
  authMethod: "scram-sha-256",
  postgresFlags: ["-h", "127.0.0.1"],
  autoRehydrateSymlinks: true,
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});
const checks = [];
const check = async (name, fn) => {
  await fn();
  checks.push(name);
};
const fetcher = async (url) =>
  Response.json({
    jobs: [ashbyPosting(1, new URL(url).pathname.split("/").at(-1))],
  });
let owner, web, runtime, daily, priority;
try {
  await db.initialise();
  await db.start();
  const config = {
    host: "127.0.0.1",
    port: 55446,
    user: "postgres",
    password,
    database: "postgres",
  };
  owner = new Pool(config);
  await migrate(owner);
  web = new Pool({ ...config, options: "-c role=directapply_server" });
  runtime = new Pool({
    ...config,
    options: "-c role=directapply_worker",
    max: 12,
  });
  // Stopping the database at the end closes idle connections; ignore that.
  for (const pool of [owner, web, runtime]) pool.on("error", () => {});
  const actor = randomUUID();
  await owner.query(
    "insert into directapply_auth.\"user\"(id,name,email,\"emailVerified\",role) values($1,'Lane tester',$2,true,'admin')",
    [actor, actor + "@example.test"],
  );
  const companies = createCompanyRepository(web),
    boards = createBoardRepository(web),
    schedules = createCompanyScheduleRepository(web),
    // The scheduler runs as the worker role in production.
    workerRepo = createSyncRepository(runtime);
  async function company(name) {
    const c = await companies.write(actor, {
      name: name + " " + randomUUID(),
      website_url: "https://" + randomUUID() + ".example.test",
    });
    const identifier = "lane-" + randomUUID().slice(0, 8);
    const b = await boards.write(
      actor,
      {
        company_id: c.id,
        provider: "ashby",
        board_identifier: identifier,
        api_region: "global",
        board_name: identifier,
        board_url: officialBoardUrl({
          provider: "ashby",
          board_identifier: identifier,
          api_region: "global",
        }),
        is_enabled: true,
      },
      undefined,
      undefined,
      {
        status: "connected",
        message: "Controlled verification",
        tested_at: new Date().toISOString(),
        http_status: 200,
        job_count: 1,
        error_code: null,
        error_message: null,
        response_time_ms: 1,
      },
    );
    const current = await schedules.get(c.id);
    await schedules.save(c.id, actor, {
      version: current.version,
      enabled: true,
      timezone: "UTC",
      daily_times: ["09:00", "21:00"],
      frequency: "auto",
    });
    return { company: c.id, board: b.id };
  }
  // New (non-baseline) listings first seen N days ago.
  async function listings(target, ages) {
    for (const days of ages)
      await owner.query(
        "insert into public.job_listings(board_id,company_id,external_job_id,title,first_seen_at,last_seen_at) values($1,$2,$3,'Engineer',clock_timestamp()-($4::float8*interval '1 day'),clock_timestamp())",
        [target.board, target.company, randomUUID(), days],
      );
  }
  const row = async (target) =>
    (
      await owner.query(
        "select * from public.company_sync_schedules where company_id=$1",
        [target.company],
      )
    ).rows[0];
  const refresh = () =>
    runtime.query("select directapply_auth.refresh_company_grades()");

  const busy = await company("Busy"),
    steady = await company("Steady"),
    slow = await company("Slow"),
    quiet = await company("Quiet"),
    burst = await company("Burst"),
    off = await company("Inactive");
  await listings(busy, Array(11).fill(1)); // 33 points
  await listings(steady, [1, 1, 1, 10, 10]); // 3*3 + 2*2 = 13 points
  await listings(slow, [20, 20, 20, 20, 20]); // 5 points
  await listings(quiet, [40]); // outside 30 days = 0
  await listings(off, Array(11).fill(1));
  {
    const client = await owner.connect();
    await client.query("begin");
    await client.query("select set_config('directapply.actor_id',$1,true)", [
      actor,
    ]);
    await client.query(
      "update public.companies set status='inactive' where id=$1",
      [off.company],
    );
    await client.query("commit");
    client.release();
  }
  await refresh();

  await check("score weights recent jobs and sets grades", async () => {
    const [a, b, c, d] = await Promise.all(
      [busy, steady, slow, quiet].map(row),
    );
    assert.deepEqual(
      [a, b, c, d].map((r) => [r.posting_score, r.grade]),
      [
        [33, "A"],
        [13, "B"],
        [5, "C"],
        [0, "D"],
      ],
    );
    assert.equal(a.new_jobs_7d, 11);
    assert.equal(b.new_jobs_30d, 5);
  });
  await check(
    "graded companies join the priority lane, D does not",
    async () => {
      for (const target of [busy, steady, slow])
        assert.ok((await row(target)).priority_next_run_at);
      assert.equal((await row(quiet)).priority_next_run_at, null);
    },
  );

  await check("a grade only drops below 80% of its cutoff", async () => {
    // Steady: B (cutoff 12). Move 1 job out of the window -> 11 points: keep B.
    await owner.query(
      "update public.job_listings set first_seen_at=clock_timestamp()-interval '40 days' where external_job_id=(select external_job_id from public.job_listings where company_id=$1 and first_seen_at<clock_timestamp()-interval '9 days' limit 1)",
      [steady.company],
    );
    await refresh();
    assert.deepEqual(
      [(await row(steady)).posting_score, (await row(steady)).grade],
      [11, "B"],
    );
    // Another one -> 9 points (< 9.6): drops to C.
    await owner.query(
      "update public.job_listings set first_seen_at=clock_timestamp()-interval '40 days' where company_id=$1 and first_seen_at between clock_timestamp()-interval '30 days' and clock_timestamp()-interval '9 days'",
      [steady.company],
    );
    await refresh();
    assert.deepEqual(
      [(await row(steady)).posting_score, (await row(steady)).grade],
      [9, "C"],
    );
  });

  await check("burst after 30 quiet days boosts to grade B", async () => {
    await listings(burst, [0.1, 0.1, 0.1]); // 9 points = C on score alone
    await refresh();
    const r = await row(burst);
    assert.equal(r.score_grade, "C");
    assert.equal(r.grade, "B");
    assert.ok(new Date(r.boost_until) > new Date(Date.now() + 2 * 86400000));
    assert.ok(
      new Date(r.priority_next_run_at) <= new Date(Date.now() + 31 * 60000),
    );
  });

  await check("moving up a grade pulls the next priority scan in", async () => {
    await owner.query(
      "update public.company_sync_schedules set priority_next_run_at=clock_timestamp()+interval '11 hours',priority_last_queued_at=clock_timestamp()-interval '1 hour' where company_id=$1",
      [slow.company],
    );
    await listings(slow, Array(10).fill(1)); // 5 + 30 = 35 -> A
    await refresh();
    const r = await row(slow);
    assert.equal(r.grade, "A");
    assert.ok(
      new Date(r.priority_next_run_at) <= new Date(Date.now() + 31 * 60000),
    );
  });

  await check("a pinned grade wins over the score", async () => {
    const current = await schedules.get(quiet.company);
    const saved = await schedules.save(quiet.company, actor, {
      version: current.version,
      enabled: true,
      timezone: "UTC",
      daily_times: current.daily_times.map((t) => t.slice(0, 5)),
      frequency: "grade_a",
    });
    assert.equal(saved.frequency, "grade_a");
    assert.equal(saved.grade_override, "A");
    assert.ok(saved.priority_next_run_at);
    const back = await schedules.save(quiet.company, actor, {
      version: saved.version,
      enabled: true,
      timezone: "UTC",
      daily_times: saved.daily_times.map((t) => t.slice(0, 5)),
      frequency: "auto",
    });
    assert.equal(back.grade_override, null);
    assert.equal(back.priority_next_run_at, null);
  });

  // Make everything due on both lanes.
  await owner.query(
    "update public.company_sync_schedules set next_run_at=clock_timestamp()-interval '1 minute',priority_next_run_at=case when priority_next_run_at is null then null else clock_timestamp()-interval '1 minute' end",
  );
  await check("priority lane queues only active A/B/C companies", async () => {
    const queued = await workerRepo.schedule(["priority"]);
    const runs = (
      await owner.query(
        "select company_id,lane from public.sync_runs where status='pending'",
      )
    ).rows;
    assert.equal(queued, 4); // busy, steady, slow, burst
    assert.ok(runs.every((r) => r.lane === "priority"));
    const ids = runs.map((r) => r.company_id);
    assert.ok(!ids.includes(off.company));
    assert.ok(!ids.includes(quiet.company));
    const b = await row(busy);
    // Next A scan in 3.6-4h; daily scan pushed out a full day.
    const hours = (new Date(b.priority_next_run_at) - Date.now()) / 3600000;
    assert.ok(hours > 3.5 && hours <= 4, String(hours));
    assert.ok(new Date(b.next_run_at) > new Date(Date.now() + 22 * 3600000));
  });
  await check(
    "daily lane queues the rest, never inactive companies",
    async () => {
      const queued = await workerRepo.schedule(["daily"]);
      assert.equal(queued, 1); // quiet only; graded ones were pushed out
      const run = (
        await owner.query(
          "select lane from public.sync_runs where company_id=$1 and status='pending'",
          [quiet.company],
        )
      ).rows[0];
      assert.equal(run.lane, "daily");
      assert.equal(
        (
          await owner.query(
            "select count(*)::int n from public.sync_runs where company_id=$1",
            [off.company],
          )
        ).rows[0].n,
        0,
      );
    },
  );

  daily = createSyncWorker(runtime, fetcher);
  priority = createSyncWorker(runtime, fetcher, {}, { lane: "priority" });
  await daily.start();
  await priority.start("priority");
  await check("each worker runs only its own lane", async () => {
    await daily.dispatch();
    for (let i = 0; i < 3; i++) await priority.tick();
    const byLane = (
      await owner.query(
        "select lane,status,count(*)::int n from public.sync_runs group by 1,2 order by 1,2",
      )
    ).rows;
    assert.deepEqual(byLane, [
      { lane: "daily", status: "pending", n: 1 },
      { lane: "priority", status: "completed", n: 4 },
    ]);
    await daily.tick();
    const left = (
      await owner.query(
        "select count(*)::int n from public.sync_runs where status<>'completed'",
      )
    ).rows[0].n;
    assert.equal(left, 0);
  });
  await check(
    "a priority run waiting to be queued is not doubled by daily",
    async () => {
      await owner.query(
        "update public.company_sync_schedules set next_run_at=clock_timestamp()-interval '1 minute' where company_id=$1",
        [busy.company],
      );
      // Busy was scanned minutes ago by the priority lane: daily skips it.
      assert.equal(await workerRepo.schedule(["daily"]), 0);
    },
  );
  console.log(JSON.stringify({ ok: true, checks }));
} catch (e) {
  console.error(
    JSON.stringify({
      failed: true,
      after: checks.at(-1) ?? null,
      message: e.message,
      stack: e.stack?.split("\n").slice(0, 8),
    }),
  );
  process.exitCode = 1;
} finally {
  await priority?.stop().catch(() => {});
  await daily?.stop().catch(() => {});
  await web?.end().catch(() => {});
  await runtime?.end().catch(() => {});
  await owner?.end().catch(() => {});
  await db.stop().catch(() => {});
}
