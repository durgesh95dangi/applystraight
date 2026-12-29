// Database check for role tags: backfill, /explore role filter, adjacent
// opt-in, recommendations, "Not relevant" flags and the AI cache.
// Needs an EMPTY scratch database (never your real one):
//   DATABASE_URL=postgres://... node --experimental-strip-types scripts/verify-role-tags.mjs
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { seedIntelligence } from "../server/intelligence/seed-db.ts";
import { refreshEffectiveJobs } from "../server/jobs/effective.ts";
import { invalidatePublicDiscoveryCache } from "../server/customer/cache.ts";
import { searchPublicJobs } from "../server/customer/search.ts";
import { getPersonalizedRecommendations } from "../server/customer/matching.ts";
import {
  backfillRoleTags,
  mostFlaggedTitles,
  saveRoleTags,
  loadRoleRules,
} from "../server/roles/repository.ts";
import { saveRelevanceFlag } from "../server/roles/flags.ts";
import {
  classifyUnclearJobs,
  refreshAiRoles,
} from "../server/roles/ai-classifier.ts";
import { parseCustomerSearchParams } from "../src/shared/jobs-discovery.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL to an empty scratch database.");
const owner = new Pool({ connectionString: url });
const sha = (v) => createHash("sha256").update(v).digest("hex");

const titles = [
  "Senior Product Designer",
  "Product Designer - Bengaluru, India",
  "Lead Product Designer, Growth",
  "UI/UX Designer II",
  "UX Designer (Remote)",
  "Interaction Designer",
  "Senior Graphic Designer",
  "Graphic Designer",
  "Senior Motion Designer",
  "Motion Graphics Designer",
  "Visual Designer",
  "Lead Visual Designer, Brand",
  "Designer",
  "UX Researcher",
  "Software Engineer II",
  "Industrial Designer",
];

try {
  await migrate(owner);
  const existing = (
    await owner.query("select count(*)::int n from public.jobs")
  ).rows[0].n;
  assert.equal(existing, 0, "Use an empty scratch database.");
  {
    const c = await owner.connect();
    try {
      await c.query("begin");
      await seedIntelligence(c);
      await c.query("commit");
    } finally {
      c.release();
    }
  }
  const user = async (role) => {
    const id = randomUUID();
    await owner.query(
      `insert into directapply_auth."user"(id,name,email,"emailVerified",role,"createdAt","updatedAt") values($1,$2,$3,true,$4,now(),now())`,
      [id, role, `${id}@example.test`, role],
    );
    return {
      id,
      email: `${id}@example.test`,
      name: role,
      role,
      emailVerified: true,
    };
  };
  const admin = await user("admin");
  const customer = await user("user");

  const client = await owner.connect();
  const jobIds = new Map();
  try {
    await client.query("begin");
    await client.query("select set_config('directapply.actor_id',$1,true)", [
      admin.id,
    ]);
    const company = (
      await client.query(
        `insert into public.companies(name,slug,website_url,careers_url,status,created_by)
         values('Acme','acme-${randomUUID()}','https://acme.example.test','https://acme.example.test/careers','active',$1) returning id`,
        [admin.id],
      )
    ).rows[0].id;
    const board = (
      await client.query(
        `insert into public.company_boards(company_id,board_name,provider,board_identifier,api_region,board_url,api_url,is_enabled,created_by)
         values($1,'Acme GH','greenhouse','acme','global','https://boards.greenhouse.io/acme','https://boards-api.greenhouse.io/v1/boards/acme/jobs',true,$2) returning id`,
        [company, admin.id],
      )
    ).rows[0].id;
    const run = (
      await client.query(
        `insert into public.job_ingestion_runs(company_id,board_id,source_provider,triggered_by,trigger_type,status,completed_at,snapshot_complete)
         values($1,$2,'greenhouse',$3,'manual','completed',clock_timestamp(),true) returning id`,
        [company, board, admin.id],
      )
    ).rows[0].id;
    let n = 0;
    for (const title of titles) {
      n++;
      const id = (
        await client.query(
          `insert into public.jobs(company_id,board_id,source_provider,external_job_id,title_original,title_normalized,job_category_id,
             seniority_level,workplace_type,remote_eligibility,employment_type,contract_type,working_hours_type,salary_period,
             description_html_sanitized,description_text,apply_url,source_job_url,source_status,source_published_at,first_seen_at,last_seen_at,last_source_observed_at,
             visibility_status,published_at,effective_publication_valid,normalization_version,normalization_status,normalization_warnings,
             matched_rule_ids,field_provenance,missing_fields,invalid_fields,data_quality_score,source_content_hash,normalized_content_hash,
             locations_hash,departments_hash,salary_hash,last_ingestion_run_id)
           values($1,$2,'greenhouse',$3,$4,$4,'design','mid','remote','worldwide','full_time','permanent','full_time','unknown',
             '<p>'||$5||'</p>',$5,$6,$6,'active',now(),clock_timestamp(),clock_timestamp(),clock_timestamp(),
             'published',now(),true,'v1','normalized','[]'::jsonb,'{}','{}'::jsonb,'{}','{}',90,$7,$7,$7,$7,$7,$8) returning id`,
          [
            company,
            board,
            `job-${n}`,
            title,
            `We are hiring a ${title}. Work on digital products with designers and engineers.`,
            `https://acme.example.test/jobs/${n}`,
            sha(title),
            run,
          ],
        )
      ).rows[0].id;
      jobIds.set(title, id);
    }
    await refreshEffectiveJobs(client, [...jobIds.values()]);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  // 1. Backfill.
  const report = await backfillRoleTags(owner);
  assert.equal(report.total, titles.length);
  const tag = async (title) =>
    (
      await owner.query(
        "select role_id, match_source, rule_status from public.job_role_tags where job_id=$1",
        [jobIds.get(title)],
      )
    ).rows[0];
  assert.equal(
    (await tag("Senior Graphic Designer")).role_id,
    "graphic-designer",
  );
  assert.equal((await tag("UI/UX Designer II")).role_id, "ui-ux-designer");
  assert.equal((await tag("Designer")).match_source, "none");
  assert.equal((await tag("Senior Product Designer")).match_source, "rule");
  console.log(
    "backfill:",
    JSON.stringify(report.by_source),
    report.by_role.length,
    "roles",
  );

  // 2. /explore role filter uses stored role only.
  invalidatePublicDiscoveryCache();
  const search = async (qs) =>
    (
      await searchPublicJobs(
        owner,
        parseCustomerSearchParams(new URLSearchParams(qs)),
      )
    ).items
      .map((item) => item.title)
      .sort();
  const pd = await search("role=product-designer&limit=50");
  console.log("explore product-designer:", pd);
  for (const title of pd)
    assert.ok(
      !/graphic|motion|visual|industrial/i.test(title),
      `leaked ${title}`,
    );
  for (const t of [
    "Senior Product Designer",
    "UI/UX Designer II",
    "UX Designer (Remote)",
    "Interaction Designer",
  ])
    assert.ok(pd.includes(t), `missing ${t}`);
  const pdAdj = await search("role=product-designer&adjacent=1&limit=50");
  console.log("explore product-designer + adjacent:", pdAdj);
  assert.ok(pdAdj.includes("Visual Designer"));
  assert.ok(!pdAdj.some((t) => /graphic|motion/i.test(t)));
  const feed = await searchPublicJobs(
    owner,
    parseCustomerSearchParams(new URLSearchParams("role=product-designer")),
  );
  assert.deepEqual(
    feed.role_scope.adjacent.map((r) => r.id),
    ["visual-designer"],
  );

  // 3. Recommendations ("Jobs for you" and onboarding results).
  await owner.query(
    `insert into public.customer_profiles(user_id,onboarding_status,onboarding_completed_at) values($1,'completed',now())
     on conflict(user_id) do update set onboarding_status='completed',onboarding_completed_at=now()`,
    [customer.id],
  );
  await owner.query(
    "insert into public.customer_job_preferences(user_id,open_to_any_location) values($1,true) on conflict(user_id) do update set open_to_any_location=true",
    [customer.id],
  );
  await owner.query(
    "insert into public.customer_preferred_roles(user_id,normalized_role_id) values($1,'product-designer')",
    [customer.id],
  );
  const rec = async (adjacent) => {
    const r = await getPersonalizedRecommendations(owner, customer, {
      limit: 50,
      adjacent,
    });
    return [...r.exact_matches, ...r.broader_matches]
      .map((i) => i.title)
      .sort();
  };
  const recOff = await rec(false);
  console.log("recommendations:", recOff);
  assert.ok(recOff.length >= 4);
  for (const title of recOff)
    assert.ok(
      !/graphic|motion|visual|industrial/i.test(title),
      `leaked ${title}`,
    );
  const recOn = await rec(true);
  console.log("recommendations + adjacent:", recOn);
  assert.ok(recOn.includes("Visual Designer"));
  assert.ok(!recOn.some((t) => /graphic|motion/i.test(t)));

  // 4. "Not relevant" flags and the admin list.
  assert.ok(
    await saveRelevanceFlag(
      owner,
      customer.id,
      jobIds.get("Lead Visual Designer, Brand"),
      null,
    ),
  );
  assert.ok(
    await saveRelevanceFlag(
      owner,
      customer.id,
      jobIds.get("Lead Visual Designer, Brand"),
      null,
    ),
  ); // idempotent
  assert.equal(
    await saveRelevanceFlag(owner, customer.id, randomUUID(), null),
    false,
  );
  const flagged = await mostFlaggedTitles(owner);
  assert.equal(flagged.length, 1);
  assert.equal(flagged[0].role_id, "product-designer");
  assert.equal(flagged[0].job_role_id, "visual-designer");
  console.log("flags:", flagged);

  // 5. AI step: asked once per input, cached, kept on re-tag.
  let calls = 0;
  const fake = async ({ title }) => {
    calls++;
    return {
      role_id: title === "Designer" ? "graphic-designer" : null,
      raw: "{}",
    };
  };
  const first = await classifyUnclearJobs(owner, {
    classifier: fake,
    limit: 10,
  });
  assert.equal(first.classified, 1);
  assert.equal((await tag("Designer")).match_source, "ai");
  await classifyUnclearJobs(owner, { classifier: fake, limit: 10 });
  assert.equal(calls, 1, "AI asked again for the same input");
  await saveRoleTags(
    owner,
    [
      {
        job_id: jobIds.get("Designer"),
        title: "Designer",
        description:
          "We are hiring a Designer. Work on digital products with designers and engineers.",
      },
    ],
    await loadRoleRules(owner),
  );
  assert.equal((await tag("Designer")).role_id, "graphic-designer");
  console.log("ai cache: ok");

  // 5b. Batch answers (Gemini path): "none" with a new role stores a
  // suggestion; a role answer becomes the job's effective role at once.
  const designer = jobIds.get("Designer");
  await owner.query(
    "update public.job_role_tags set ai_input_hash=null, ai_role_id=null, role_id=null, match_source='none' where job_id=$1",
    [designer],
  );
  const suggest = await classifyUnclearJobs(owner, {
    batchClassifier: async (inputs) =>
      inputs.map(() => ({
        role_id: null,
        raw: "{}",
        new_role: {
          name: "Generalist Designer",
          definition: "Designs across brand, product and print.",
        },
      })),
    limit: 10,
  });
  assert.equal(suggest.suggested, 1);
  const suggestion = (
    await owner.query("select * from public.role_suggestions")
  ).rows;
  assert.equal(suggestion.length, 1);
  assert.equal(suggestion[0].name, "Generalist Designer");
  assert.equal(suggestion[0].status, "open");
  assert.deepEqual(suggestion[0].example_titles, ["Designer"]);
  await owner.query(
    "update public.job_role_tags set ai_input_hash=null where job_id=$1",
    [designer],
  );
  const batched = await classifyUnclearJobs(owner, {
    batchClassifier: async (inputs) =>
      inputs.map(() => ({ role_id: "graphic-designer", raw: "{}" })),
    batchSize: 20,
    limit: 10,
  });
  assert.deepEqual(batched.assignedIds, [designer]);
  await refreshAiRoles(owner, batched.assignedIds);
  const effective = (
    await owner.query(
      "select normalized_role_id from public.job_effective_values where job_id=$1",
      [designer],
    )
  ).rows[0];
  assert.equal(effective.normalized_role_id, "graphic-designer");
  assert.equal(
    (
      await owner.query(
        "select count(*)::int n from public.job_review_issues where job_id=$1 and issue_key='role' and status='open'",
        [designer],
      )
    ).rows[0].n,
    0,
  );
  console.log("ai batch, suggestions and effective role: ok");

  // 6. The web role can read and write the new tables.
  const server = new Pool({
    connectionString: url,
    options: "-c role=directapply_server",
  });
  try {
    const r = await searchPublicJobs(
      server,
      parseCustomerSearchParams(new URLSearchParams("role=product-designer")),
    );
    assert.ok(r.total >= 4);
    assert.ok(
      await saveRelevanceFlag(
        server,
        customer.id,
        jobIds.get("Graphic Designer"),
        "product-designer",
      ),
    );
  } finally {
    await server.end();
  }
  console.log("Role tag checks passed.");
} finally {
  await owner.end();
}
