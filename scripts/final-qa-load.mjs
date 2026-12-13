import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { createCompanyRepository } from "../server/companies/repository.ts";
import { createBoardRepository } from "../server/ats/repository.ts";
import { createNormalizationRepository } from "../server/normalization/repository.ts";
import { Normalizer } from "../server/normalization/engine.ts";
import { createJobRepository } from "../server/jobs/repository.ts";
import { createRunRepository } from "../server/jobs/runs.ts";
import { createJobQueries } from "../server/jobs/queries.ts";
import { extractJobs } from "../server/ats/extraction/engine.ts";
const root = await mkdtemp(join(tmpdir(), "directapply-final-load-")),
  password = randomBytes(32).toString("hex");
const postgres = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port: 55449,
  user: "postgres",
  password,
  persistent: false,
  authMethod: "scram-sha-256",
  postgresFlags: ["-h", "127.0.0.1"],
  autoRehydrateSymlinks: true,
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});
let owner,
  web,
  queryCount = 0;
const report = {
  started_at: new Date().toISOString(),
  mode: "synthetic production ingestion/query load; no third-party requests",
  profiles: [],
  database: "disposable PostgreSQL on port 55449",
};
function count(pool) {
  pool.on("connect", (c) => {
    const query = c.query.bind(c);
    c.query = (...args) => {
      queryCount++;
      return query(...args);
    };
  });
}
try {
  await postgres.initialise();
  await postgres.start();
  const config = {
    host: "127.0.0.1",
    port: 55449,
    user: "postgres",
    database: "postgres",
    password,
  };
  owner = new Pool(config);
  count(owner);
  await migrate(owner);
  web = new Pool({ ...config, options: "-c role=directapply_server", max: 12 });
  count(web);
  const actor = randomUUID();
  await owner.query(
    "insert into directapply_auth.\"user\"(id,name,email,\"emailVerified\",role) values($1,'Synthetic performance fixture (no login credentials)',$2,true,'admin')",
    [actor, actor + "@example.test"],
  );
  const company = await createCompanyRepository(web).write(actor, {
      name: "Synthetic performance company",
      website_url: "https://performance.example.test",
    }),
    boards = createBoardRepository(web),
    jobs = createJobRepository(web),
    runs = createRunRepository(web),
    queries = createJobQueries(web),
    normalizer = new Normalizer(
      (await createNormalizationRepository(web).configuration()).snapshot,
    );
  let stored = 0,
    boardIndex = 0;
  for (const target of [10000, 50000, 100000]) {
    const clock = performance.now(),
      initial = queryCount;
    let peak = process.memoryUsage().rss;
    const timer = setInterval(
      () => (peak = Math.max(peak, process.memoryUsage().rss)),
      50,
    );
    let extractionMs = 0,
      processingMs = 0;
    while (stored < target) {
      const identifier = "synthetic-load-" + ++boardIndex,
        board = await boards.write(
          actor,
          {
            company_id: company.id,
            provider: "greenhouse",
            api_region: "global",
            board_identifier: identifier,
            board_name: identifier,
            board_url: "https://job-boards.greenhouse.io/" + identifier,
            is_enabled: true,
          },
          undefined,
          undefined,
          {
            status: "connected",
            provider: "greenhouse",
            board_identifier: identifier,
            http_status: 200,
            job_count: 10000,
            response_time_ms: 0,
            tested_at: new Date().toISOString(),
            error_code: null,
            error_message: null,
          },
        );
      const fixture = {
        jobs: Array.from({ length: 10000 }, (_, i) => ({
          id: stored + i + 1,
          title: "Software Engineer " + (stored + i + 1),
          absolute_url:
            "https://job-boards.greenhouse.io/" +
            identifier +
            "/jobs/" +
            (stored + i + 1),
          content:
            "<p>Synthetic performance fixture. Build and maintain reliable software systems.</p>",
          location: { name: i % 2 ? "London, UK" : "Berlin, Germany" },
          departments: [{ id: 1, name: "Engineering" }],
          updated_at: "2026-12-01T00:00:00Z",
        })),
        meta: { total: 10000 },
      };
      const extracted = await extractJobs(board, async () =>
        Response.json(fixture),
      );
      assert.equal(extracted.snapshot_complete, true);
      extractionMs += extracted.duration_ms;
      await owner.query('delete from directapply_auth."rateLimit"');
      const { context, rejected } = await runs.start(board, actor);
      assert.equal(rejected, false);
      await runs.metadata(context, {
        source_records_received: 10000,
        extracted_records: 10000,
        normalization_version: normalizer.version,
        snapshot_complete: true,
        duplicate_source_records: 0,
        excluded_records: 0,
        warnings: [],
      });
      const start = performance.now();
      await jobs.ingestJobs(context, extracted.jobs, normalizer);
      const result = await runs.finish(context, "success", undefined, 0);
      processingMs += performance.now() - start;
      assert.equal(result.new_jobs, 10000);
      assert.equal(result.failed_jobs, 0);
      stored += 10000;
    }
    clearInterval(timer);
    const queryProfiles = [];
    for (const [name, params] of [
      ["job-list", new URLSearchParams()],
      ["keyword-search", new URLSearchParams("q=Software Engineer")],
      [
        "combined-filter",
        new URLSearchParams(
          "provider=greenhouse&country=GB&workplace_type=unknown",
        ),
      ],
      ["pagination", new URLSearchParams("page=20&page_size=50")],
    ]) {
      const start = performance.now();
      await queries.list(params);
      queryProfiles.push({
        name,
        duration_ms: Math.round((performance.now() - start) * 100) / 100,
      });
    }
    const parallelStart = performance.now();
    await Promise.all(
      Array.from({ length: 6 }, () =>
        queries.list(new URLSearchParams("q=Engineer&page_size=25")),
      ),
    );
    const dbStart = performance.now();
    const total = (await owner.query("select count(*)::int n from public.jobs"))
      .rows[0].n;
    const countMs = performance.now() - dbStart;
    assert.equal(total, target);
    const profile = {
      jobs: target,
      new_jobs: target - (report.profiles.at(-1)?.jobs ?? 0),
      extraction_ms: Math.round(extractionMs),
      ingestion_ms: Math.round(processingMs),
      total_ms: Math.round(performance.now() - clock),
      sql_queries: queryCount - initial,
      peak_rss_bytes: peak,
      ingestion_jobs_per_second: Math.round(
        ((target - (report.profiles.at(-1)?.jobs ?? 0)) * 1000) / processingMs,
      ),
      queries: queryProfiles,
      concurrent_six_queries_ms: Math.round(performance.now() - parallelStart),
      database_count_ms: Math.round(countMs * 100) / 100,
    };
    report.profiles.push(profile);
    console.log(JSON.stringify(profile));
    await writeFile(
      "qa/evidence/final-admin/load-benchmark.json",
      JSON.stringify(report, null, 2),
    );
  }
} catch (error) {
  report.error = { code: error.code, message: error.message };
  process.exitCode = 1;
} finally {
  report.completed_at = new Date().toISOString();
  await writeFile(
    "qa/evidence/final-admin/load-benchmark.json",
    JSON.stringify(report, null, 2),
  );
  await web?.end();
  await owner?.end();
  await postgres.stop().catch(() => {});
}
