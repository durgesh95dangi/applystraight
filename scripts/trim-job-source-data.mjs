// Trim what is already saved of fields we stopped collecting (29 Dec 2026): the
// provider's whole record (only the last day to apply is kept), the team and the
// second job id. Writes nothing unless --apply.
//
//   node scripts/trim-job-source-data.mjs --local
//     Dry run: how many saved jobs would be trimmed and how much text that is.
//   node scripts/trim-job-source-data.mjs --local --apply
//     Trims them, 500 at a time. This can't be undone without a backup.
//
// Job pages, publishing and job ids are not touched. Trimmed rows leave free
// space inside the table; the disk gets it back only after
//   vacuum (full, analyze) directapply_auth.job_source_payloads;
// which locks that table and first needs room for a second, smaller copy of it.
//
// Run it only after the release that stops saving these fields is live, or the
// next scans write them back.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Pool } from "pg";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";
import { digest, storedSourceData } from "../server/jobs/content.ts";

const args = process.argv.slice(2);
const apply = args.includes("--apply");

async function connection() {
  if (!args.includes("--local"))
    return {
      connectionString: postgresUrlConfiguration(
        process.env,
        "DATABASE_URL",
        "a private .env file, or pass --local",
      ),
    };
  const root = join(
    process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
    "DirectApply",
    createHash("sha256").update(process.cwd()).digest("hex").slice(0, 12),
  );
  const keys = JSON.parse(
    await readFile(join(root, "local-keys.json"), "utf8"),
  );
  return {
    host: "127.0.0.1",
    port: 55433,
    database: "postgres",
    user: "postgres",
    password: keys.password,
  };
}

const pool = new Pool({ ...(await connection()), max: 1 });
const size = (value) => Math.max(0, value ? JSON.stringify(value).length : 0);

try {
  const totals = { saved_jobs: 0, trimmed: 0, deadlines_kept: 0, text_mb: 0 };
  let after = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("set local statement_timeout='60s'");
      const rows = (
        await client.query(
          `select job_id,source_provider,raw_source_data,source_metadata,
                  accepted_input ?| array['teams_raw','source_internal_job_id'] removed_fields
             from directapply_auth.job_source_payloads
            where job_id>$1 order by job_id limit 500 ${apply ? "for update" : ""}`,
          [after],
        )
      ).rows;
      if (!rows.length) {
        await client.query("commit");
        break;
      }
      after = rows.at(-1).job_id;
      totals.saved_jobs += rows.length;
      const changes = [];
      for (const row of rows) {
        const kept = storedSourceData(row);
        if (kept) totals.deadlines_kept++;
        const saved = size(row.raw_source_data) - size(kept);
        if (saved <= 0 && !row.removed_fields) continue;
        totals.trimmed++;
        totals.text_mb += saved / 1024 / 1024;
        changes.push({
          job_id: row.job_id,
          raw_source_data: kept,
          payload_hash: digest([kept, row.source_metadata ?? null]),
        });
      }
      if (apply && changes.length) {
        await client.query(
          `update directapply_auth.job_source_payloads p
              set raw_source_data=c.raw_source_data, payload_hash=c.payload_hash,
                  accepted_input=p.accepted_input-'teams_raw'-'source_internal_job_id'
             from jsonb_to_recordset($1::jsonb) c(job_id uuid,raw_source_data jsonb,payload_hash text)
            where p.job_id=c.job_id`,
          [JSON.stringify(changes)],
        );
        await client.query(
          "delete from public.job_departments where kind='team' and job_id=any($1::uuid[])",
          [rows.map((row) => row.job_id)],
        );
      }
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  totals.text_mb = Math.round(totals.text_mb * 10) / 10;
  console.log(apply ? "Trimmed:" : "Dry run, nothing written:");
  console.log(JSON.stringify(totals));
} finally {
  await pool.end();
}
