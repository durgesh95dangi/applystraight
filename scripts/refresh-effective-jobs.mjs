// Recompute job_effective_values for every stored job (in batches), then queue
// companies with newly publishable drafts for an early sync, which publishes them.
// Use after a change to how effective values are derived (12 Dec 2026: role from
// Job Intelligence). Run: node --experimental-strip-types scripts/refresh-effective-jobs.mjs --local
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Pool } from "pg";
import { refreshEffectiveJobs } from "../server/jobs/effective.ts";
import { publicationRequirementSql } from "../server/jobs/publication-rules.ts";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";

let config;
if (process.argv.includes("--local")) {
  const root = join(
    process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
    "DirectApply",
    createHash("sha256").update(process.cwd()).digest("hex").slice(0, 12),
  );
  const keys = JSON.parse(
    await readFile(join(root, "local-keys.json"), "utf8"),
  );
  config = {
    host: "127.0.0.1",
    port: 55433,
    database: "postgres",
    user: "postgres",
    password: keys.password,
  };
} else
  config = {
    connectionString: postgresUrlConfiguration(
      process.env,
      "DATABASE_URL",
      "a private .env file or secret file, or pass --local",
    ),
  };
const pool = new Pool({ ...config, max: 2 });
const batch = 200;
try {
  const ids = (
    await pool.query("select id from public.jobs order by id")
  ).rows.map((r) => r.id);
  let done = 0;
  for (let i = 0; i < ids.length; i += batch) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("set local statement_timeout='60s'");
      await refreshEffectiveJobs(client, ids.slice(i, i + batch));
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
    done = Math.min(ids.length, i + batch);
    process.stdout.write(`\rrefreshed ${done}/${ids.length}`);
  }
  process.stdout.write("\n");
  // Publishing is the sync worker's job (it holds the board lease the database
  // requires). Move companies with newly publishable drafts to the front of the
  // schedule; their next run applies the auto-publish rule.
  const settings = (
    await pool.query("select configuration from public.sync_settings where id")
  ).rows[0].configuration;
  if (settings.publication_policy !== "auto") {
    console.log("Publication policy is not auto; nothing queued.");
  } else {
    const queued = await pool.query(
      `update public.company_sync_schedules cs set next_run_at=clock_timestamp()
        where cs.enabled and cs.next_run_at>clock_timestamp() and cs.company_id in (
          select distinct j.company_id from public.jobs j join public.job_effective_values e on e.job_id=j.id
           where j.published_at is null and j.last_admin_modified_at is null and j.visibility_status='draft' and j.source_status='active' and j.effective_publication_valid and not j.admin_blocked and not j.duplicate_suppressed
             and ${publicationRequirementSql(settings.publication_requirements)})`,
    );
    console.log(
      `queued ${queued.rowCount} companies with publishable drafts for their next sync`,
    );
  }
} finally {
  await pool.end();
}
