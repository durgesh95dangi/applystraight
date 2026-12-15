// One-time cleanup after the Dec 14 2026 site review (items 2, 3 and 6).
//
//   npm run review:cleanup [-- --local] [-- --out file.md]
//     Dry run (default). Writes nothing. Reports:
//     - jobs whose workplace changes to Remote under the new title/description
//       rule (e.g. "(100% Remote within Spain)" shown as Hybrid),
//     - groups of duplicate open jobs (same company + cleaned title + places)
//       and which copy each group keeps (the oldest),
//     - companies whose name, description or website shows differently now
//       (decoded HTML codes, name not a web address, website from careers page).
//   npm run review:cleanup -- --apply --actor admin@example.com [--local]
//     Writes the workplace and duplicate key to each changed job, links each
//     duplicate to the copy it keeps (duplicate_suppressed + canonical_job_id,
//     logged in the job's history and the Duplicates review) and refreshes the
//     customer view. Runs as that administrator account.
//
// Never deletes anything. A link can be undone from the admin Duplicates
// review (reopen / dismiss). Company rows are not changed: the customer pages
// clean them when shown; the report lists rows worth fixing by hand.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { Pool } from "pg";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";
import { Normalizer } from "../server/normalization/engine.ts";
import { dedupeKey, linkExactDuplicates } from "../server/jobs/dedupe.ts";
import { refreshEffectiveJobs } from "../server/jobs/effective.ts";
import {
  cleanCompanyText,
  companyDisplayDescription,
  companyDisplayName,
  companyWebsite,
} from "../src/shared/company-display.ts";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const apply = args.includes("--apply");

async function connection() {
  if (args.includes("--local")) {
    const workspace = createHash("sha256")
      .update(process.cwd())
      .digest("hex")
      .slice(0, 12);
    const root = join(
      process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
      "DirectApply",
      workspace,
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
  return {
    connectionString: postgresUrlConfiguration(
      process.env,
      "DATABASE_URL",
      "a private .env file, or pass --local while npm run dev is running",
    ),
  };
}

const pool = new Pool(await connection());
const lines = [];
const out = (line = "") => {
  console.log(line);
  lines.push(line);
};

try {
  let actorId = null;
  if (apply) {
    const email = option("--actor", null);
    if (!email) throw new Error("--apply needs --actor <admin email>");
    actorId = (
      await pool.query(
        `select id from directapply_auth."user" where lower(email)=lower($1) and role='admin' and "emailVerified"`,
        [email],
      )
    ).rows[0]?.id;
    if (!actorId) throw new Error(`No verified admin account ${email}`);
  }
  const hasKey = (
    await pool.query(
      "select 1 from information_schema.columns where table_schema='public' and table_name='jobs' and column_name='dedupe_key'",
    )
  ).rowCount;
  if (!hasKey)
    throw new Error(
      "Run the migration first: npm run db:migrate (search_weights_dedupe_key_v1).",
    );
  const snapshot = (
    await pool.query(
      "select configuration_snapshot from public.normalization_rule_versions order by version desc limit 1",
    )
  ).rows[0].configuration_snapshot;
  const normalizer = new Normalizer(snapshot);

  // 1. Re-check workplace and duplicate key for every open job.
  const jobs = (
    await pool.query(
      `select j.id, j.company_id, c.name company_name, j.title_original,
              j.first_seen_at, j.workplace_type, j.remote_eligibility,
              j.remote_eligible_countries, j.remote_eligible_regions,
              j.dedupe_key, j.duplicate_suppressed, j.canonical_job_id,
              j.admin_blocked, j.source_updated_at, j.source_published_at,
              p.accepted_input, p.raw_source_data, p.source_metadata,
              exists(select 1 from public.jobs k where k.canonical_job_id=j.id) is_root
         from public.jobs j
         join public.companies c on c.id=j.company_id
         left join directapply_auth.job_source_payloads p on p.job_id=j.id
        where j.source_status='active'
        order by j.first_seen_at, j.id`,
    )
  ).rows;
  const changes = [];
  let failed = 0;
  for (const row of jobs) {
    if (!row.accepted_input) continue;
    let job;
    try {
      job = normalizer.normalizeJob({
        ...row.accepted_input,
        raw_source_data: row.raw_source_data,
        source_metadata: row.source_metadata,
        source_updated_at: row.source_updated_at?.toISOString() ?? null,
        source_published_at: row.source_published_at?.toISOString() ?? null,
      });
    } catch {
      failed++;
      continue;
    }
    const key = dedupeKey(job);
    const workplaceChanged =
      job.workplace_type === "remote" && row.workplace_type !== "remote";
    row.new_key = key;
    if (workplaceChanged || key !== row.dedupe_key)
      changes.push({ row, job, key, workplaceChanged });
  }
  const workplaceChanges = changes.filter((c) => c.workplaceChanged);
  out(
    `# Dec 14 review cleanup (${apply ? "APPLY" : "dry run"}, ${new Date().toISOString()})`,
  );
  out();
  out(`${jobs.length} open jobs checked; ${failed} could not be re-read.`);
  out();
  out(`## Workplace becomes Remote (${workplaceChanges.length})`);
  out();
  for (const c of workplaceChanges.slice(0, 300))
    out(
      `- ${c.row.company_name}: ${c.row.title_original} (${c.row.workplace_type} -> remote)`,
    );
  if (workplaceChanges.length > 300)
    out(`- …and ${workplaceChanges.length - 300} more`);

  // 2. Duplicate groups with the new keys (the oldest open copy is kept).
  const groups = new Map();
  for (const row of jobs) {
    if (!row.new_key || row.admin_blocked) continue;
    const k = `${row.company_id}|${row.new_key}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(row);
  }
  const dupGroups = [...groups.values()].filter(
    (g) => g.filter((r) => !r.duplicate_suppressed).length > 1,
  );
  const toLink = dupGroups.reduce(
    (n, g) => n + g.filter((r) => !r.duplicate_suppressed).length - 1,
    0,
  );
  out();
  out(
    `## Duplicate groups (${dupGroups.length} groups, ${toLink} copies to link)`,
  );
  out();
  for (const g of dupGroups.slice(0, 300)) {
    const open = g.filter((r) => !r.duplicate_suppressed);
    out(
      `- ${open[0].company_name}: "${open[0].title_original}" ×${open.length} — keeps ${open[0].id}, links ${open
        .slice(1)
        .map((r) => r.id)
        .join(", ")}`,
    );
  }
  if (dupGroups.length > 300)
    out(`- …and ${dupGroups.length - 300} more groups`);

  // 3. Companies shown differently now (no rows are changed).
  const companies = (
    await pool.query(
      "select id, name, description, website_url, website_domain, careers_url from public.companies where status='active' order by name",
    )
  ).rows;
  const companyRows = [];
  for (const c of companies) {
    const name = companyDisplayName(c.name, c.website_domain);
    const description = companyDisplayDescription(
      c.description,
      c.website_domain,
    );
    const website = companyWebsite(c.website_url, c.careers_url);
    const notes = [];
    if (name !== c.name) notes.push(`name "${c.name}" -> "${name}"`);
    if ((c.description ?? null) && description !== c.description)
      notes.push(
        description === null
          ? "description hidden (only a web address)"
          : cleanCompanyText(c.description) !== c.description
            ? "description HTML codes decoded"
            : "description cleaned",
      );
    if (website !== c.website_url)
      notes.push(
        website
          ? `website ${c.website_url} -> ${website} (from careers page)`
          : `website ${c.website_url} hidden (careers page on an ATS, name match only)`,
      );
    if (notes.length)
      companyRows.push(`- ${name} (${c.id}): ${notes.join("; ")}`);
  }
  out();
  out(
    `## Companies shown differently (${companyRows.length}); fix by hand in Admin > Companies if needed`,
  );
  out();
  for (const line of companyRows) out(line);

  if (apply) {
    out();
    out("## Applied");
    let written = 0,
      linked = 0;
    const ids = changes.map((c) => c.row.id);
    for (let i = 0; i < changes.length; i += 100) {
      const batch = changes.slice(i, i + 100);
      const client = await pool.connect();
      try {
        await client.query("begin");
        await client.query(
          "select set_config('directapply.actor_id',$1,true),set_config('directapply.job_operation','admin',true)",
          [actorId],
        );
        for (const { row, job, key, workplaceChanged } of batch) {
          await client.query(
            `update public.jobs set dedupe_key=$2,
                workplace_type=case when $3 then $4 else workplace_type end,
                remote_eligibility=case when $3 then $5 else remote_eligibility end,
                remote_eligible_countries=case when $3 then $6::text[] else remote_eligible_countries end,
                remote_eligible_regions=case when $3 then $7::text[] else remote_eligible_regions end
              where id=$1`,
            [
              row.id,
              key,
              workplaceChanged,
              job.workplace_type,
              job.remote_eligibility,
              job.remote_eligible_countries ?? [],
              job.remote_eligible_regions ?? [],
            ],
          );
          written++;
        }
        await refreshEffectiveJobs(
          client,
          batch.map((c) => c.row.id),
        );
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    }
    // Link newest copies to the oldest, oldest first so each group has one root.
    const candidates = jobs
      .filter((r) => r.new_key && !r.duplicate_suppressed)
      .map((r) => r.id);
    for (let i = 0; i < candidates.length; i += 200) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        await client.query(
          "select set_config('directapply.actor_id',$1,true),set_config('directapply.job_operation','admin',true)",
          [actorId],
        );
        const pairs = await linkExactDuplicates(
          client,
          candidates.slice(i, i + 200),
          "admin",
        );
        if (pairs.length)
          await refreshEffectiveJobs(
            client,
            pairs.map((p) => p.job_id),
          );
        linked += pairs.length;
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    }
    out(
      `- ${written} jobs updated (workplace and/or duplicate key), ${ids.length} checked.`,
    );
    out(
      `- ${linked} duplicate copies linked to the copy kept. Nothing deleted.`,
    );
  }
  const file = option("--out", null);
  if (file) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, lines.join("\n") + "\n");
  }
} finally {
  await pool.end();
}
