import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { createCompanyRepository } from "../server/companies/repository.ts";
import { createBoardRepository } from "../server/ats/repository.ts";
import { testConnection } from "../server/ats/tester.ts";
import { officialBoardUrl } from "../src/shared/ats.ts";
import { extractJobs } from "../server/ats/extraction/engine.ts";
import { createNormalizationRepository } from "../server/normalization/repository.ts";
import { Normalizer } from "../server/normalization/engine.ts";
import { createJobRepository } from "../server/jobs/repository.ts";
import { createRunRepository } from "../server/jobs/runs.ts";
import { leverPosting, ashbyPosting } from "../tests/fixtures/providers.ts";
const live = process.argv.includes("--live"),
  password = randomBytes(32).toString("hex"),
  port = live ? 55443 : 55442,
  root = await mkdtemp(join(tmpdir(), "directapply-providers-"));
const database = new EmbeddedPostgres({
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
let owner, runtime;
const report = {
  timestamp: new Date().toISOString(),
  runtime: process.version,
  mode: live
    ? "limited live public GETs; isolated permanent storage and captured repeat ingestion"
    : "synthetic extraction/normalization/ingestion benchmark",
  methodology:
    "One measured run per provider/size. Validation is envelope validation; mapping includes per-record validation. Retrieval includes response decoding/JSON parsing. RSS delta is not peak memory or Worker CPU. Live repeat uses the captured complete response, with no repeated source fetch. Synthetic 5k uses the internal repository and a 16 MiB per-response offline profile; interactive imports retain their 1k cap and production extraction defaults to 8 MiB per response/32 MiB total. Isolated rate counters reset between datasets; production limits are unchanged.",
  results: [],
};
try {
  await database.initialise();
  await database.start();
  const config = {
    host: "127.0.0.1",
    port,
    user: "postgres",
    database: "postgres",
    password,
  };
  owner = new Pool(config);
  await migrate(owner);
  await migrate(owner);
  runtime = new Pool({
    ...config,
    options: "-c role=directapply_server",
    max: 4,
  });
  const actor = randomUUID();
  await owner.query(
    "insert into directapply_auth.\"user\"(id,name,email,\"emailVerified\",role) values($1,'Provider verification',$2,true,'admin')",
    [actor, actor + "@example.test"],
  );
  const companies = createCompanyRepository(runtime),
    boards = createBoardRepository(runtime),
    jobs = createJobRepository(runtime),
    runs = createRunRepository(runtime),
    normalizer = new Normalizer(
      (await createNormalizationRepository(runtime).configuration()).snapshot,
    );
  const datasets = live
    ? [
        { provider: "lever", identifier: "spotify", region: "global" },
        { provider: "lever", identifier: "prima", region: "eu" },
        { provider: "ashby", identifier: "linear", region: "global" },
        { provider: "ashby", identifier: "ashby", region: "global" },
        { provider: "greenhouse", identifier: "greenhouse", region: "global" },
      ]
    : ["lever", "ashby"].flatMap((provider) =>
        [100, 500, 1000, 5000].map((count) => ({
          provider,
          count,
          identifier: "synthetic-" + provider + "-" + count,
          region: "global",
        })),
      );
  for (const dataset of datasets) {
    await owner.query('delete from directapply_auth."rateLimit"');
    const start = performance.now(),
      memory = process.memoryUsage().rss;
    const company = await companies.write(actor, {
        name:
          (live ? "Live " : "Synthetic ") +
          dataset.provider +
          " " +
          dataset.identifier,
        website_url: "https://" + randomUUID() + ".example.test",
      }),
      configuration = {
        provider: dataset.provider,
        board_identifier: dataset.identifier,
        api_region: dataset.region,
      };
    let synthetic = [];
    if (!live)
      synthetic = Array.from({ length: dataset.count }, (_, index) =>
        (dataset.provider === "lever" ? leverPosting : ashbyPosting)(
          index + 1,
          dataset.identifier,
        ),
      );
    let requests = 0;
    const fetcher = live
      ? fetch
      : async (endpoint) => {
          requests++;
          const url = new URL(endpoint),
            skip = Number(url.searchParams.get("skip") ?? 0),
            limit = Number(url.searchParams.get("limit") ?? synthetic.length);
          return Response.json(
            dataset.provider === "lever"
              ? synthetic.slice(skip, skip + limit)
              : { apiVersion: "1", jobs: synthetic },
          );
        };
    const connection = await testConnection(configuration, fetcher, {
      maxBytes: live ? 5 * 1024 * 1024 : 16 * 1024 * 1024,
    });
    if (connection.status !== "connected") {
      report.results.push({
        ...dataset,
        connection,
        passed: false,
        reason: "Live connection verification failed",
      });
      console.log(JSON.stringify(report.results.at(-1)));
      continue;
    }
    const board = await boards.write(
      actor,
      {
        ...configuration,
        company_id: company.id,
        board_name: dataset.identifier,
        board_url: officialBoardUrl(configuration),
        is_enabled: true,
      },
      undefined,
      undefined,
      connection,
    );
    const result = await extractJobs(
      board,
      fetcher,
      live ? {} : { maxBytes: 16 * 1024 * 1024 },
    );
    if (
      result.status === "failed" ||
      (live && (result.jobs.length > 1000 || result.jobs.length === 0))
    ) {
      report.results.push({
        ...dataset,
        connection,
        extraction: {
          status: result.status,
          error: result.error,
          received: result.received,
          extracted: result.extracted,
          warnings: result.warnings,
        },
        passed: false,
        reason:
          "Live extraction is empty/failed or exceeds the interactive verification cap",
      });
      console.log(JSON.stringify(report.results.at(-1)));
      continue;
    }
    const normalizationStart = performance.now(),
      normalized = result.jobs.map((job) => normalizer.normalizeJob(job)),
      normalizationMs = performance.now() - normalizationStart;
    assert.equal(normalized.length, result.extracted);
    if (!live) assert.equal(result.extracted, dataset.count);
    async function ingest() {
      const { context, rejected } = await runs.start(board, actor);
      assert.equal(rejected, false);
      await runs.metadata(context, {
        source_records_received: result.received,
        extracted_records: result.extracted,
        normalization_version: normalizer.version,
        snapshot_complete: result.snapshot_complete,
        duplicate_source_records: result.duplicate_source_records ?? 0,
        excluded_records: result.excluded_records ?? 0,
        warnings: result.warnings,
      });
      await jobs.ingestJobs(context, result.jobs, normalizer);
      return runs.finish(
        context,
        result.status,
        result.error ?? undefined,
        result.skipped,
      );
    }
    const ingestionStart = performance.now(),
      first = await ingest(),
      ingestionMs = performance.now() - ingestionStart,
      repeatStart = performance.now(),
      repeat = await ingest(),
      repeatMs = performance.now() - repeatStart;
    assert.equal(first.new_jobs, result.extracted);
    assert.equal(first.failed_jobs, 0);
    assert.equal(repeat.new_jobs, 0);
    assert.equal(repeat.unchanged_jobs, result.extracted);
    assert.equal(repeat.failed_jobs, 0);
    const count = (
      await owner.query(
        "select count(*)::int n from public.jobs where board_id=$1",
        [board.id],
      )
    ).rows[0].n;
    assert.equal(count, result.extracted);
    const sampleIndex = Math.max(
        0,
        normalized.findIndex((job) => job.salary_ranges.length),
      ),
      sample = result.jobs[sampleIndex],
      { raw_source_data, ...publicSample } = sample;
    void raw_source_data;
    const measured = {
      ...dataset,
      passed: true,
      connection,
      extraction: {
        status: result.status,
        snapshot_complete: result.snapshot_complete,
        received: result.received,
        eligible: result.eligible_records,
        excluded: result.excluded_records,
        extracted: result.extracted,
        skipped: result.skipped,
        warnings: result.warnings,
        error: result.error,
        outbound_requests: result.request_count,
        response_bytes: result.response_bytes,
        retrieval_ms: result.retrieval_ms,
        validation_ms: result.validation_ms,
        mapping_ms: result.mapping_ms,
        total_ms: result.duration_ms,
      },
      normalization_ms: normalizationMs,
      ingestion_ms: ingestionMs,
      repeat_ms: repeatMs,
      total_ms: performance.now() - start,
      rss_delta_bytes: process.memoryUsage().rss - memory,
      stored_jobs: count,
      ingestion: {
        new_jobs: first.new_jobs,
        updated_jobs: first.updated_jobs,
        unchanged_jobs: first.unchanged_jobs,
        status: first.status,
        snapshot_complete: first.snapshot_complete,
      },
      repeat: {
        new_jobs: repeat.new_jobs,
        updated_jobs: repeat.updated_jobs,
        unchanged_jobs: repeat.unchanged_jobs,
        status: repeat.status,
      },
      observed_multi_location_jobs: normalized.filter(
        (job) => job.locations.length > 1,
      ).length,
      observed_base_salary_jobs: normalized.filter(
        (job) => job.salary_ranges.length,
      ).length,
      sample_extracted: {
        ...publicSample,
        description_html: sample.description_html?.slice(0, 500),
        description_text: sample.description_text?.slice(0, 500),
      },
      sample_normalized: {
        ...normalized[sampleIndex],
        description_html_sanitized: normalized[
          sampleIndex
        ].description_html_sanitized?.slice(0, 500),
        description_text: normalized[sampleIndex].description_text?.slice(
          0,
          500,
        ),
      },
    };
    report.results.push(measured);
    console.log(
      JSON.stringify({
        provider: dataset.provider,
        board: dataset.identifier,
        region: dataset.region,
        passed: true,
        jobs: count,
        source_status: result.status,
        snapshot_complete: result.snapshot_complete,
        requests: result.request_count,
        ingestion_ms: ingestionMs,
        repeat_ms: repeatMs,
      }),
    );
  }
  report.passed = report.results.every((result) => result.passed);
  await mkdir(".local-checks/step10", { recursive: true });
  await writeFile(
    ".local-checks/step10/" + (live ? "live" : "benchmarks") + ".json",
    JSON.stringify(report, null, 2),
  );
  if (!report.passed) process.exitCode = 1;
} finally {
  await runtime?.end();
  await owner?.end();
  await database.stop();
}
