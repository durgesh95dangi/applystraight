// Verifies that scheduled scans read less and lose nothing (30 Dec 2026):
// ETag, date filter and job pages only for new ids, on a disposable database.
// Run: npm run test:smart-scan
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
import { usAshbyPosting as ashbyPosting } from "../tests/fixtures/providers.ts";

const root = await mkdtemp(join(tmpdir(), "directapply-smart-")),
  password = randomBytes(32).toString("hex"),
  port = 55447;
const db = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port,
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
const hoursAgo = (hours) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();

// The three fake providers. `seen` lists every request made.
let ashbyJobs = [1, 2].map((id) => ashbyPosting(id, "smart-ashby"));
let ashbyVersion = 1;
let smart = [];
let bamboo = [];
let seen = [];
const fetcher = async (input, init) => {
  const url = new URL(input);
  seen.push(url);
  if (url.hostname === "api.ashbyhq.com") {
    const etag = `"v${ashbyVersion}"`;
    if (new Headers(init.headers).get("if-none-match") === etag)
      return new Response(null, { status: 304 });
    return Response.json({ jobs: ashbyJobs }, { headers: { etag } });
  }
  if (url.hostname === "api.smartrecruiters.com") {
    const id = /\/postings\/([^/]+)$/.exec(url.pathname)?.[1];
    if (id)
      return Response.json({
        ...smart.find((job) => job.id === id),
        jobAd: {
          sections: { jobDescription: { title: "Job", text: "<p>Build.</p>" } },
        },
      });
    const after = Date.parse(url.searchParams.get("releasedAfter") ?? "");
    const list = smart.filter(
      (job) => !(Date.parse(job.releasedDate) <= after),
    );
    const offset = Number(url.searchParams.get("offset"));
    return Response.json({
      totalFound: list.length,
      content: list.slice(offset, offset + 100),
    });
  }
  const id = /\/careers\/(\d+)\/detail$/.exec(url.pathname)?.[1];
  if (id)
    return Response.json({
      result: {
        jobOpening: {
          jobOpeningName: "Software Engineer",
          jobOpeningStatus: "Open",
          datePosted: bamboo.find((job) => job.id === id).posted.slice(0, 10),
          description: "<p>Build reliable services.</p>",
        },
      },
    });
  return Response.json({
    result: bamboo.map((job) => ({
      id: job.id,
      jobOpeningName: "Software Engineer",
      location: { city: "Austin", state: "Texas" },
    })),
  });
};

let owner, web, runtime, worker;
try {
  await db.initialise();
  await db.start();
  const config = {
    host: "127.0.0.1",
    port,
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
  for (const pool of [owner, web, runtime]) pool.on("error", () => {});
  const actor = randomUUID();
  await owner.query(
    "insert into directapply_auth.\"user\"(id,name,email,\"emailVerified\",role) values($1,'Scan tester',$2,true,'admin')",
    [actor, actor + "@example.test"],
  );
  const companies = createCompanyRepository(web),
    boards = createBoardRepository(web),
    schedules = createCompanyScheduleRepository(web),
    repo = createSyncRepository(web);
  async function board(provider, identifier) {
    const c = await companies.write(actor, {
      name: "Smart " + randomUUID(),
      website_url: "https://" + randomUUID() + ".example.test",
    });
    const source = {
      provider,
      board_identifier: identifier,
      api_region: "global",
    };
    const b = await boards.write(
      actor,
      {
        ...source,
        company_id: c.id,
        board_name: identifier,
        board_url: officialBoardUrl(source),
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
      daily_times: ["09:00"],
    });
    return b;
  }
  worker = createSyncWorker(runtime, fetcher);
  await worker.start();
  // Sync Now always reads everything; `scheduled` makes it a normal scan.
  async function scan(target, scheduled = true) {
    const { id } = await repo.enqueue(target.id, actor);
    if (scheduled)
      await owner.query(
        "update public.sync_runs set trigger_type='scheduled' where id=$1",
        [id],
      );
    seen = [];
    await worker.tick();
    const run = (
      await owner.query("select * from public.sync_runs where id=$1", [id])
    ).rows[0];
    assert.equal(run.status, "completed", run.error_code ?? run.status);
    return { run, requests: seen };
  }
  const jobs = async (target) =>
    (
      await owner.query(
        "select external_job_id id,source_status status,description_text is not null described from public.jobs where board_id=$1 order by 1",
        [target.id],
      )
    ).rows;
  const settings = async (target) =>
    (
      await owner.query(
        "select * from public.sync_board_settings where board_id=$1",
        [target.id],
      )
    ).rows[0];

  await check("ETag: an unchanged list is one empty answer", async () => {
    const b = await board("ashby", "smart-ashby");
    await scan(b);
    assert.equal((await jobs(b)).length, 2);
    const again = await scan(b);
    assert.equal(again.requests.length, 1);
    assert.equal(Number(again.run.response_bytes), 0);
    assert.equal(again.run.snapshot_complete, true);
    assert.equal(again.run.source_records, 2);
    assert.ok((await jobs(b)).every((job) => job.status === "active"));

    // A new job changes the ETag, so it is found on the next scan.
    ashbyJobs = [...ashbyJobs, ashbyPosting(3, "smart-ashby")];
    ashbyVersion++;
    assert.ok(Number((await scan(b)).run.response_bytes) > 0);
    assert.equal((await jobs(b)).length, 3);

    // A removed job closes, although later scans get no list at all.
    ashbyJobs = ashbyJobs.slice(1);
    ashbyVersion++;
    await scan(b);
    // Past the job guard: only time is moved here.
    const client = await owner.connect();
    await client.query("begin");
    await client.query("set local session_replication_role=replica");
    await client.query(
      "update public.jobs set first_missing_at=clock_timestamp()-interval '7 hours' where board_id=$1 and consecutive_missing>0",
      [b.id],
    );
    await client.query("commit");
    client.release();
    const confirm = await scan(b);
    assert.equal(Number(confirm.run.response_bytes), 0);
    assert.equal(confirm.run.closed_jobs, 1);
    assert.deepEqual((await jobs(b)).map((job) => job.status).sort(), [
      "active",
      "active",
      "closed",
    ]);
    const open = await owner.query(
      "select count(*)::int n from public.job_listings where board_id=$1 and closed_at is null",
      [b.id],
    );
    assert.equal(open.rows[0].n, 2);

    // Sync Now ignores the ETag.
    assert.ok(Number((await scan(b, false)).run.response_bytes) > 0);
  });

  await check(
    "SmartRecruiters: only recent jobs, pages only for new ones",
    async () => {
      const job = (id, hours, name = "Software Engineer") => ({
        id,
        name,
        releasedDate: hoursAgo(hours),
        location: { city: "Austin", region: "TX", country: "us" },
      });
      // 150 old jobs that match a role, too old to be added.
      smart = Array.from({ length: 150 }, (_, i) =>
        job("old" + i, 24 * 40 + i),
      );
      const b = await board("smartrecruiters", "SmartAcme");
      const pages = (requests) =>
        requests.filter((url) => /\/postings\/[^/]+$/.test(url.pathname))
          .length;
      const first = await scan(b);
      assert.equal(pages(first.requests), 0);
      assert.equal(first.requests.length, 2);

      smart = [job("new1", 5), job("driver", 4, "Delivery Driver"), ...smart];
      const second = await scan(b);
      assert.ok(second.requests[0].searchParams.get("releasedAfter"));
      assert.equal(second.requests.length, 2); // one list page, one job page
      assert.deepEqual(await jobs(b), [
        { id: "new1", status: "active", described: true },
      ]);
      // Outside the US and India: its page is read once, and it is not stored.
      smart.unshift({
        ...job("berlin", 2),
        location: { city: "Berlin", region: "BE", country: "de" },
      });
      assert.equal(pages((await scan(b)).requests), 1);
      assert.equal((await jobs(b)).length, 1);
      const third = await scan(b);
      assert.equal(third.requests.length, 1);
      // Clean, but it closes nothing and is not a full read.
      assert.equal(third.run.snapshot_complete, false);
      const state = await settings(b);
      assert.ok(state.last_success_at > state.last_complete_snapshot_at);
      assert.equal(state.consecutive_empty, 0);

      // Weeks later it still asks only for recent jobs.
      await owner.query(
        "update public.sync_board_settings set last_complete_snapshot_at=clock_timestamp()-interval '20 days' where board_id=$1",
        [b.id],
      );
      await owner.query(
        "update public.board_list_state set full_read_at=clock_timestamp()-interval '20 days' where board_id=$1",
        [b.id],
      );
      const later = await scan(b);
      assert.ok(later.requests[0].searchParams.get("releasedAfter"));
      assert.equal(later.requests.length, 1);

      // A job deleted at 30 days does not come back while the company lists it.
      const client = await owner.connect();
      await client.query("begin");
      await client.query("set local session_replication_role=replica");
      for (const table of ["jobs", "job_listings"])
        await client.query(
          `update public.${table} set source_published_at=null,first_seen_at=clock_timestamp()-interval '31 days' where board_id=$1 and external_job_id='new1'`,
          [b.id],
        );
      await client.query("commit");
      client.release();
      smart.find((item) => item.id === "new1").releasedDate = null;
      await worker.retain();
      assert.deepEqual(await jobs(b), []);

      // Sync Now reads the whole list, and opens no old page either.
      const full = await scan(b, false);
      assert.deepEqual(await jobs(b), []);
      assert.equal(full.requests[0].searchParams.get("releasedAfter"), null);
      assert.equal(full.run.snapshot_complete, true);
      assert.equal(pages(full.requests), 0);
    },
  );

  await check("BambooHR: a job page is opened once", async () => {
    bamboo = [
      { id: "1", posted: hoursAgo(10) },
      { id: "2", posted: hoursAgo(24 * 60) },
    ];
    const b = await board("bamboohr", "smartbamboo");
    assert.equal((await scan(b)).requests.length, 3);
    assert.deepEqual(
      (await jobs(b)).map((job) => job.id),
      ["1"],
    );
    // Job 1 is stored; job 2 is known to be too old from its first reading.
    assert.equal((await scan(b)).requests.length, 1);
    assert.deepEqual(
      (await jobs(b)).map((job) => job.id),
      ["1"],
    );
    bamboo.push({ id: "3", posted: hoursAgo(3) });
    assert.equal((await scan(b)).requests.length, 2);
    assert.deepEqual(await jobs(b), [
      { id: "1", status: "active", described: true },
      { id: "3", status: "active", described: true },
    ]);
  });
  console.log(JSON.stringify({ ok: true, checks }));
} catch (error) {
  console.error(error);
  console.log(JSON.stringify({ ok: false, checks }));
  process.exitCode = 1;
} finally {
  await worker?.stop();
  for (const pool of [owner, web, runtime]) await pool?.end();
  await db.stop();
}
