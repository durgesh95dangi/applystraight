// Re-read the locations of stored open jobs with the current location rules
// (29 Dec 2026: remote, or a known country, is enough; the city list only helps
// find the country). Writes nothing unless --apply.
//
//   node scripts/renormalize-locations.mjs --local
//     Dry run: how many open jobs get a known country or remote, by provider,
//     and the review counts before.
//   node scripts/renormalize-locations.mjs --local --apply --actor admin@example.com
//     Rewrites each changed job's locations and normalization status, then
//     refreshes the customer view. Runs as that administrator account.
//
// Only jobs never edited by an admin. Never publishes, deletes or changes
// visibility: the next sync run of each company publishes drafts that now
// meet the publish rules (auto-publish), as for any other draft.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Pool } from "pg";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";
import { Normalizer } from "../server/normalization/engine.ts";
import { hashes } from "../server/jobs/content.ts";
import { saveSourceRelationships } from "../server/jobs/repository.ts";
import { refreshEffectiveJobs } from "../server/jobs/effective.ts";
import { publicationRequirementSql } from "../server/jobs/publication-rules.ts";

const args = process.argv.slice(2);
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? (args[index + 1] ?? null) : null;
};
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

const pool = new Pool({ ...(await connection()), max: 2 });

async function summary(label, requirements) {
  const row = (
    await pool.query(
      `select count(*) filter (where j.visibility_status='published')::int published,
              count(*) filter (where j.visibility_status='draft')::int drafts,
              count(*) filter (where j.visibility_status='draft' and c.status<>'active')::int drafts_inactive_company,
              count(*) filter (where j.visibility_status='draft' and c.status='active' and e.needs_review)::int review_queue,
              count(*) filter (where j.visibility_status='draft' and c.status='active' and not j.effective_publication_valid)::int held_missing_basics,
              count(*) filter (where j.visibility_status='draft' and c.status='active' and j.effective_publication_valid and e.normalized_role_id is null)::int held_no_role,
              count(*) filter (where j.visibility_status='draft' and c.status='active' and j.effective_publication_valid and e.normalized_role_id is not null and not ${publicationRequirementSql({ location: true })})::int held_location,
              count(*) filter (where j.visibility_status='draft' and j.published_at is null and j.last_admin_modified_at is null and c.status='active' and j.effective_publication_valid and not j.admin_blocked and not j.duplicate_suppressed and ${publicationRequirementSql(requirements)})::int ready_to_publish
         from public.jobs j join public.companies c on c.id=j.company_id join public.job_effective_values e on e.job_id=j.id
        where j.source_status='active'`,
    )
  ).rows[0];
  console.log(`\n## ${label}`);
  console.table(row);
  return row;
}

try {
  let actorId = null;
  if (apply) {
    const email = option("--actor");
    if (!email) throw new Error("--apply needs --actor <admin email>");
    actorId = (
      await pool.query(
        `select id from directapply_auth."user" where lower(email)=lower($1) and role='admin' and "emailVerified"`,
        [email],
      )
    ).rows[0]?.id;
    if (!actorId) throw new Error(`No verified admin account ${email}`);
  }
  const settings = (
    await pool.query("select configuration from public.sync_settings where id")
  ).rows[0].configuration;
  const requirements = settings.publication_requirements ?? {};
  await summary("Before", requirements);

  const snapshot = (
    await pool.query(
      "select configuration_snapshot from public.normalization_rule_versions order by version desc limit 1",
    )
  ).rows[0].configuration_snapshot;
  const normalizer = new Normalizer(snapshot);
  const jobs = (
    await pool.query(
      `select j.id, j.source_provider, j.locations_hash, j.departments_hash, j.salary_hash,
              j.source_updated_at, j.source_published_at,
              p.accepted_input, p.raw_source_data, p.source_metadata,
              exists(select 1 from public.job_locations l where l.job_id=j.id and (l.location_type='remote' or coalesce(l.country_code,'')<>'')) known_before
         from public.jobs j
         left join directapply_auth.job_source_payloads p on p.job_id=j.id
        where j.source_status='active' and j.last_admin_modified_at is null and j.source_provider<>'manual'
        order by j.id`,
    )
  ).rows;
  const changes = [],
    byProvider = new Map();
  let unreadable = 0;
  for (const row of jobs) {
    if (!row.accepted_input) {
      unreadable++;
      continue;
    }
    const input = {
      ...row.accepted_input,
      raw_source_data: row.raw_source_data,
      source_metadata: row.source_metadata,
      source_updated_at: row.source_updated_at?.toISOString() ?? null,
      source_published_at: row.source_published_at?.toISOString() ?? null,
    };
    let job;
    try {
      job = normalizer.normalizeJob(input);
    } catch {
      unreadable++;
      continue;
    }
    const hash = hashes(input, job);
    const knownAfter = job.locations.some(
      (l) => l.location_type === "remote" || !!l.country_code,
    );
    const stats = byProvider.get(row.source_provider) ?? {
      provider: row.source_provider,
      open_jobs: 0,
      known_before: 0,
      known_after: 0,
      rewritten: 0,
    };
    stats.open_jobs++;
    if (row.known_before) stats.known_before++;
    if (knownAfter) stats.known_after++;
    if (hash.locations_hash !== row.locations_hash) {
      stats.rewritten++;
      changes.push({ row, input, job, hash });
    }
    byProvider.set(row.source_provider, stats);
  }
  console.log(
    `\n${jobs.length} open jobs never edited by an admin; ${unreadable} could not be re-read; ${changes.length} get new locations.`,
  );
  console.table(
    [...byProvider.values()].sort((a, b) => b.open_jobs - a.open_jobs),
  );

  if (apply) {
    for (let i = 0; i < changes.length; i += 100) {
      const batch = changes.slice(i, i + 100);
      const client = await pool.connect();
      try {
        await client.query("begin");
        await client.query("set local statement_timeout='60s'");
        await client.query(
          "select set_config('directapply.actor_id',$1,true),set_config('directapply.job_operation','admin',true)",
          [actorId],
        );
        for (const { row, job, hash } of batch)
          await client.query(
            `update public.jobs set locations_hash=$2, normalization_status=$3,
                normalization_warnings=$4::jsonb, matched_rule_ids=$5::text[],
                data_quality_score=$6, missing_fields=$7::text[], invalid_fields=$8::text[]
              where id=$1 and last_admin_modified_at is null`,
            [
              row.id,
              hash.locations_hash,
              job.normalization_status,
              JSON.stringify(job.normalization_warnings ?? []),
              job.matched_rule_ids ?? [],
              job.data_quality_score,
              job.missing_fields ?? [],
              job.invalid_fields ?? [],
            ],
          );
        // Only the locations change: departments and salary keep their hashes.
        await saveSourceRelationships(
          client,
          batch.map(({ row, input, job, hash }) => ({
            id: row.id,
            source: input,
            job,
            hash,
            old: {
              locations_hash: row.locations_hash,
              departments_hash: hash.departments_hash,
              salary_hash: hash.salary_hash,
            },
          })),
        );
        await refreshEffectiveJobs(
          client,
          batch.map(({ row }) => row.id),
        );
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
      process.stdout.write(
        `\rrewritten ${Math.min(changes.length, i + 100)}/${changes.length}`,
      );
    }
    process.stdout.write("\n");
    // Every other open job: refresh the customer view and review issues too,
    // since the location rule and the review count changed for all of them.
    const rest = (
      await pool.query(
        "select id from public.jobs where source_status='active' and not (id=any($1::uuid[])) order by id",
        [changes.map((c) => c.row.id)],
      )
    ).rows.map((r) => r.id);
    for (let i = 0; i < rest.length; i += 200) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        await client.query("set local statement_timeout='60s'");
        await client.query(
          "select set_config('directapply.actor_id',$1,true),set_config('directapply.job_operation','admin',true)",
          [actorId],
        );
        await refreshEffectiveJobs(client, rest.slice(i, i + 200));
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
      process.stdout.write(
        `\rrefreshed ${Math.min(rest.length, i + 200)}/${rest.length}`,
      );
    }
    process.stdout.write("\n");
    await summary("After", requirements);
    console.log(
      "\nDrafts in ready_to_publish are published by each company's next sync run (auto-publish).",
    );
  }
} finally {
  await pool.end();
}
