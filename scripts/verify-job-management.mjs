import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { createCompanyRepository } from "../server/companies/repository.ts";
import { createJobManagement } from "../server/jobs/management.ts";
import { createManagementQueries } from "../server/jobs/management-queries.ts";
const root = await mkdtemp(join(tmpdir(), "directapply-management-")),
  password = randomBytes(32).toString("hex"),
  port = 55440;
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
  methodology:
    "Isolated PostgreSQL 17 on this Windows machine. SQL-cloned valid manual source jobs and effective projections with two locations. One measured run per dataset after ANALYZE; sequential bulk hide of 50 records through the real management service. Wall time and RSS deltas are not peak memory, Worker CPU, hosted latency or a production SLA. Client SQL counts exclude SQL inside triggers.",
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
  let sqlCount = 0;
  runtime.on("connect", (client) => {
    const query = client.query.bind(client);
    client.query = (...args) => {
      sqlCount++;
      return query(...args);
    };
  });
  const actor = randomUUID();
  await owner.query(
    "insert into directapply_auth.\"user\"(id,name,email,\"emailVerified\",role) values($1,'Benchmark',$2,true,'admin')",
    [actor, actor + "@example.test"],
  );
  const company = await createCompanyRepository(runtime).write(actor, {
      name: "Job management benchmark",
      website_url: "https://management-benchmark.example.test",
    }),
    manager = createJobManagement(runtime),
    queries = createManagementQueries(runtime);
  const created = await manager.manual(actor, {
    company_id: company.id,
    input: {
      title: "Software Engineer",
      description_html: "<p>Build reliable distributed products.</p>",
      location_raw: "London, UK; Berlin, Germany",
      workplace_type_raw: "Remote",
      apply_url: "https://careers.example.test/apply",
    },
    selections: {},
    visibility_status: "draft",
  });
  assert.ok(created.id);
  const template = created.id;
  const columns = async (table) =>
    (
      await owner.query(
        "select column_name from information_schema.columns where table_schema='public' and table_name=$1 and is_generated='NEVER' order by ordinal_position",
        [table],
      )
    ).rows.map((row) => row.column_name);
  for (const count of [1000, 10000, 100000]) {
    const client = await owner.connect();
    try {
      await client.query("begin");
      await client.query("select set_config('directapply.actor_id',$1,true)", [
        actor,
      ]);
      await client.query(
        "create temporary table seed_ids(id uuid,n int) on commit drop",
      );
      const current = (
        await client.query("select count(*)::int n from public.jobs")
      ).rows[0].n;
      await client.query(
        "insert into seed_ids select gen_random_uuid(),n from generate_series($1::int,$2::int) n",
        [current + 1, count],
      );
      for (const table of ["jobs", "job_effective_values"]) {
        const cols = await columns(table),
          key = table === "jobs" ? "id" : "job_id";
        const expressions = cols.map((col) =>
          col === key
            ? "s.id"
            : col === "title_original" || col === "title_normalized"
              ? "'Software Engineer '||s.n"
              : table === "job_effective_values" && col === "data"
                ? "jsonb_set(t.data,'{title_normalized}',to_jsonb('Software Engineer '||s.n))"
                : 't."' + col + '"',
        );
        await client.query(
          `insert into public.${table}(${cols.map((col) => '"' + col + '"').join(",")}) select ${expressions.join(",")} from public.${table} t cross join seed_ids s where t.${key}=$1`,
          [template],
        );
      }
      await client.query(
        "insert into public.job_effective_locations select s.id,l.ordinal,l.original_location,l.city,l.state_or_region,l.country,l.country_code,l.location_type,l.normalization_status from public.job_effective_locations l cross join seed_ids s where l.job_id=$1",
        [template],
      );
      const locationCols = (await columns("job_locations")).filter(
        (col) => col !== "id",
      );
      await client.query(
        `insert into public.job_locations(${locationCols.map((col) => '"' + col + '"').join(",")}) select ${locationCols.map((col) => (col === "job_id" ? "s.id" : 'l."' + col + '"')).join(",")} from public.job_locations l cross join seed_ids s where l.job_id=$1`,
        [template],
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
    for (const table of [
      "jobs",
      "job_effective_values",
      "job_effective_locations",
    ])
      await owner.query("analyze public." + table);
    const before = process.memoryUsage().rss,
      measured = { jobs: count };
    for (const [name, params] of [
      ["listing", { page_size: "25" }],
      [
        "combined_filter",
        {
          company_id: company.id,
          country: "GB",
          workplace_type: "remote",
          q: "Engineer",
          page_size: "25",
          sort: "title",
        },
      ],
    ]) {
      const start = performance.now(),
        initial = sqlCount,
        result = await queries.list(new URLSearchParams(params));
      assert.equal(result.total, count);
      assert.equal(result.items.length, 25);
      measured[name] = {
        wall_ms: performance.now() - start,
        sql_queries: sqlCount - initial,
        returned_rows: result.items.length,
        response_bytes: Buffer.byteLength(JSON.stringify(result)),
      };
    }
    const selected = (
        await runtime.query(
          "select id,admin_version from public.jobs order by id limit 50",
        )
      ).rows,
      start = performance.now(),
      initial = sqlCount;
    for (const row of selected)
      await manager.action(actor, row.id, {
        expected_version: row.admin_version,
        action: "hide",
        reason: "Measured bounded bulk operation",
      });
    measured.bulk_hide_50 = {
      wall_ms: performance.now() - start,
      sql_queries: sqlCount - initial,
      succeeded: selected.length,
    };
    measured.rss_delta_bytes = process.memoryUsage().rss - before;
    report.results.push(measured);
    console.log(JSON.stringify(measured));
  }
  const plans = {};
  for (const [name, sql, values] of [
    [
      "discovery",
      "select id from public.jobs order by first_seen_at desc,id desc limit 25",
      [],
    ],
    [
      "effective_search",
      "select job_id from public.job_effective_values where search_document @@ plainto_tsquery('simple',$1) limit 25",
      ["Engineer"],
    ],
    [
      "effective_geography",
      "select job_id from public.job_effective_locations where country_code=$1 limit 25",
      ["GB"],
    ],
  ])
    plans[name] = (
      await owner.query("explain (analyze,buffers,format json) " + sql, values)
    ).rows[0]["QUERY PLAN"][0];
  report.plans = plans;
  await mkdir(".local-checks/step9", { recursive: true });
  await writeFile(
    ".local-checks/step9/benchmarks.json",
    JSON.stringify(report, null, 2),
  );
  console.log("Job management 1k/10k/100k checks passed.");
} finally {
  await runtime?.end();
  await owner?.end();
  await database.stop();
}
