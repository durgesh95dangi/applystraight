// Job page speed work (23 Dec 2026), on a throwaway local database:
// 1. the faster related jobs query returns what the old one did (ids, order,
//    content), and how long each takes;
// 2. the role page catalogue: one load at a time, job pages never wait, a
//    failed load keeps the last one and is logged, admin changes refresh it.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { invalidatePublicDiscoveryCache } from "../server/customer/cache.ts";
import {
  CUSTOMER_ELIGIBLE_SQL,
  mapRowToCustomerJobCard,
} from "../server/customer/eligibility.ts";
import {
  CARD_PROJECTION_SQL,
  getPublicJobDetail,
} from "../server/customer/job-detail.ts";
import {
  getSeoCatalogue,
  peekSeoCatalogue,
} from "../server/customer/seo-catalogue.ts";

const JOBS = 4000;
const root = await mkdtemp(join(tmpdir(), "directapply-fast-jobs-"));
const password = randomBytes(24).toString("hex");
const port = 55462;
const db = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port,
  user: "postgres",
  password,
  persistent: false,
  authMethod: "scram-sha-256",
  autoRehydrateSymlinks: true,
  postgresFlags: ["-h", "127.0.0.1"],
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});

/** The related jobs query as it was before this change (commit 28124eb). */
const OLD_RELATED_SQL = `
  with candidates as (
    select
      ${CARD_PROJECTION_SQL},
      (
        (case when $2::text is not null and e.normalized_role_id = $2::text then 50 else 0 end)
        + (case when $3::text is not null and r.role_family = $3::text then 28 else 0 end)
        + (case when e.job_category_id = $4 then 18 else 0 end)
        + (case when e.workplace_type = $5 then 10 else 0 end)
        + (case when e.employment_type = $6 then 6 else 0 end)
        + (case when cardinality($7::text[]) > 0 and (
            coalesce(e.remote_eligibility, j.remote_eligibility) = 'worldwide'
            or exists (
              select 1 from public.job_effective_locations l
              where l.job_id = j.id and l.country_code = any($7::text[])
            )
          ) then 14 else 0 end)
        + (case when j.first_seen_at >= now() - interval '7 days' then 4 else 0 end)
      ) as rel_score
    from public.jobs j
    join public.companies c on c.id = j.company_id
    join public.job_effective_values e on e.job_id = j.id
    join public.job_categories cat on cat.id = e.job_category_id
    left join public.job_roles r on r.id = e.normalized_role_id
    where j.id <> $1
      and j.company_id <> $8
      and ${CUSTOMER_ELIGIBLE_SQL}
      and (
        ($2::text is not null and e.normalized_role_id = $2::text)
        or ($3::text is not null and r.role_family = $3::text)
        or e.job_category_id = $4
      )
  )
  select *
  from candidates
  where rel_score >= 18
  order by rel_score desc, discovered_at desc, id desc
  limit 6
`;

/** Made-up jobs with descriptions long enough to be stored out of line. */
async function seed(pool) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    // Only the read paths are under test, so triggers and foreign keys are off.
    await client.query("set local session_replication_role = replica");
    await client.query("select setseed(0.42)");
    await client.query(`
      create temp table seed on commit drop as
      select
        n,
        gen_random_uuid() as id,
        (array['frontend-developer','frontend-developer','backend-developer','product-designer','ux-designer','data-scientist','android-developer',null])[1 + n % 8] as role_id,
        (array['remote','hybrid','onsite'])[1 + floor(random() * 3)::int] as workplace,
        (array['full_time','full_time','contract'])[1 + floor(random() * 3)::int] as employment,
        (array['worldwide','country_restricted','unknown'])[1 + floor(random() * 3)::int] as remote,
        (array['US','IN','GB','DE'])[1 + floor(random() * 4)::int] as country,
        -- 40 different days, so many jobs tie and the id decides.
        date_trunc('day', now()) - (floor(random() * 40)::int * interval '1 day') as seen,
        random() < 0.05 as blocked,
        (select string_agg(md5(n::text || ':' || i), ' ') from generate_series(1, 160) i) as body
      from generate_series(1, ${JOBS}) n
    `);
    await client.query(`
      insert into public.companies (id, name, slug, website_url, created_by, status)
      select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
        'Company ' || n, 'company-' || n, 'https://company' || n || '.example', gen_random_uuid(),
        case when n % 40 = 0 then 'inactive' else 'active' end
      from generate_series(0, 299) n
    `);
    await client.query(`
      insert into public.jobs (
        id, company_id, source_provider, title_original, title_normalized,
        job_category_id, seniority_level, workplace_type, remote_eligibility,
        employment_type, contract_type, working_hours_type, salary_period,
        first_seen_at, last_seen_at, last_source_observed_at,
        normalization_version, normalization_status, normalization_warnings,
        matched_rule_ids, field_provenance, missing_fields, invalid_fields,
        data_quality_score, source_content_hash, normalized_content_hash,
        locations_hash, departments_hash, salary_hash, apply_url,
        source_status, visibility_status, effective_publication_valid, admin_blocked
      )
      select s.id, ('00000000-0000-4000-8000-' || lpad((s.n % 300)::text, 12, '0'))::uuid,
        'manual', 'Job ' || s.n, 'Job ' || s.n, coalesce(r.category_id, 'engineering'),
        'mid', s.workplace, s.remote, s.employment, 'permanent', 'full_time', 'unknown',
        s.seen, now(), now(), 'v1', 'normalized', '[]', '{}', '{}', '{}', '{}', 90,
        repeat('a', 64), repeat('b', 64), repeat('c', 64), repeat('d', 64), repeat('e', 64),
        'https://company.example/apply/' || s.n, 'active', 'published', true, s.blocked
      from seed s left join public.job_roles r on r.id = s.role_id
    `);
    await client.query(`
      insert into public.job_effective_values (
        job_id, title_normalized, normalized_role_id, job_category_id,
        seniority_level, workplace_type, employment_type, contract_type,
        remote_eligibility, data_quality_score, normalization_status,
        has_overrides, needs_review, data
      )
      select s.id, 'Job ' || s.n, s.role_id, coalesce(r.category_id, 'engineering'),
        'mid', s.workplace, s.employment, 'permanent', s.remote, 90, 'normalized', false, false,
        jsonb_build_object(
          'apply_url', 'https://company.example/apply/' || s.n,
          'description_text', s.body,
          'description_html_sanitized', '<p>' || s.body || '</p>',
          'locations', jsonb_build_array(jsonb_build_object('country_code', s.country, 'city', 'City')),
          'departments_normalized', '[]'::jsonb,
          'salary_ranges', '[]'::jsonb
        )
      from seed s left join public.job_roles r on r.id = s.role_id
    `);
    await client.query(`
      insert into public.job_effective_locations
        (job_id, ordinal, original_location, city, country_code, location_type, normalization_status)
      select id, 1, 'City', 'City', country, 'city', 'normalized' from seed
    `);
    await client.query(`
      insert into public.job_role_tags
        (job_id, role_id, title_clean, rule_status, rules_version, match_source)
      select id, coalesce(role_id, 'software-engineer'), 'job', 'matched', 'v1', 'rule' from seed
    `);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
  await pool.query("vacuum analyze public.jobs");
  await pool.query("vacuum analyze public.job_effective_values");
  await pool.query("analyze");
}

async function verifyRelatedJobs(owner, pool) {
  // Four jobs of every role, plus jobs without one.
  const { rows: samples } = await owner.query(`
    select * from (
      select j.id, j.company_id, e.normalized_role_id, r.role_family,
        e.job_category_id, e.workplace_type, e.employment_type, l.country_code,
        row_number() over (partition by e.normalized_role_id order by j.id) as pick
      from public.jobs j
      join public.companies c on c.id = j.company_id and c.status = 'active'
      join public.job_effective_values e on e.job_id = j.id
      join public.job_effective_locations l on l.job_id = j.id
      left join public.job_roles r on r.id = e.normalized_role_id
      where j.is_customer_eligible
    ) x where pick <= 4 order by normalized_role_id nulls last, pick
  `);
  assert.ok(samples.length >= 28);
  let relatedSql;
  const recording = {
    query: (sql, params) => {
      if (String(sql).includes("rel_score")) relatedSql = sql;
      return pool.query(sql, params);
    },
  };
  const times = { old: [], new: [] };
  for (const job of samples) {
    const params = [
      job.id,
      job.normalized_role_id,
      job.role_family,
      job.job_category_id,
      job.workplace_type,
      job.employment_type,
      [job.country_code],
      job.company_id,
    ];
    const detail = await getPublicJobDetail(recording, job.id);
    const old = await pool.query(OLD_RELATED_SQL, params);
    assert.equal(old.rows.length, 6);
    assert.deepEqual(
      detail.related_jobs,
      old.rows.map(mapRowToCustomerJobCard),
      `related jobs differ for ${job.normalized_role_id} ${job.id}`,
    );
    // Turns take the lead, so a warm cache doesn't favour one side.
    const order = job.pick % 2 ? ["old", "new"] : ["new", "old"];
    for (const which of order) {
      const start = performance.now();
      await pool.query(which === "old" ? OLD_RELATED_SQL : relatedSql, params);
      times[which].push(performance.now() - start);
    }
  }
  const median = (list) =>
    Math.round([...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]);
  const max = (list) => Math.round(Math.max(...list));
  console.log(
    `Related jobs: ${samples.length} of ${samples.length} identical. ` +
      `Old median ${median(times.old)} ms, max ${max(times.old)} ms. ` +
      `New median ${median(times.new)} ms, max ${max(times.new)} ms.`,
  );
  return samples.find((job) => job.normalized_role_id === "frontend-developer");
}

async function verifyCatalogue(owner, pool, job) {
  // A pool whose catalogue query can be held back or made to fail.
  let loads = 0;
  let gate = Promise.resolve();
  let fail = false;
  const slow = {
    query: async (sql, params) => {
      if (!String(sql).includes("as remote_countries"))
        return pool.query(sql, params);
      loads += 1;
      await gate;
      if (fail) throw Object.assign(new Error("test"), { code: "57014" });
      return pool.query(sql, params);
    },
  };
  const hold = () => {
    let open;
    gate = new Promise((done) => (open = done));
    return open;
  };
  const settle = () => new Promise((done) => setTimeout(done, 50));
  const loaded = async (previous) => {
    for (let i = 0; i < 200 && peekSeoCatalogue(slow) === previous; i++)
      await settle();
    assert.notEqual(peekSeoCatalogue(slow), previous, "no new catalogue");
    return peekSeoCatalogue(slow);
  };
  const errors = [];
  const consoleError = console.error;
  const realNow = Date.now;
  console.error = (line) => errors.push(JSON.parse(line));
  try {
    // No catalogue yet: the job page answers without its role link, and
    // everyone shares one load.
    let open = hold();
    const early = await getPublicJobDetail(slow, job.id);
    assert.equal(early.role_page, null);
    const waiting = Promise.all([getSeoCatalogue(slow), getSeoCatalogue(slow)]);
    await settle();
    assert.equal(loads, 1);
    open();
    const [first, second] = await waiting;
    assert.equal(first, second);

    // Admin change: the old one is served at once while one new load runs.
    invalidatePublicDiscoveryCache();
    const before = await getPublicJobDetail(slow, job.id);
    assert.equal(before.role_page.path, "/jobs/frontend-developer");
    await loaded(first);
    await owner.query("alter table public.jobs disable trigger user");
    await owner.query(
      "update public.jobs set admin_blocked = true where id = (select t.job_id from public.job_role_tags t join public.jobs j on j.id = t.job_id join public.companies c on c.id = j.company_id where t.role_id = 'frontend-developer' and j.is_customer_eligible and c.status = 'active' and j.id <> $1 limit 1)",
      [job.id],
    );
    await owner.query("alter table public.jobs enable trigger user");
    const previous = peekSeoCatalogue(slow);
    open = hold();
    const count = loads;
    invalidatePublicDiscoveryCache();
    const during = await Promise.all([
      getSeoCatalogue(slow),
      getSeoCatalogue(slow),
      getSeoCatalogue(slow),
    ]);
    assert.ok(during.every((item) => item === previous));
    assert.equal(loads, count + 1);
    // Another admin change during the load: loaded once more afterwards.
    invalidatePublicDiscoveryCache();
    peekSeoCatalogue(slow);
    assert.equal(loads, count + 1);
    open();
    const next = await loaded(previous);
    const current = await loaded(next);
    assert.equal(loads, count + 2);
    invalidatePublicDiscoveryCache();
    const after = await getPublicJobDetail(slow, job.id);
    assert.equal(after.role_page.count, before.role_page.count - 1);
    await loaded(current);

    // A failed load keeps the last one, is logged, and isn't tried again by
    // every visitor.
    const kept = peekSeoCatalogue(slow);
    fail = true;
    invalidatePublicDiscoveryCache();
    const failing = loads;
    assert.equal(await getSeoCatalogue(slow), kept);
    await settle();
    assert.equal(await getSeoCatalogue(slow), kept);
    assert.equal(loads, failing + 1);
    assert.equal(errors.length, 1);
    assert.equal(errors[0].event, "seo.catalogue_failed");
    assert.equal(errors[0].code, "57014");
    assert.equal(errors[0].kept_previous, true);
    fail = false;
    Date.now = () => realNow() + 31_000;
    await loaded(kept);
    // Five minutes on, it reloads by itself.
    const old = peekSeoCatalogue(slow);
    Date.now = () => realNow() + 31_000 + 5 * 60_000 + 1000;
    assert.equal(await getSeoCatalogue(slow), old);
    await loaded(old);
  } finally {
    console.error = consoleError;
    Date.now = realNow;
  }
  console.log("Role page catalogue: all checks passed.");
}

let owner;
let pool;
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
  await seed(owner);
  pool = new Pool({ ...config, options: "-c role=directapply_server" });
  const {
    rows: [{ total }],
  } = await pool.query(
    `select count(*)::int as total from public.jobs j
     join public.companies c on c.id = j.company_id
     join public.job_effective_values e on e.job_id = j.id
     where ${CUSTOMER_ELIGIBLE_SQL}`,
  );
  console.log(`${total} open jobs of ${JOBS} seeded.`);
  // The catalogue checks need a process that hasn't loaded one yet, and any
  // job detail call starts a load, so they go first.
  const {
    rows: [job],
  } = await pool.query(
    `select j.id from public.jobs j
     join public.companies c on c.id = j.company_id
     join public.job_effective_values e on e.job_id = j.id
     where e.normalized_role_id = 'frontend-developer' and ${CUSTOMER_ELIGIBLE_SQL}
     order by j.id limit 1`,
  );
  await verifyCatalogue(owner, pool, job);
  await verifyRelatedJobs(owner, pool);
  console.log("verify-fast-jobs passed.");
} finally {
  await pool?.end();
  await owner?.end();
  await db.stop();
  await rm(root, { recursive: true, force: true });
}
