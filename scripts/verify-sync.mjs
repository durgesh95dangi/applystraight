import { createCompanyScheduleRepository } from "../server/sync/company-schedules.ts";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { createSyncWorker, fence } from "../server/sync/worker.ts";
import { createSyncRepository } from "../server/sync/repository.ts";
import { createCompanyRepository } from "../server/companies/repository.ts";
import { createBoardRepository } from "../server/ats/repository.ts";
import { officialBoardUrl } from "../src/shared/ats.ts";
import {
  leverPosting,
  usAshbyPosting as ashbyPosting,
  currentFixturePublication,
} from "../tests/fixtures/providers.ts";
import { createIntelligenceRepository } from "../server/intelligence/repository.ts";
import { verifySyncEdges } from "./verify-sync-edges.mjs";
import { testConnection } from "../server/ats/tester.ts";
const root = await mkdtemp(join(tmpdir(), "directapply-sync-")),
  password = randomBytes(32).toString("hex"),
  live = process.argv.includes("--live"),
  benchmark = process.argv.includes("--benchmark");
const db = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port: 55444,
  user: "postgres",
  password,
  persistent: false,
  authMethod: "scram-sha-256",
  postgresFlags: ["-h", "127.0.0.1"],
  autoRehydrateSymlinks: true,
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});
let owner, web, runtime, worker, second;
async function enableCompany(b, actor) {
  const schedules = createCompanyScheduleRepository(web),
    current = await schedules.get(b.company_id);
  await schedules.save(b.company_id, actor, {
    version: current.version,
    enabled: true,
    timezone: "UTC",
    daily_times: ["09:00"],
  });
}
let queryCount = 0;
const countQueries = (pool) => {
  pool.on("connect", (client) => {
    const original = client.query.bind(client);
    client.query = (...args) => {
      queryCount++;
      return original(...args);
    };
  });
};
const report = {
  mode: live ? "live" : benchmark ? "benchmark" : "controlled",
  runtime: process.version,
  checks: [],
  results: [],
};
const check = (name, fn) => {
  fn();
  report.checks.push(name);
};
let records = [ashbyPosting(1, "sync-ashby"), ashbyPosting(2, "sync-ashby")],
  failure = false;
const fetcher = async (url) => {
  if (failure) return new Response("unavailable", { status: 503 });
  const u = new URL(url);
  return Response.json(
    u.hostname === "api.lever.co"
      ? [leverPosting(1)]
      : u.hostname === "api.ashbyhq.com"
        ? {
            jobs: benchmark
              ? [1, 2].map((id) =>
                  ashbyPosting(id, u.pathname.split("/").at(-1)),
                )
              : records,
          }
        : {
            jobs: [
              {
                id: 10,
                first_published: currentFixturePublication(),
                title: "Software Engineer",
                absolute_url: "https://boards.greenhouse.io/sync/jobs/10",
                content: "<p>Build software.</p>",
                location: { name: "New York, NY, United States" },
              },
            ],
            meta: { total: 1 },
          },
  );
};
try {
  await db.initialise();
  await db.start();
  const config = {
    host: "127.0.0.1",
    port: 55444,
    user: "postgres",
    password,
    database: "postgres",
  };
  owner = new Pool(config);
  countQueries(owner);
  await migrate(owner);
  await migrate(owner);
  web = new Pool({ ...config, options: "-c role=directapply_server" });
  countQueries(web);
  runtime = new Pool({
    ...config,
    options: "-c role=directapply_worker",
    max: 24,
  });
  countQueries(runtime);
  const captured = new Map();
  let replay = false;
  const liveFetch = async (url, options) => {
    const key = String(url);
    if (replay) {
      const cached = captured.get(key);
      if (!cached) throw new Error("CAPTURE_MISSING");
      return new Response(cached.body, {
        status: cached.status,
        headers: cached.headers,
      });
    }
    const response = await fetch(url, options);
    captured.set(key, {
      body: await response.clone().text(),
      status: response.status,
      headers: Object.fromEntries(response.headers),
    });
    return response;
  };
  worker = createSyncWorker(runtime, live ? liveFetch : fetcher);
  await worker.start();
  const actor = randomUUID();
  await owner.query(
    "insert into directapply_auth.\"user\"(id,name,email,\"emailVerified\",role) values($1,'Sync tester',$2,true,'admin')",
    [actor, actor + "@example.test"],
  );
  if (!live) {
    const intelligence = createIntelligenceRepository(web);
    await intelligence.write(
      "roles",
      {
        expected_version: (await intelligence.configuration()).version,
        import_enabled: true,
      },
      actor,
      "software-engineer",
    );
  }
  const repo = createSyncRepository(web),
    companies = createCompanyRepository(web),
    boards = createBoardRepository(web);
  async function board(
    provider = "ashby",
    identifier = "sync-ashby",
    region = "global",
  ) {
    const c = await companies.write(actor, {
        name: "Sync " + randomUUID(),
        website_url: "https://" + randomUUID() + ".example.test",
      }),
      b = {
        company_id: c.id,
        provider,
        board_identifier: identifier,
        api_region: region,
        board_name: identifier,
        board_url: officialBoardUrl({
          provider,
          board_identifier: identifier,
          api_region: region,
        }),
        is_enabled: true,
      };
    const connection = live
      ? await testConnection(b, liveFetch)
      : {
          status: "connected",
          message: "Controlled verification",
          tested_at: new Date().toISOString(),
          http_status: 200,
          job_count: 2,
          error_code: null,
          error_message: null,
          response_time_ms: 1,
        };
    if (connection.status !== "connected")
      throw new Error("LIVE_CONNECTION_" + connection.error_code);
    return boards.write(actor, b, undefined, undefined, connection);
  }
  async function run(b) {
    const intent = await repo.enqueue(b.id, actor);
    await worker.tick();
    const row = (
      await owner.query("select * from public.sync_runs where id=$1", [
        intent.id,
      ])
    ).rows[0];
    report.results.push({
      provider: b.provider,
      status: row.status,
      attempt: row.attempt,
      new: row.new_jobs,
      updated: row.updated_jobs,
      unchanged: row.unchanged_jobs,
      missing: row.missing_jobs,
      closed: row.closed_jobs,
      reopened: row.reopened_jobs,
      code: row.error_code,
    });
    return row;
  }
  if (live) {
    for (const [provider, name, region] of [
      ["greenhouse", "greenhouse", "global"],
      ["lever", "spotify", "global"],
      ["lever", "prima", "eu"],
      ["ashby", "linear", "global"],
    ]) {
      const b = await board(provider, name, region),
        r = await run(b);
      assert.equal(r.status, "completed");
      assert.ok(r.source_records >= r.new_jobs);
      if (provider === "lever") assert.equal(r.new_jobs, 0);
      replay = true;
      const repeated = await run(b);
      replay = false;
      assert.equal(repeated.status, "completed");
      assert.equal(repeated.new_jobs, 0);
      assert.equal(repeated.unchanged_jobs, r.new_jobs);
      report.checks.push(
        provider +
          " " +
          region +
          " live connection/queue/worker/import and captured repeat",
      );
    }
  } else if (benchmark) {
    for (const count of [10, 100, 500, 1000]) {
      const ids = [];
      const start = performance.now(),
        mem = process.memoryUsage().rss;
      for (let i = 0; i < count; i++) {
        const b = await board("ashby", "bench-" + count + "-" + i);
        await enableCompany(b, actor);
        ids.push(b.id);
      }
      await owner.query(
        "update public.company_sync_schedules set next_run_at=clock_timestamp()-interval '1 minute' where company_id in(select company_id from public.company_boards where id=any($1::uuid[]))",
        [ids],
      );
      const schedulerStart = performance.now(),
        initialQueries = queryCount;
      const scheduled = await repo.schedule();
      assert.equal(scheduled, count);
      const schedulerMs = performance.now() - schedulerStart;
      let peak = process.memoryUsage().rss;
      const memorySampler = setInterval(() => {
          peak = Math.max(peak, process.memoryUsage().rss);
        }, 50),
        processingStart = performance.now();
      let ticks = 0;
      while (
        (
          await owner.query(
            "select count(*)::int n from public.sync_runs where status in ('pending','running','retry')",
          )
        ).rows[0].n
      ) {
        await worker.tick();
        ticks++;
        if (ticks > count + 5) throw new Error("BACKLOG_STALLED");
      }
      clearInterval(memorySampler);
      const processMs = performance.now() - processingStart,
        metrics = (
          await owner.query(
            "select count(*)::int tasks,count(*) filter(where status in ('failed','partial'))::int failures,coalesce(sum(new_jobs),0)::int jobs,avg(extract(epoch from started_at-scheduled_at))::float average_queue_wait_seconds,max(extract(epoch from completed_at-started_at))::float maximum_run_seconds from public.sync_runs where board_id=any($1::uuid[])",
            [ids],
          )
        ).rows[0];
      assert.equal(metrics.tasks, count);
      assert.equal(metrics.failures, 0);
      report.results.push({
        boards: count,
        scheduled,
        duration_ms: Math.round(performance.now() - start),
        rss_delta: process.memoryUsage().rss - mem,
        ticks,
        scheduler_ms: Math.round(schedulerMs),
        processing_ms: Math.round(processMs),
        database_queries: queryCount - initialQueries,
        peak_rss_bytes: peak,
        peak_rss_delta_bytes: peak - mem,
        jobs_per_minute: Math.round((metrics.jobs * 60000) / processMs),
        backlog_remaining: 0,
        ...metrics,
      });
    }
  } else {
    const b = await board();
    let r = await run(b);
    check("first import inserts two", () => {
      assert.equal(r.status, "completed");
      assert.equal(r.new_jobs, 2);
    });
    const original = (
      await owner.query(
        "select id,first_seen_at from public.jobs where board_id=$1 order by external_job_id",
        [b.id],
      )
    ).rows;
    r = await run(b);
    check("replay has zero insertions", () => {
      assert.equal(r.new_jobs, 0);
      assert.equal(r.unchanged_jobs, 2);
    });
    records = [
      ashbyPosting(1, "sync-ashby", { title: "Senior Engineer updated" }),
      ashbyPosting(2, "sync-ashby"),
      ashbyPosting(3, "sync-ashby"),
    ];
    r = await run(b);
    check("changed content updates; new identity inserts", () => {
      assert.equal(r.new_jobs, 1);
      assert.equal(r.updated_jobs, 1);
      assert.equal(r.unchanged_jobs, 1);
    });
    records = [ashbyPosting(1, "sync-ashby")];
    r = await run(b);
    check("first absence never closes", () => {
      assert.equal(r.missing_jobs, 2);
      assert.equal(r.closed_jobs, 0);
      assert.equal(r.anomaly, true);
    });
    await repo.action(
      r.id,
      "approve",
      actor,
      "Controlled fixture confirms these exact two source postings disappeared.",
    );
    await owner.query(
      "alter table public.jobs disable trigger guard_job_write",
    );
    await owner.query(
      "update public.jobs set first_missing_at=clock_timestamp()-interval '7 hours' where board_id=$1 and consecutive_missing>0",
      [b.id],
    );
    await owner.query("alter table public.jobs enable trigger guard_job_write");
    r = await run(b);
    check("confirmed timed missing cohort closes", () =>
      assert.equal(r.closed_jobs, 2),
    );
    records = [
      ashbyPosting(1, "sync-ashby"),
      ashbyPosting(2, "sync-ashby"),
      ashbyPosting(3, "sync-ashby"),
    ];
    r = await run(b);
    check("returning identities reopen", () => {
      assert.equal(r.new_jobs, 0);
      assert.equal(r.reopened_jobs, 2);
    });
    const after = (
      await owner.query(
        "select id,first_seen_at from public.jobs where board_id=$1 order by external_job_id",
        [b.id],
      )
    ).rows;
    check("IDs and discovery dates preserved", () =>
      assert.deepEqual(after.slice(0, 2), original),
    );
    failure = true;
    r = await run(b);
    check("failure retries without closing", () => {
      assert.equal(r.status, "retry");
      assert.equal(r.closed_jobs, 0);
    });
    await repo.action(r.id, "cancel", actor);
    await worker.dispatch();
    failure = false;
    records = [];
    r = await run(b);
    check("unexpected empty snapshot protected", () => {
      assert.equal(r.closed_jobs, 0);
      assert.equal(r.anomaly, true);
    });
    const c = await runtime.connect();
    try {
      await c.query("begin");
      await assert.rejects(() => fence(c, r.id, randomUUID()));
      await c.query("rollback");
      report.checks.push("stale worker token rejected");
    } finally {
      c.release();
    }
    await assert.rejects(() =>
      web.query("select * from directapply_queue.job"),
    );
    report.checks.push("web role cannot read queue internals");
    await assert.rejects(() =>
      repo.saveSettings(actor, { version: 1, concurrency: 100 }),
    );
    report.checks.push("unsafe settings rejected");
    // Dec 14 review: the same opening posted twice on one board (two source
    // ids, same title and places) is linked to the older copy, not shown twice.
    {
      const before = records;
      records = [
        ashbyPosting(41, "sync-dedupe", { title: "Software Engineer (m/f/d)" }),
        ashbyPosting(42, "sync-dedupe", { title: "Software Engineer (m/w/d)" }),
      ];
      const db = await board("ashby", "sync-dedupe");
      const dr = await run(db);
      const rows = (
        await owner.query(
          "select id,duplicate_suppressed,canonical_job_id,is_customer_eligible from public.jobs where board_id=$1 order by first_seen_at,id",
          [db.id],
        )
      ).rows;
      const links = (
        await owner.query(
          "select review_status,detection_rule_version from public.job_duplicate_candidates where job_id=any($1::uuid[]) or candidate_job_id=any($1::uuid[])",
          [rows.map((row) => row.id)],
        )
      ).rows;
      check("same opening under two source ids is linked, not deleted", () => {
        assert.equal(dr.status, "completed");
        assert.equal(rows.length, 2);
        assert.equal(rows.filter((row) => row.duplicate_suppressed).length, 1);
        const kept = rows.find((row) => !row.duplicate_suppressed);
        const linked = rows.find((row) => row.duplicate_suppressed);
        assert.equal(linked.canonical_job_id, kept.id);
        assert.equal(linked.is_customer_eligible, false);
        assert.equal(links.length, 1);
        assert.equal(links[0].review_status, "confirmed");
        assert.equal(links[0].detection_rule_version, "auto-1.1.0");
      });
      const again = await run(db);
      check("re-sync keeps one link and no new rows", () => {
        assert.equal(again.new_jobs, 0);
      });
      records = before;
    }
    for (const provider of ["greenhouse", "lever"]) {
      const pb = await board(provider, "sync-" + provider);
      const pr = await run(pb);
      check(provider + " shared pipeline", () =>
        assert.equal(pr.status, "completed"),
      );
    }
    second = createSyncWorker(runtime, fetcher);
    await second.start();
    const pending = await repo.enqueue(b.id, actor);
    await Promise.all([worker.tick(), second.tick()]);
    report.checks.push("two workers process one logical board once");
    assert.equal(
      (
        await owner.query("select attempt from public.sync_runs where id=$1", [
          pending.id,
        ])
      ).rows[0].attempt,
      1,
    );
    await enableCompany(b, actor);
    await owner.query(
      "update public.company_sync_schedules set next_run_at=clock_timestamp()-interval '1 minute' where company_id=(select company_id from public.company_boards where id=$1)",
      [b.id],
    );
    // Daily lane: a company scanned inside the daily window is skipped (no
    // second scan in the same cycle) and its next daily scan moves out.
    const skipped = await repo.schedule(),
      pushed = (
        await owner.query(
          "select next_run_at>clock_timestamp()+interval '20 hours' later from public.company_sync_schedules where company_id=(select company_id from public.company_boards where id=$1)",
          [b.id],
        )
      ).rows[0].later;
    check("daily lane skips a company scanned this cycle", () => {
      assert.equal(skipped, 0);
      assert.equal(pushed, true);
    });
    await owner.query(
      "update public.sync_runs set completed_at=completed_at-interval '2 days' where company_id=(select company_id from public.company_boards where id=$1) and status='completed'",
      [b.id],
    );
    await owner.query(
      "update public.company_sync_schedules set next_run_at=clock_timestamp()-interval '1 minute' where company_id=(select company_id from public.company_boards where id=$1)",
      [b.id],
    );
    const nums = await Promise.all([repo.schedule(), repo.schedule()]);
    check("two schedulers enqueue once", () =>
      assert.equal(nums[0] + nums[1], 1),
    );
    await worker.tick();
    await worker.heartbeat();
    const overview = await repo.overview(new URLSearchParams());
    check("worker heartbeat visible", () =>
      assert.ok(overview.workers.some((w) => w.healthy)),
    );
    await verifySyncEdges({
      owner,
      web,
      runtime,
      repo,
      board,
      actor,
      report,
      config,
    });
  }
  console.log(JSON.stringify(report));
} catch (e) {
  console.error(
    JSON.stringify({
      failed: true,
      name: e.name,
      code: e.code,
      message: e.message,
      stack: e.stack?.split("\n").slice(0, 15),
    }),
  );
  process.exitCode = 1;
} finally {
  await second?.stop().catch(() => {});
  await worker?.stop().catch(() => {});
  await web?.end();
  await runtime?.end();
  await owner?.end();
  await db.stop().catch(() => {});
  await mkdir(".local-checks/step11", { recursive: true });
  await writeFile(
    ".local-checks/step11/" + report.mode + ".json",
    JSON.stringify(report, null, 2),
  );
}
