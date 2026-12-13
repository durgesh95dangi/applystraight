import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { createCompanyRepository } from "../server/companies/repository.ts";
import { createBoardRepository } from "../server/ats/repository.ts";
import { createJobRepository } from "../server/jobs/repository.ts";
import { createRunRepository } from "../server/jobs/runs.ts";
import { createJobQueries } from "../server/jobs/queries.ts";
import { createNormalizationRepository } from "../server/normalization/repository.ts";
import { Normalizer } from "../server/normalization/engine.ts";
import { extractJobs } from "../server/ats/extraction/engine.ts";
const live = process.argv.includes("--live"),
  root = await mkdtemp(join(tmpdir(), "directapply-ingestion-")),
  password = randomBytes(32).toString("hex");
const database = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port: live ? 55438 : 55437,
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
const output = {
  timestamp: new Date().toISOString(),
  runtime: process.version,
  mode: live
    ? "limited live public GETs, isolated storage"
    : "offline isolated PostgreSQL benchmark",
  methodology:
    "Single cold run per size. Wall clock and process RSS deltas, not peak memory, hosted network latency or Worker CPU. Query counts include client queries and transaction/lease statements, not trigger-internal SQL.",
  results: [],
};
try {
  await database.initialise();
  await database.start();
  const config = {
    host: "127.0.0.1",
    port: live ? 55438 : 55437,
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
  let queryCount = 0;
  runtime.on("connect", (client) => {
    if (!client.__counted) {
      const originalQuery = client.query.bind(client);
      client.query = (...queryArgs) => {
        queryCount++;
        return originalQuery(...queryArgs);
      };
      client.__counted = true;
    }
  });
  const actor = randomUUID();
  await owner.query(
    "insert into directapply_auth.\"user\"(id,name,email,\"emailVerified\",role) values($1,'Isolated ingestion verification',$2,true,'admin')",
    [actor, actor + "@example.test"],
  );
  const companies = createCompanyRepository(runtime),
    boards = createBoardRepository(runtime),
    runs = createRunRepository(runtime),
    jobs = createJobRepository(runtime),
    normalizer = new Normalizer(
      (await createNormalizationRepository(runtime).configuration()).snapshot,
    );
  async function boardFor(label, companyId) {
    const company = companyId
      ? { id: companyId }
      : await companies.write(actor, {
          name: label,
          website_url: "https://" + randomUUID() + ".example.test",
        });
    return boards.write(
      actor,
      {
        company_id: company.id,
        board_name: label,
        provider: "greenhouse",
        board_identifier: label,
        board_url: "https://job-boards.greenhouse.io/" + label,
        api_region: "global",
        is_enabled: true,
      },
      undefined,
      undefined,
      {
        provider: "greenhouse",
        board_identifier: label,
        status: "connected",
        http_status: 200,
        job_count: 0,
        response_time_ms: 0,
        tested_at: new Date().toISOString(),
        error_code: null,
        error_message: null,
      },
    );
  }
  async function ingest(board, inputs, summary) {
    const { context, rejected } = await runs.start(board, actor);
    assert.equal(rejected, false);
    await runs.metadata(context, {
      source_records_received: summary?.received ?? inputs.length,
      extracted_records: inputs.length,
      normalization_version: normalizer.version,
      snapshot_complete: summary?.snapshot_complete ?? true,
      duplicate_source_records: summary?.duplicate_source_records ?? 0,
      warnings: summary?.warnings ?? [],
    });
    await jobs.ingestJobs(context, inputs, normalizer);
    return runs.finish(
      context,
      summary?.status ?? "success",
      undefined,
      summary?.skipped ?? 0,
    );
  }
  if (live) {
    // One public Greenhouse list request, then repeat from the captured in-memory source.
    const board = await boardFor("greenhouse"),
      extracted = await extractJobs(board);
    assert.notEqual(extracted.status, "failed");
    assert.ok(extracted.jobs.length > 0 && extracted.jobs.length <= 1000);
    const first = await ingest(board, extracted.jobs, extracted),
      second = await ingest(board, extracted.jobs, extracted);
    assert.equal(first.new_jobs, extracted.jobs.length);
    assert.equal(second.new_jobs, 0);
    assert.equal(second.unchanged_jobs, extracted.jobs.length);
    const example = (
      await createJobQueries(runtime).list(
        new URLSearchParams({ company_id: board.company_id, page_size: "10" }),
      )
    ).items[0];
    output.results.push({
      board_identifier: "greenhouse",
      http_status: extracted.http_status,
      received: extracted.received,
      extracted: extracted.extracted,
      snapshot_complete: extracted.snapshot_complete,
      extraction_ms: extracted.duration_ms,
      first_run: first,
      repeat_run: second,
      safe_sample: example,
      raw_payloads_exposed: false,
    });
  } else {
    let representativeBoard;
    for (const count of [100, 1000, 5000, 10000]) {
      await owner.query('delete from directapply_auth."rateLimit"');
      const board = await boardFor("benchmark-" + count);
      representativeBoard = board;
      const inputs = Array.from({ length: count }, (_, index) => ({
        company_id: board.company_id,
        board_id: board.id,
        source_provider: "greenhouse",
        external_job_id: String(index + 1),
        title: "Software Engineer " + index,
        location_raw: "London, UK; Berlin, Germany",
        employment_type_raw: "Full-time",
        source_departments: [{ name: "Engineering" }],
        salary_ranges_raw: [
          { min: 100000, max: 150000, currency: "USD", period: "annual" },
        ],
        description_html:
          "<h2>Responsibilities</h2><p>Build reliable products.</p>",
        apply_url:
          "https://job-boards.greenhouse.io/benchmark/jobs/" + (index + 1),
        source_published_at: new Date(Date.now() - 3600000).toISOString(),
        extracted_at: new Date().toISOString(),
        raw_source_data: { id: index + 1, title: "Software Engineer " + index },
      }));
      global.gc?.();
      const before = process.memoryUsage().rss,
        normalizeStarted = performance.now();
      normalizer.normalizeJobs(inputs);
      const normalizeMs = performance.now() - normalizeStarted;
      const measures = {};
      for (const phase of ["insert", "unchanged", "source_update"]) {
        for (const input of inputs) {
          input.extracted_at = new Date().toISOString();
          if (phase === "source_update")
            input.description_html = "<p>Updated responsibilities.</p>";
        }
        const queriesBefore = queryCount,
          timer = performance.now(),
          run = await ingest(board, inputs);
        measures[phase] = {
          ms: performance.now() - timer,
          client_queries: queryCount - queriesBefore,
          new_jobs: run.new_jobs,
          updated_jobs: run.updated_jobs,
          unchanged_jobs: run.unchanged_jobs,
          status: run.status,
        };
        assert.equal(run.failed_jobs, 0);
        assert.equal(run.skipped_jobs, 0);
        assert.equal(run.status, "completed");
        assert.equal(
          phase === "insert"
            ? run.new_jobs
            : phase === "unchanged"
              ? run.unchanged_jobs
              : run.updated_jobs,
          count,
        );
      }
      // Two hundred known overlaps on another board exercise bounded candidate insertion.
      const other = await boardFor("duplicates-" + count, board.company_id),
        candidateStart = performance.now(),
        candidateRun = await ingest(
          other,
          inputs.slice(0, Math.min(200, count)).map((input) => ({
            ...input,
            board_id: other.id,
            extracted_at: new Date().toISOString(),
          })),
        );
      assert.ok(candidateRun.potential_duplicate_candidates > 0);
      output.results.push({
        jobs: count,
        normalize_ms: normalizeMs,
        ...measures,
        duplicate_ms: performance.now() - candidateStart,
        duplicate_flags: candidateRun.potential_duplicate_candidates,
        rss_delta_bytes: process.memoryUsage().rss - before,
      });
      console.log(JSON.stringify(output.results.at(-1)));
    }
    // Expand to 100k representative rows in SQL, preserving bounded application memory.
    const board = representativeBoard,
      template = (
        await owner.query(
          "select id from public.jobs where board_id=$1 limit 1",
          [board.id],
        )
      ).rows[0].id;
    const { context } = await runs.start(board, actor);
    const client = await runtime.connect();
    try {
      await client.query("begin");
      await client.query("select set_config('directapply.actor_id',$1,true)", [
        actor,
      ]);
      const columns = (
        await owner.query(
          "select column_name from information_schema.columns where table_schema='public' and table_name='jobs' and is_generated='NEVER' order by ordinal_position",
        )
      ).rows.map((row) => row.column_name);
      const existing = (
        await owner.query("select count(*)::int n from public.jobs")
      ).rows[0].n;
      const select = columns.map((column) =>
        column === "id"
          ? "gen_random_uuid()"
          : column === "external_job_id"
            ? "'representative-'||n"
            : column === "title_original" || column === "title_normalized"
              ? "'Representative job '||n"
              : column === "last_ingestion_run_id"
                ? "$2::uuid"
                : 'j."' + column + '"',
      );
      await client.query(
        `insert into public.jobs(${columns.map((c) => '"' + c + '"').join(",")}) select ${select.join(",")} from public.jobs j cross join generate_series(1,$3::integer) n where j.id=$1`,
        [template, context.id, 100000 - existing],
      );
      // Step 9 list queries read effective projections. Keep the SQL-expanded
      // representative dataset visible without loading 100k records into JS.
      const projectionColumns = (
        await owner.query(
          "select column_name from information_schema.columns where table_schema='public' and table_name='job_effective_values' and is_generated='NEVER' order by ordinal_position",
        )
      ).rows.map((row) => row.column_name);
      const projectionValues = projectionColumns.map((column) =>
        column === "job_id"
          ? "j.id"
          : column === "title_normalized"
            ? "j.title_normalized"
            : column === "data"
              ? "jsonb_set(e.data,'{title_normalized}',to_jsonb(j.title_normalized))"
              : 'e."' + column + '"',
      );
      await client.query(
        `insert into public.job_effective_values(${projectionColumns.map((column) => '"' + column + '"').join(",")}) select ${projectionValues.join(",")} from public.jobs j cross join public.job_effective_values e where e.job_id=$1 and not exists(select 1 from public.job_effective_values present where present.job_id=j.id)`,
        [template],
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
    await runs.finish(context, "success");
    await owner.query("analyze public.jobs;analyze public.job_locations");
    const plans = {};
    for (const [key, sql, values] of [
      [
        "global_discovery",
        "select id,title_normalized from public.jobs order by first_seen_at desc,id desc limit 25",
        [],
      ],
      [
        "company_last_seen",
        "select id from public.jobs where company_id=$1 order by last_seen_at desc,id desc limit 25",
        [board.company_id],
      ],
      [
        "title_search",
        "select id from public.jobs where to_tsvector('simple',title_normalized) @@ plainto_tsquery('simple',$1) limit 25",
        ["Engineer"],
      ],
      [
        "exact_identity",
        "select id from public.jobs where board_id=$1 and external_job_id=$2",
        [board.id, "123"],
      ],
    ])
      plans[key] = (
        await owner.query(
          "explain (analyze,buffers,format json) " + sql,
          values,
        )
      ).rows[0]["QUERY PLAN"][0];
    const listStart = performance.now(),
      page = await createJobQueries(runtime).list(
        new URLSearchParams({ page_size: "25" }),
      );
    assert.equal(page.total, 100000);
    output.representative = {
      jobs: page.total,
      list_ms: performance.now() - listStart,
      returned_rows: page.items.length,
      plans,
    };
  }
  await mkdir(".local-checks/step8", { recursive: true });
  await writeFile(
    ".local-checks/step8/" + (live ? "live" : "benchmarks") + ".json",
    JSON.stringify(output, null, 2),
  );
  console.log(
    live
      ? "Limited live ingestion and repeat-import checks passed."
      : "Ingestion benchmark and 100k query-plan checks passed.",
  );
} finally {
  await runtime?.end();
  await owner?.end();
  await database.stop();
}
