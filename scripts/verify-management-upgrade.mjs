import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { seedNormalization } from "../server/normalization/seed-db.ts";
import { Normalizer } from "../server/normalization/engine.ts";
import { createNormalizationRepository } from "../server/normalization/repository.ts";
import { createCompanyRepository } from "../server/companies/repository.ts";
import { createBoardRepository } from "../server/ats/repository.ts";
import { createRunRepository } from "../server/jobs/runs.ts";
import {
  sourceColumns,
  saveSourceRelationships,
} from "../server/jobs/repository.ts";
import { hashes } from "../server/jobs/content.ts";
import { createManagementQueries } from "../server/jobs/management-queries.ts";
const root = await mkdtemp(join(tmpdir(), "directapply-management-upgrade-")),
  password = randomBytes(32).toString("hex"),
  port = 55441;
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
let pool;
try {
  await database.initialise();
  await database.start();
  pool = new Pool({
    host: "127.0.0.1",
    port,
    user: "postgres",
    database: "postgres",
    password,
  });
  const client = await pool.connect();
  try {
    await client.query("begin");
    for (const file of [
      "20261129140113_better_auth.sql",
      "20261129150000_admin_security.sql",
      "20261129160000_companies.sql",
      "20261129170000_company_boards.sql",
      "20261130010000_extraction_activity.sql",
      "20261130020000_normalization.sql",
      "20261130030000_job_ingestion.sql",
    ]) {
      await client.query(
        await readFile(
          new URL("../database/migrations/" + file, import.meta.url),
          "utf8",
        ),
      );
      if (file === "20261130020000_normalization.sql")
        await seedNormalization(client);
    }
    await client.query("commit");
  } finally {
    client.release();
  }
  const actor = randomUUID();
  await pool.query(
    "insert into directapply_auth.\"user\"(id,name,email,\"emailVerified\",role) values($1,'Upgrade QA',$2,true,'admin')",
    [actor, actor + "@example.test"],
  );
  const company = await createCompanyRepository(pool).write(actor, {
      name: "Existing company",
      website_url: "https://upgrade.example.test",
    }),
    board = await createBoardRepository(pool).write(actor, {
      company_id: company.id,
      board_name: "Existing board",
      provider: "greenhouse",
      board_identifier: "upgrade",
      board_url: "https://job-boards.greenhouse.io/upgrade",
      api_region: "global",
      is_enabled: true,
    }),
    run = await createRunRepository(pool).start(board, actor),
    engine = new Normalizer(
      (await createNormalizationRepository(pool).configuration()).snapshot,
    ),
    ids = [];
  const writer = await pool.connect();
  try {
    await writer.query("begin");
    await writer.query("select set_config('directapply.actor_id',$1,true)", [
      actor,
    ]);
    for (let index = 0; index < 2; index++) {
      const id = randomUUID(),
        input = {
          company_id: company.id,
          board_id: board.id,
          source_provider: "greenhouse",
          external_job_id: String(index),
          title: "Software Engineer",
          description_html: "<p>Existing safe description.</p>",
          location_raw: "London, UK",
          apply_url: index === 0 ? "https://upgrade.example.test/jobs/1" : null,
          extracted_at: "2026-11-01T00:00:00Z",
          source_published_at: "2026-10-01T00:00:00Z",
        },
        job = engine.normalizeJob(input),
        hash = hashes(input, job),
        row = { ...job, ...hash, id, last_ingestion_run_id: run.context.id };
      await writer.query(
        `insert into public.jobs(id,${sourceColumns},first_seen_at,last_seen_at,last_source_observed_at) select id,${sourceColumns},'2026-11-01','2026-11-02','2026-11-02' from jsonb_populate_record(null::public.jobs,$1::jsonb)`,
        [JSON.stringify(row)],
      );
      await saveSourceRelationships(writer, [{ id, source: input, job, hash }]);
      ids.push(id);
    }
    await writer.query("commit");
  } finally {
    writer.release();
  }
  // Simulate a valid pre-existing published record without using a future admin API.
  await pool.query("alter table public.jobs disable trigger guard_job_write");
  await pool.query(
    "update public.jobs set visibility_status='published',published_at='2026-11-03' where id=$1",
    [ids[0]],
  );
  await pool.query("alter table public.jobs enable trigger guard_job_write");
  const before = (
    await pool.query(
      "select id,company_id,board_id,external_job_id,first_seen_at,last_seen_at,last_source_observed_at,source_published_at,visibility_status,published_at,updated_at from public.jobs order by id",
    )
  ).rows;
  await migrate(pool);
  await migrate(pool);
  const after = (
    await pool.query(
      "select id,company_id,board_id,external_job_id,first_seen_at,last_seen_at,last_source_observed_at,source_published_at,visibility_status,published_at,updated_at from public.jobs order by id",
    )
  ).rows;
  assert.deepEqual(after, before);
  const queries = createManagementQueries(pool),
    published = await queries.detail(ids[0]),
    blocked = await queries.detail(ids[1]);
  assert.equal(published.job.is_customer_eligible, true);
  assert.equal(blocked.job.is_customer_eligible, false);
  assert.ok(blocked.issues.some((issue) => issue.severity === "blocking"));
  assert.equal(published.effective.locations.length, 1);
  assert.equal(
    (
      await pool.query(
        "select count(*)::int n from directapply_auth.job_source_payloads",
      )
    ).rows[0].n,
    2,
  );
  await mkdir(".local-checks/step9", { recursive: true });
  await writeFile(
    ".local-checks/step9/upgrade.json",
    JSON.stringify(
      {
        passed: true,
        checks: [
          "Step 8 populated upgrade",
          "migration replay",
          "identity/discovery/observation/source/platform clocks preserved",
          "published validity backfill",
          "blocking issue backfill",
          "effective location backfill",
          "private payload retention",
        ],
        jobs: 2,
      },
      null,
      2,
    ),
  );
  console.log("Populated Step 8 → Step 9 migration and replay passed.");
} finally {
  await pool?.end();
  await database.stop();
}
