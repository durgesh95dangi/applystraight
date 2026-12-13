import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { createCustomerRepository } from "../server/customer/repository.ts";
import { createPublicJobsService } from "../server/customer/public-service.ts";
import {
  getPersonalizedRecommendations,
  loadCustomerMatchingConfig,
} from "../server/customer/matching.ts";
import {
  getPublicFilterFacets,
  getPublicSuggestions,
  searchPublicJobs,
} from "../server/customer/search.ts";
import { invalidatePublicDiscoveryCache } from "../server/customer/cache.ts";
import { parseCustomerSearchParams } from "../src/shared/jobs-discovery.ts";

const root = await mkdtemp(join(tmpdir(), "directapply-step14-verify-"));
const dbPassword = randomBytes(24).toString("hex");
const port = 55441;
const db = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port,
  user: "postgres",
  password: dbPassword,
  persistent: false,
  authMethod: "scram-sha-256",
  autoRehydrateSymlinks: true,
  postgresFlags: ["-h", "127.0.0.1"],
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});

let adminPool;
let serverPool;

const sha = (v) => createHash("sha256").update(v).digest("hex");

const BANNED_ADMIN_KEYS = new Set([
  "admin_notes",
  "raw_payload",
  "overrides",
  "sync_error",
  "extraction_errors",
  "publication_errors",
]);

function assertNoAdminKeys(obj) {
  for (const key of Object.keys(obj)) {
    assert.equal(
      BANNED_ADMIN_KEYS.has(key),
      false,
      `Forbidden admin key leaked into customer DTO: ${key}`,
    );
  }
}

async function createUser(pool, email, name, role = "user") {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO directapply_auth."user"
      (id, name, email, "emailVerified", role, "createdAt", "updatedAt")
     VALUES ($1, $2, $3, true, $4, NOW(), NOW())`,
    [id, name, email, role],
  );
  return { id, email, name, role };
}

async function seedTaxonomy(pool, adminId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('directapply.actor_id', $1, true)", [
      adminId,
    ]);

    const cats = [
      ["design", "Design & UX", 1],
      ["engineering", "Engineering", 2],
      ["product", "Product Management", 3],
      ["marketing", "Marketing & Growth", 4],
      ["data", "Data & Analytics", 5],
    ];
    for (const [id, name, order] of cats) {
      await client.query(
        `INSERT INTO public.job_categories (id, slug, name, display_order, created_by)
         VALUES ($1, $1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, is_enabled = true`,
        [id, name, order, adminId],
      );
    }

    const roles = [
      ["product-designer", "design", "Design", "Product Designer"],
      ["ux-designer", "design", "Design", "UX Designer"],
      ["brand-designer", "design", "Brand", "Brand Designer"],
      ["software-engineer", "engineering", "SWE", "Software Engineer"],
      ["frontend-developer", "engineering", "Frontend", "Frontend Developer"],
      ["backend-engineer", "engineering", "Backend", "Backend Engineer"],
      ["product-manager", "product", "PM", "Product Manager"],
      [
        "product-marketing-manager",
        "marketing",
        "Growth",
        "Product Marketing Manager",
      ],
      ["marketing-manager", "marketing", "Growth", "Marketing Manager"],
      ["data-analyst", "data", "Analytics", "Data Analyst"],
    ];
    for (const [id, catId, family, name] of roles) {
      await client.query(
        `INSERT INTO public.job_roles
          (id, category_id, role_family, slug, name, is_enabled, onboarding_enabled, created_by)
         VALUES ($1, $2, $3, $1, $4, true, true, $5)
         ON CONFLICT (id) DO UPDATE SET is_enabled = true, onboarding_enabled = true, name = EXCLUDED.name, category_id = EXCLUDED.category_id, role_family = EXCLUDED.role_family`,
        [id, catId, family, name, adminId],
      );
    }

    const aliases = [
      [
        "test-alias-ui-ux",
        "product-designer",
        "UI/UX Designer",
        "ui ux designer",
      ],
      [
        "test-alias-react",
        "frontend-developer",
        "React Developer",
        "react developer",
      ],
      [
        "test-alias-ixd",
        "ux-designer",
        "Interaction Designer",
        "interaction designer",
      ],
    ];
    for (const [aliasId, roleId, title, norm] of aliases) {
      await client.query(
        `INSERT INTO public.role_aliases (id, role_id, title, normalized_title, is_enabled, created_by)
         VALUES ($1, $2, $3, $4, true, $5)
         ON CONFLICT (id) DO UPDATE SET is_enabled = true`,
        [aliasId, roleId, title, norm, adminId],
      );
    }

    await client.query(
      `INSERT INTO public.role_relationships (id, role_id, related_role_id, weight, is_enabled, description, created_by)
       VALUES ('test-rel-pd-ux', 'product-designer', 'ux-designer', 85, true, 'Test adjacent relation', $1)
       ON CONFLICT (id) DO UPDATE SET weight = 85, is_enabled = true`,
      [adminId],
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function insertJob(pool, adminId, spec) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('directapply.actor_id', $1, true)", [
      adminId,
    ]);

    const jobId = randomUUID();
    const firstSeen = new Date(
      Date.now() - (spec.discoveredHoursAgo ?? 2) * 3_600_000,
    ).toISOString();
    const publishedAt =
      spec.publishedDaysAgo !== undefined
        ? new Date(
            Date.now() - spec.publishedDaysAgo * 86_400_000,
          ).toISOString()
        : firstSeen;
    const applyUrl =
      spec.applyUrl ?? `https://careers.example.test/jobs/${jobId}`;

    await client.query(
      `INSERT INTO public.jobs (
        id, company_id, board_id, source_provider, external_job_id,
        title_original, title_normalized, normalized_role_id, job_category_id, role_family,
        seniority_level, workplace_type, remote_eligibility,
        remote_eligible_countries, remote_eligible_regions,
        employment_type, contract_type, working_hours_type, salary_period,
        source_job_url, apply_url, source_status,
        first_seen_at, last_seen_at, last_source_observed_at,
        visibility_status, published_at, effective_publication_valid,
        duplicate_suppressed, canonical_job_id, admin_blocked, internal_notes,
        source_published_at, source_updated_at,
        normalization_version, normalization_status, normalization_warnings,
        matched_rule_ids, field_provenance, missing_fields, invalid_fields,
        data_quality_score, source_content_hash, normalized_content_hash,
        locations_hash, departments_hash, salary_hash
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $6, $7, $8, $9,
        $10, $11, $12,
        $13, $14,
        $15, 'permanent', $16, 'unknown',
        $17, $17, $18,
        $19, NOW(), NOW(),
        $20, $21, $22,
        $23, $32, $24, 'INTERNAL_ADMIN_NOTE',
        $25, $26,
        'v1', 'normalized', '[]'::jsonb,
        ARRAY[]::text[], '{}'::jsonb, ARRAY[]::text[], ARRAY[]::text[],
        95, $27, $28,
        $29, $30, $31
      )`,
      [
        jobId,
        spec.companyId,
        spec.boardId ?? null,
        spec.boardId ? (spec.provider ?? "greenhouse") : "manual",
        spec.boardId ? "ext-" + jobId : null,
        spec.title,
        spec.roleId ?? null,
        spec.categoryId,
        spec.roleFamily ?? null,
        spec.seniority ?? "mid",
        spec.workplace ?? "remote",
        spec.remoteElig ?? "unknown",
        spec.remoteCountries ?? [],
        spec.remoteRegions ?? [],
        spec.employment ?? "full_time",
        spec.workingHours ?? "full_time",
        applyUrl,
        spec.isSourceActive === false ? "closed" : "active",
        firstSeen,
        spec.visibilityStatus ?? "published",
        (spec.visibilityStatus ?? "published") === "published"
          ? publishedAt
          : null,
        spec.publicationValid ?? true,
        spec.duplicateStatus === "suppressed",
        spec.adminBlocked ?? false,
        publishedAt,
        spec.recentlyUpdated ? new Date().toISOString() : publishedAt,
        sha("src-" + jobId),
        sha("norm-" + jobId),
        sha("loc-" + jobId),
        sha("dept-" + jobId),
        sha("sal-" + jobId),
        spec.canonicalJobId ?? null,
      ],
    );

    const locs = (spec.locations ?? []).map((l) => ({
      original_location: [l.city, l.country_code].filter(Boolean).join(", "),
      city: l.city ?? null,
      state_or_region: l.state_or_region ?? null,
      country: l.country ?? l.country_code ?? null,
      country_code: l.country_code ?? null,
      location_type: l.city ? "city" : "country",
      normalization_status: "normalized",
    }));

    const salaryRanges = spec.salary
      ? [
          {
            minimum_amount: spec.salary.min,
            maximum_amount: spec.salary.max,
            currency: spec.salary.currency,
            period: spec.salary.period,
            original_value:
              spec.salary.raw ??
              `${spec.salary.currency} ${spec.salary.min}-${spec.salary.max}`,
          },
        ]
      : [];

    const effPayload = {
      title_normalized: spec.title,
      apply_url:
        spec.effectiveApplyUrl !== undefined
          ? spec.effectiveApplyUrl
          : applyUrl,
      description_text:
        spec.description ?? `${spec.title} building products at scale.`,
      departments_normalized: spec.departments ?? ["Product"],
      teams_normalized: spec.teams ?? [],
      locations: locs,
      workplace_type: spec.workplace ?? "remote",
      employment_type: spec.employment ?? "full_time",
      working_hours_type: spec.workingHours ?? "full_time",
      seniority_level: spec.seniority ?? "mid",
      normalized_role_id: spec.roleId ?? null,
      job_category_id: spec.categoryId,
      role_family: spec.roleFamily ?? null,
      salary_ranges: salaryRanges,
    };

    await client.query(
      `INSERT INTO public.job_effective_values (
        job_id, title_normalized, normalized_role_id, job_category_id,
        seniority_level, workplace_type, employment_type, contract_type,
        remote_eligibility, data_quality_score, normalization_status,
        has_overrides, override_conflicts, needs_review, data
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, 'permanent',
        $8, 95, 'normalized',
        false, 0, $9, $10::jsonb
      )`,
      [
        jobId,
        spec.title,
        spec.roleId ?? null,
        spec.categoryId,
        spec.seniority ?? "mid",
        spec.workplace ?? "remote",
        spec.employment ?? "full_time",
        spec.remoteElig ?? "unknown",
        Boolean(spec.blockingIssue),
        JSON.stringify(effPayload),
      ],
    );

    if (spec.roleId) {
      await client.query(
        `INSERT INTO public.job_role_mappings
          (job_id, role_id, is_primary, score, method, evidence, taxonomy_version)
         VALUES ($1, $2, true, 95, 'rule', '{"source":"fixture"}'::jsonb, 1)
         ON CONFLICT (job_id, role_id) DO NOTHING`,
        [jobId, spec.roleId],
      );
      // Customer role filters read the stored role tag (job_role_tags).
      await client.query(
        `INSERT INTO public.job_role_tags
          (job_id, title_clean, rule_status, rule_role_id, rules_version, role_id, match_source)
         VALUES ($1, lower($3), 'matched', $2, 'fixture', $2, 'rule')
         ON CONFLICT (job_id) DO NOTHING`,
        [jobId, spec.roleId, spec.title],
      );
    }

    for (const [idx, loc] of locs.entries()) {
      await client.query(
        `INSERT INTO public.job_effective_locations
          (job_id, ordinal, original_location, city, state_or_region, country, country_code, location_type, normalization_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          jobId,
          idx,
          loc.original_location,
          loc.city,
          loc.state_or_region,
          loc.country,
          loc.country_code,
          loc.location_type,
          loc.normalization_status,
        ],
      );
    }

    for (const dept of spec.departments ?? ["Product"]) {
      await client.query(
        `INSERT INTO public.job_departments (job_id, kind, original_names, normalized_name)
         VALUES ($1, 'department', ARRAY[$2::text], $2)`,
        [jobId, dept],
      );
    }

    for (const sr of salaryRanges) {
      await client.query(
        `INSERT INTO public.job_salary_ranges
          (job_id, original_value, currency, period, minimum_amount, maximum_amount, compensation_type)
         VALUES ($1, $2, $3, $4, $5, $6, 'base')`,
        [
          jobId,
          sr.original_value,
          sr.currency,
          sr.period,
          sr.minimum_amount,
          sr.maximum_amount,
        ],
      );
    }

    if (spec.blockingIssue) {
      await client.query(
        `INSERT INTO public.job_review_issues (job_id, issue_key, severity, message, signature, status)
         VALUES ($1, 'invalid_location', 'blocking', 'Needs admin review', 'sig-blocking', 'open')`,
        [jobId],
      );
    }

    await client.query("COMMIT");
    return jobId;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

try {
  await db.initialise();
  await db.start();

  adminPool = new Pool({
    host: "127.0.0.1",
    port,
    user: "postgres",
    password: dbPassword,
    database: "postgres",
  });
  await migrate(adminPool);
  await migrate(adminPool);
  const { rows: migRows } = await adminPool.query(
    `SELECT version FROM directapply_auth.schema_migrations WHERE version = 'customer_search_v1'`,
  );
  assert.equal(
    migRows.length,
    1,
    "customer_search_v1 migration must be applied idempotently",
  );

  serverPool = new Pool({
    host: "127.0.0.1",
    port,
    user: "postgres",
    password: dbPassword,
    database: "postgres",
    options: "-c role=directapply_server",
  });

  const adminUser = await createUser(
    adminPool,
    "admin@directapply.test",
    "Admin User",
    "admin",
  );
  await seedTaxonomy(adminPool, adminUser.id);

  async function createCompany(name, slug, status = "active") {
    const c = await adminPool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SELECT set_config('directapply.actor_id', $1, true)", [
        adminUser.id,
      ]);
      const id = randomUUID();
      await c.query(
        `INSERT INTO public.companies (id, name, slug, website_url, careers_url, headquarters_country, status, created_by)
         VALUES ($1, $2, $3, $4, $5, 'United States', $6, $7)`,
        [
          id,
          name,
          slug,
          `https://${slug}.example`,
          `https://${slug}.example/careers`,
          status,
          adminUser.id,
        ],
      );
      await c.query("COMMIT");
      return id;
    } finally {
      c.release();
    }
  }

  const cloudflareId = await createCompany(
    "Cloudflare",
    "cloudflare",
    "active",
  );
  const spotifyId = await createCompany("Spotify", "spotify", "active");
  const notionId = await createCompany("Notion", "notion", "active");
  const stripeId = await createCompany("Stripe", "stripe", "active");
  const inactiveCoId = await createCompany(
    "ClosedCorp",
    "closedcorp",
    "inactive",
  );

  async function createBoard(companyId, boardName, provider, slug) {
    const c = await adminPool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SELECT set_config('directapply.actor_id', $1, true)", [
        adminUser.id,
      ]);
      const id = randomUUID();
      const urls =
        provider === "greenhouse"
          ? [
              `https://boards.greenhouse.io/${slug}`,
              `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`,
            ]
          : provider === "lever"
            ? [
                `https://jobs.lever.co/${slug}`,
                `https://api.lever.co/v0/postings/${slug}?mode=json`,
              ]
            : [
                `https://jobs.ashbyhq.com/${slug}`,
                `https://api.ashbyhq.com/posting-api/job-board/${slug}`,
              ];
      await c.query(
        `INSERT INTO public.company_boards
          (id, company_id, board_name, provider, board_identifier, api_region, board_url, api_url, is_enabled, created_by)
         VALUES ($1, $2, $3, $4, $5, 'global', $6, $7, true, $8)`,
        [
          id,
          companyId,
          boardName,
          provider,
          slug,
          urls[0],
          urls[1],
          adminUser.id,
        ],
      );
      await c.query("COMMIT");
      return id;
    } finally {
      c.release();
    }
  }

  const notionBoard = await createBoard(
    notionId,
    "Notion Ashby",
    "ashby",
    "notion",
  );
  const spotifyBoard = await createBoard(
    spotifyId,
    "Spotify Lever",
    "lever",
    "spotify",
  );
  const cloudflareBoard = await createBoard(
    cloudflareId,
    "Cloudflare Greenhouse",
    "greenhouse",
    "cloudflare",
  );
  const stripeBoard = await createBoard(
    stripeId,
    "Stripe Greenhouse",
    "greenhouse",
    "stripe",
  );
  const boardByCompany = new Map([
    [notionId, notionBoard],
    [spotifyId, spotifyBoard],
    [cloudflareId, cloudflareBoard],
    [stripeId, stripeBoard],
  ]);

  const insertBoardJob = (spec) =>
    insertJob(adminPool, adminUser.id, {
      ...spec,
      boardId: boardByCompany.get(spec.companyId) ?? null,
    });

  // --- Eligible Fixtures (11 total) ---
  const jProdDesGlobal = await insertBoardJob({
    companyId: notionId,
    provider: "ashby",
    title: "Product Designer",
    roleId: "product-designer",
    categoryId: "design",
    roleFamily: "Design",
    workplace: "remote",
    remoteElig: "worldwide",
    employment: "full_time",
    seniority: "mid",
    discoveredHoursAgo: 1,
    salary: { min: 140000, max: 175000, currency: "USD", period: "annual" },
  });

  const jProdDesBlr = await insertBoardJob({
    companyId: stripeId,
    provider: "greenhouse",
    title: "Senior Product Designer",
    roleId: "product-designer",
    categoryId: "design",
    roleFamily: "Design",
    workplace: "hybrid",
    locations: [{ city: "Bengaluru", country_code: "IN", country: "India" }],
    employment: "full_time",
    seniority: "mid",
    discoveredHoursAgo: 3,
    salary: { min: 4500000, max: 6000000, currency: "INR", period: "annual" },
  });

  const jProdDesUsOnly = await insertBoardJob({
    companyId: stripeId,
    provider: "greenhouse",
    title: "Product Designer",
    roleId: "product-designer",
    categoryId: "design",
    roleFamily: "Design",
    workplace: "remote",
    remoteElig: "country_restricted",
    remoteCountries: ["US"],
    locations: [
      { city: "San Francisco", country_code: "US", country: "United States" },
    ],
    employment: "full_time",
    seniority: "mid",
    discoveredHoursAgo: 2,
  });

  const jProdDesUnknownRemote = await insertBoardJob({
    companyId: spotifyId,
    provider: "lever",
    title: "UX Designer",
    roleId: "ux-designer",
    categoryId: "design",
    roleFamily: "Design",
    workplace: "remote",
    remoteElig: "unknown",
    employment: "full_time",
    seniority: "mid",
    discoveredHoursAgo: 4,
  });

  const jSweBerlinEurope = await insertBoardJob({
    companyId: spotifyId,
    provider: "lever",
    title: "Senior Software Engineer",
    roleId: "software-engineer",
    categoryId: "engineering",
    roleFamily: "SWE",
    workplace: "remote",
    remoteElig: "region_restricted",
    remoteRegions: ["Europe"],
    locations: [
      { city: "Berlin", country_code: "DE", country: "Germany" },
      { city: "London", country_code: "GB", country: "United Kingdom" },
    ],
    employment: "full_time",
    seniority: "senior",
    discoveredHoursAgo: 5,
    salary: { min: 110000, max: 135000, currency: "EUR", period: "annual" },
  });

  const jFrontendReact = await insertBoardJob({
    companyId: cloudflareId,
    provider: "greenhouse",
    title: "Frontend Developer",
    roleId: "frontend-developer",
    categoryId: "engineering",
    roleFamily: "Frontend",
    workplace: "hybrid",
    locations: [
      { city: "London", country_code: "GB", country: "United Kingdom" },
    ],
    employment: "contract",
    seniority: "senior",
    discoveredHoursAgo: 6,
    salary: { min: 95, max: 115, currency: "USD", period: "hourly" },
  });

  const jBackend = await insertBoardJob({
    companyId: cloudflareId,
    provider: "greenhouse",
    title: "Backend Engineer",
    roleId: "backend-engineer",
    categoryId: "engineering",
    roleFamily: "Backend",
    workplace: "onsite",
    locations: [
      { city: "Austin", country_code: "US", country: "United States" },
    ],
    employment: "full_time",
    seniority: "senior",
    discoveredHoursAgo: 8,
    salary: { min: 185000, max: 220000, currency: "USD", period: "annual" },
  });

  const jDataAnalyst = await insertBoardJob({
    companyId: stripeId,
    provider: "greenhouse",
    title: "Data Analyst",
    roleId: "data-analyst",
    categoryId: "data",
    roleFamily: "Analytics",
    workplace: "hybrid",
    locations: [
      { city: "New York", country_code: "US", country: "United States" },
    ],
    employment: "full_time",
    seniority: "mid",
    discoveredHoursAgo: 9,
  });

  const jProductManager = await insertBoardJob({
    companyId: notionId,
    provider: "ashby",
    title: "Product Manager",
    roleId: "product-manager",
    categoryId: "product",
    roleFamily: "PM",
    workplace: "onsite",
    locations: [
      { city: "San Francisco", country_code: "US", country: "United States" },
    ],
    employment: "full_time",
    seniority: "senior",
    discoveredHoursAgo: 10,
  });

  const jPmm = await insertBoardJob({
    companyId: notionId,
    provider: "ashby",
    title: "Product Marketing Manager",
    roleId: "product-marketing-manager",
    categoryId: "marketing",
    roleFamily: "Growth",
    workplace: "hybrid",
    locations: [
      { city: "San Francisco", country_code: "US", country: "United States" },
    ],
    employment: "full_time",
    seniority: "mid",
    discoveredHoursAgo: 11,
  });

  const jMarketingMgr = await insertBoardJob({
    companyId: spotifyId,
    provider: "lever",
    title: "Marketing Manager",
    roleId: "marketing-manager",
    categoryId: "marketing",
    roleFamily: "Growth",
    workplace: "onsite",
    locations: [{ city: "Stockholm", country_code: "SE", country: "Sweden" }],
    employment: "full_time",
    seniority: "mid",
    discoveredHoursAgo: 12,
  });

  // --- Ineligible Fixtures (Must NEVER leak into customer outputs) ---
  const jInactiveCo = await insertBoardJob({
    companyId: inactiveCoId,
    title: "Product Designer",
    roleId: "product-designer",
    categoryId: "design",
  });
  const jClosedSource = await insertBoardJob({
    companyId: stripeId,
    title: "Product Designer Closed",
    roleId: "product-designer",
    categoryId: "design",
    isSourceActive: false,
  });
  const jDraft = await insertBoardJob({
    companyId: stripeId,
    title: "Product Designer Draft",
    roleId: "product-designer",
    categoryId: "design",
    visibilityStatus: "draft",
  });
  const jHidden = await insertBoardJob({
    companyId: stripeId,
    title: "Product Designer Hidden",
    roleId: "product-designer",
    categoryId: "design",
    visibilityStatus: "hidden",
  });
  const jInvalidPub = await insertBoardJob({
    companyId: stripeId,
    title: "Product Designer Invalid",
    roleId: "product-designer",
    categoryId: "design",
    publicationValid: false,
  });
  const jBadUrl = await insertBoardJob({
    companyId: stripeId,
    title: "Product Designer BadURL",
    roleId: "product-designer",
    categoryId: "design",
    effectiveApplyUrl: "javascript:alert(1)",
  });
  const jBlockedIssue = await insertBoardJob({
    companyId: stripeId,
    title: "Product Designer BlockedIssue",
    roleId: "product-designer",
    categoryId: "design",
    blockingIssue: true,
  });
  const jSuppressedDup = await insertBoardJob({
    companyId: stripeId,
    title: "Product Designer Duplicate",
    roleId: "product-designer",
    categoryId: "design",
    duplicateStatus: "suppressed",
    canonicalJobId: jProdDesGlobal,
  });
  const jAdminBlocked = await insertBoardJob({
    companyId: stripeId,
    title: "Product Designer AdminBlocked",
    roleId: "product-designer",
    categoryId: "design",
    adminBlocked: true,
  });

  const ineligibleIds = new Set([
    jInactiveCo,
    jClosedSource,
    jDraft,
    jHidden,
    jInvalidPub,
    jBadUrl,
    jBlockedIssue,
    jSuppressedDup,
    jAdminBlocked,
  ]);

  // 1. Strict eligibility + DTO allowlist
  const allEligible = await searchPublicJobs(
    serverPool,
    parseCustomerSearchParams(new URLSearchParams({ limit: "50" })),
  );
  assert.equal(allEligible.total, 11);
  for (const item of allEligible.items) {
    assert.equal(ineligibleIds.has(item.id), false);
    assertNoAdminKeys(item);
  }

  // 2. Search queries & relevance ranking
  const queriesToVerify = [
    ["Product Designer", jProdDesGlobal],
    ["UX Designer", jProdDesUnknownRemote],
    ["UI UX Designer", null],
    ["Software Engineer", jSweBerlinEurope],
    ["Frontend Developer", jFrontendReact],
    ["Backend Engineer", jBackend],
    ["React Developer", jFrontendReact],
    ["Data Analyst", jDataAnalyst],
    ["Product Manager", jProductManager],
    ["Product Marketing Manager", jPmm],
    ["Marketing Manager", jMarketingMgr],
    ["Cloudflare", null],
    ["Spotify", null],
    ["Notion", null],
    ["Sr Product Designer", jProdDesBlr],
    ["Prodcut Desiger", null],
  ];
  for (const [q, expectedTopId] of queriesToVerify) {
    const res = await searchPublicJobs(
      serverPool,
      parseCustomerSearchParams(new URLSearchParams({ q, sort: "relevance" })),
    );
    assert(res.total >= 1, `Expected results for query "${q}"`);
    if (expectedTopId) {
      assert.equal(
        res.items[0].id,
        expectedTopId,
        `Expected top hit for "${q}"`,
      );
    }
  }
  const pmmSearch = await searchPublicJobs(
    serverPool,
    parseCustomerSearchParams(
      new URLSearchParams({
        q: "Product Marketing Manager",
        sort: "relevance",
      }),
    ),
  );
  assert.equal(pmmSearch.items[0].id, jPmm);
  assert.equal(
    pmmSearch.items.some((x) => x.id === jProductManager),
    false,
  );

  // 3. Multi-location dedup, salary currency isolation, US remote vs IN filter, cursor pagination
  const europeMultiLoc = await searchPublicJobs(
    serverPool,
    parseCustomerSearchParams(new URLSearchParams({ country: "DE,GB" })),
  );
  assert.equal(
    europeMultiLoc.items.filter((x) => x.id === jSweBerlinEurope).length,
    1,
    "Multi-location job must not duplicate",
  );

  const indiaSearch = await searchPublicJobs(
    serverPool,
    parseCustomerSearchParams(
      new URLSearchParams({ country: "IN", workplace: "remote" }),
    ),
  );
  assert.equal(
    indiaSearch.items.some((x) => x.id === jProdDesUsOnly),
    false,
    "US-only remote must be excluded when filtering for IN",
  );
  assert.equal(
    indiaSearch.items.some((x) => x.id === jProdDesGlobal),
    true,
    "Worldwide remote included when filtering for IN",
  );

  const salaryUsdAnnual = await searchPublicJobs(
    serverPool,
    parseCustomerSearchParams(
      new URLSearchParams({
        salary_min: "150000",
        salary_currency: "USD",
        salary_period: "annual",
      }),
    ),
  );
  assert.equal(
    salaryUsdAnnual.items.some((x) => x.id === jBackend),
    true,
  );
  assert.equal(
    salaryUsdAnnual.items.some((x) => x.id === jFrontendReact),
    false,
  );
  assert.equal(
    salaryUsdAnnual.items.some((x) => x.id === jSweBerlinEurope),
    false,
  );

  const collectedIds = [];
  let cursor = null;
  do {
    const params = new URLSearchParams({ limit: "4", sort: "company" });
    if (cursor) params.set("cursor", cursor);
    const page = await searchPublicJobs(
      serverPool,
      parseCustomerSearchParams(params),
    );
    collectedIds.push(...page.items.map((x) => x.id));
    cursor = page.next_cursor;
  } while (cursor);
  assert.equal(collectedIds.length, 11);
  assert.equal(new Set(collectedIds).size, 11);

  // 4. Facets, Suggestions, Public Service validation & security
  const facets = await getPublicFilterFacets(serverPool);
  assert.equal(facets.total_eligible_jobs, 11);
  assert(facets.categories.some((c) => c.value === "design" && c.count >= 1));

  const suggestions = await getPublicSuggestions(serverPool, "React");
  assert(suggestions.some((s) => s.label.includes("React Developer")));

  const publicApi = createPublicJobsService(serverPool);
  assert.equal(
    (
      await publicApi(
        new Request("https://local.test/api/jobs", { method: "POST" }),
        "/api/jobs",
      )
    ).status,
    405,
  );
  assert.equal(
    (
      await publicApi(
        new Request("https://local.test/api/jobs?country=INVALID"),
        "/api/jobs",
      )
    ).status,
    400,
  );
  const sqli = await publicApi(
    new Request(
      "https://local.test/api/jobs?q=" + encodeURIComponent("' OR 1=1 --"),
    ),
    "/api/jobs",
  );
  assert.equal(sqli.status, 200);
  assert.equal((await sqli.json()).total, 0);

  // 5. Personas A-C + geographic safety + broader matches + preference reactivity + admin hide/restore
  const repo = createCustomerRepository(serverPool);
  const personaA = await createUser(
    adminPool,
    "persona-a@test.dev",
    "Persona A",
  );
  await repo.completeOnboarding(
    {
      id: personaA.id,
      email: personaA.email,
      name: personaA.name,
      role: "user",
    },
    {
      experience_level: "mid",
      open_to_any_role: false,
      roles: [{ normalized_role_id: "product-designer" }],
      open_to_any_location: false,
      locations: [
        {
          location_type: "city",
          country_code: "IN",
          country_name: "India",
          city: "Bengaluru",
        },
      ],
      workplace_types: ["remote", "hybrid"],
      employment_types: ["full_time"],
    },
  );
  const recA = await getPersonalizedRecommendations(serverPool, {
    id: personaA.id,
    email: personaA.email,
    name: personaA.name,
    role: "user",
  });
  assert.equal(recA.mode, "personalized");
  assert.equal(
    recA.exact_matches.some((x) => x.id === jProdDesGlobal),
    true,
  );
  assert.equal(
    recA.exact_matches.some((x) => x.id === jProdDesBlr),
    true,
  );
  assert.equal(
    recA.exact_matches.some((x) => x.id === jProdDesUsOnly) ||
      recA.broader_matches.some((x) => x.id === jProdDesUsOnly),
    false,
    "US-only remote must never match Persona A in India",
  );
  assert.equal(
    recA.broader_matches.some((x) => x.id === jProdDesUnknownRemote),
    true,
    "Unknown remote location must live separately in broader_matches",
  );

  await repo.updatePreferences(
    {
      id: personaA.id,
      email: personaA.email,
      name: personaA.name,
      role: "user",
    },
    {
      experience_level: "senior",
      open_to_any_role: false,
      roles: [{ normalized_role_id: "software-engineer" }],
      open_to_any_location: false,
      locations: [
        {
          location_type: "country",
          country_code: "DE",
          country_name: "Germany",
        },
      ],
      workplace_types: ["remote"],
      employment_types: ["full_time"],
    },
  );
  const recAUpdated = await getPersonalizedRecommendations(serverPool, {
    id: personaA.id,
    email: personaA.email,
    name: personaA.name,
    role: "user",
  });
  assert.equal(
    recAUpdated.exact_matches.some((x) => x.id === jSweBerlinEurope),
    true,
    "Updated preferences immediately match Germany/Europe Software Engineer",
  );

  async function asAdminTx(fn) {
    const c = await adminPool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SELECT set_config('directapply.actor_id', $1, true)", [
        adminUser.id,
      ]);
      await c.query(
        "SELECT set_config('directapply.job_operation', 'admin', true)",
      );
      const res = await fn(c);
      await c.query("COMMIT");
      return res;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  }

  // Admin hide & restore
  await asAdminTx((c) =>
    c.query(
      `UPDATE public.jobs SET visibility_status = 'hidden' WHERE id = $1`,
      [jSweBerlinEurope],
    ),
  );
  invalidatePublicDiscoveryCache();
  const afterHide = await getPersonalizedRecommendations(serverPool, {
    id: personaA.id,
    email: personaA.email,
    name: personaA.name,
    role: "user",
  });
  assert.equal(
    afterHide.exact_matches.some((x) => x.id === jSweBerlinEurope),
    false,
  );
  await asAdminTx((c) =>
    c.query(
      `UPDATE public.jobs SET visibility_status = 'published' WHERE id = $1`,
      [jSweBerlinEurope],
    ),
  );
  invalidatePublicDiscoveryCache();

  const cfgBefore = await loadCustomerMatchingConfig(serverPool);
  assert.equal(cfgBefore.weights.role_weight, 40);

  // Personas B, C, D checks
  const personaB = await createUser(
    adminPool,
    "persona-b@test.dev",
    "Persona B",
  );
  await repo.completeOnboarding(
    {
      id: personaB.id,
      email: personaB.email,
      name: personaB.name,
      role: "user",
    },
    {
      experience_level: "senior",
      open_to_any_role: false,
      roles: [{ normalized_role_id: "software-engineer" }],
      open_to_any_location: false,
      locations: [
        {
          location_type: "country",
          country_code: "GB",
          country_name: "United Kingdom",
        },
      ],
      workplace_types: ["remote"],
      employment_types: ["full_time"],
    },
  );
  const recB = await getPersonalizedRecommendations(serverPool, {
    id: personaB.id,
    email: personaB.email,
    name: personaB.name,
    role: "user",
  });
  assert.equal(
    recB.exact_matches.some((x) => x.id === jSweBerlinEurope),
    true,
    "GB customer matches Europe regional remote Senior Software Engineer",
  );

  const personaC = await createUser(
    adminPool,
    "persona-c@test.dev",
    "Persona C",
  );
  await repo.completeOnboarding(
    {
      id: personaC.id,
      email: personaC.email,
      name: personaC.name,
      role: "user",
    },
    {
      experience_level: "senior",
      open_to_any_role: true,
      roles: [],
      open_to_any_location: true,
      locations: [],
      workplace_types: ["flexible"],
      employment_types: ["no_preference"],
    },
  );
  const recC = await getPersonalizedRecommendations(serverPool, {
    id: personaC.id,
    email: personaC.email,
    name: personaC.name,
    role: "user",
  });
  assert.equal(recC.mode, "personalized");
  assert.equal(recC.exact_matches.length, 11);

  const personaD = await createUser(
    adminPool,
    "persona-d@test.dev",
    "Persona D",
  );
  await repo.completeOnboarding(
    {
      id: personaD.id,
      email: personaD.email,
      name: personaD.name,
      role: "user",
    },
    {
      experience_level: "senior",
      open_to_any_role: false,
      roles: [{ normalized_role_id: "frontend-developer" }],
      open_to_any_location: true,
      locations: [],
      workplace_types: ["hybrid"],
      employment_types: ["contract"],
    },
  );
  const recD = await getPersonalizedRecommendations(serverPool, {
    id: personaD.id,
    email: personaD.email,
    name: personaD.name,
    role: "user",
  });
  assert.equal(recD.exact_matches[0]?.id, jFrontendReact);

  // 6. Scale Benchmarks & EXPLAIN ANALYZE at 1,000 -> 10,000 -> 50,000 -> 100,000 jobs
  const checkpoints = [1000, 10000, 50000, 100000];
  const benchmarks = [];
  let insertedScale = 11;

  async function measure(fn) {
    const start = performance.now();
    await fn();
    return Number((performance.now() - start).toFixed(2));
  }

  for (const target of checkpoints) {
    const needed = target - insertedScale;
    if (needed > 0) {
      await asAdminTx((c) =>
        c.query(
          `
        WITH gen AS (
          SELECT
            gen_random_uuid() AS id,
            gs AS n,
            (ARRAY[$1::uuid, $2::uuid, $3::uuid, $4::uuid])[1 + (gs % 4)] AS company_id,
            (ARRAY['Product Designer', 'Software Engineer', 'Frontend Developer', 'Backend Engineer', 'Product Manager', 'Data Analyst'])[1 + (gs % 6)] AS title,
            (ARRAY['product-designer', 'software-engineer', 'frontend-developer', 'backend-engineer', 'product-manager', 'data-analyst'])[1 + (gs % 6)] AS role_id,
            (ARRAY['design', 'engineering', 'engineering', 'engineering', 'product', 'data'])[1 + (gs % 6)] AS cat_id,
            (ARRAY['remote', 'hybrid', 'onsite'])[1 + (gs % 3)] AS wp
          FROM generate_series(1, $5) AS gs
        ),
        ins_jobs AS (
          INSERT INTO public.jobs (
            id, company_id, source_provider, external_job_id,
            title_original, title_normalized, normalized_role_id, job_category_id,
            seniority_level, workplace_type, remote_eligibility,
            employment_type, contract_type, working_hours_type, salary_period,
            source_job_url, apply_url, source_status,
            first_seen_at, last_seen_at, last_source_observed_at,
            visibility_status, published_at, effective_publication_valid,
            duplicate_suppressed, admin_blocked,
            source_published_at, normalization_version, normalization_status,
            normalization_warnings, matched_rule_ids, field_provenance, missing_fields, invalid_fields, data_quality_score,
            source_content_hash, normalized_content_hash, locations_hash, departments_hash, salary_hash
          )
          SELECT
            id, company_id, 'manual', NULL,
            title, title, role_id, cat_id,
            'mid', wp, CASE WHEN wp = 'remote' THEN 'worldwide' ELSE 'unknown' END,
            'full_time', 'permanent', 'full_time', 'unknown',
            'https://careers.example.test/jobs/' || id::text,
            'https://careers.example.test/jobs/' || id::text,
            'active',
            NOW() - (n || ' minutes')::interval, NOW(), NOW(),
            'published', NOW() - (n || ' minutes')::interval, true,
            false, false,
            NOW() - (n || ' minutes')::interval, 'v1', 'normalized',
            '[]'::jsonb, ARRAY[]::text[], '{}'::jsonb, ARRAY[]::text[], ARRAY[]::text[], 95,
            encode(sha256(('s-' || id::text)::bytea), 'hex'),
            encode(sha256(('n-' || id::text)::bytea), 'hex'),
            encode(sha256('loc'::bytea), 'hex'),
            encode(sha256('dept'::bytea), 'hex'),
            encode(sha256('sal'::bytea), 'hex')
          FROM gen
          RETURNING id, title_original, workplace_type, normalized_role_id, job_category_id
        ),
        ins_eff AS (
          INSERT INTO public.job_effective_values (
            job_id, title_normalized, normalized_role_id, job_category_id,
            seniority_level, workplace_type, employment_type, contract_type,
            remote_eligibility, data_quality_score, normalization_status,
            has_overrides, override_conflicts, needs_review, data
          )
          SELECT
            id, title_original, normalized_role_id, job_category_id,
            'mid', workplace_type, 'full_time', 'permanent',
            CASE WHEN workplace_type = 'remote' THEN 'worldwide' ELSE 'unknown' END,
            95, 'normalized', false, 0, false,
            jsonb_build_object(
              'title_normalized', title_original,
              'apply_url', 'https://careers.example.test/jobs/' || id::text,
              'description_text', title_original || ' role at scale',
              'departments_normalized', jsonb_build_array('Product'),
              'locations', CASE WHEN workplace_type = 'remote' THEN '[]'::jsonb ELSE jsonb_build_array(jsonb_build_object('original_location', 'Berlin, DE', 'city', 'Berlin', 'country', 'Germany', 'country_code', 'DE', 'location_type', 'city', 'normalization_status', 'normalized')) END,
              'workplace_type', workplace_type,
              'employment_type', 'full_time',
              'seniority_level', 'mid',
              'normalized_role_id', normalized_role_id,
              'job_category_id', job_category_id,
              'salary_ranges', '[]'::jsonb
            )
          FROM ins_jobs
        ),
        ins_tags AS (
          INSERT INTO public.job_role_tags (job_id, title_clean, rule_status, rule_role_id, rules_version, role_id, match_source)
          SELECT id, lower(title_original), 'matched', normalized_role_id, 'fixture', normalized_role_id, 'rule'
          FROM ins_jobs WHERE normalized_role_id IS NOT NULL
        )
        INSERT INTO public.job_effective_locations (job_id, ordinal, original_location, city, country, country_code, location_type, normalization_status)
        SELECT id, 0, 'Berlin, DE', 'Berlin', 'Germany', 'DE', 'city', 'normalized'
        FROM ins_jobs WHERE workplace_type <> 'remote';
        `,
          [cloudflareId, spotifyId, notionId, stripeId, needed],
        ),
      );
      insertedScale = target;
      await adminPool.query(
        "ANALYZE public.jobs; ANALYZE public.job_effective_values; ANALYZE public.job_effective_locations;",
      );
    }

    invalidatePublicDiscoveryCache();
    const tKeyword = await measure(() =>
      searchPublicJobs(
        serverPool,
        parseCustomerSearchParams(
          new URLSearchParams({ q: "Product Designer", limit: "20" }),
        ),
      ),
    );
    const tFiltered = await measure(() =>
      searchPublicJobs(
        serverPool,
        parseCustomerSearchParams(
          new URLSearchParams({
            category: "engineering",
            workplace: "remote",
            limit: "20",
          }),
        ),
      ),
    );
    const tRecent = await measure(() =>
      searchPublicJobs(
        serverPool,
        parseCustomerSearchParams(
          new URLSearchParams({ sort: "discovered", limit: "20" }),
        ),
      ),
    );
    const tPersonalized = await measure(() =>
      getPersonalizedRecommendations(serverPool, {
        id: personaA.id,
        email: personaA.email,
        name: personaA.name,
        role: "user",
      }),
    );
    const tFacetsCold = await measure(() => getPublicFilterFacets(serverPool));
    const tSuggestions = await measure(() =>
      getPublicSuggestions(serverPool, "Product"),
    );

    const explainRecent = await serverPool.query(
      `EXPLAIN (ANALYZE, FORMAT JSON)
       SELECT j.id
       FROM public.jobs j
       JOIN public.companies c ON c.id = j.company_id
       JOIN public.job_effective_values e ON e.job_id = j.id
       WHERE j.is_customer_eligible = true AND c.status = 'active'
       ORDER BY j.first_seen_at DESC, j.id DESC
       LIMIT 20`,
    );

    benchmarks.push({
      jobs: target,
      keyword_ms: tKeyword,
      filtered_ms: tFiltered,
      recent_ms: tRecent,
      personalized_ms: tPersonalized,
      facets_cold_ms: tFacetsCold,
      suggestions_ms: tSuggestions,
      explain_recent_exec_ms: Number(
        explainRecent.rows[0]["QUERY PLAN"][0]["Execution Time"].toFixed(2),
      ),
    });
  }

  console.log(
    JSON.stringify(
      {
        status: "PASS",
        eligible_fixture_count: 11,
        ineligible_fixture_count: ineligibleIds.size,
        queries_verified: queriesToVerify.length,
        benchmarks,
      },
      null,
      2,
    ),
  );
} finally {
  if (serverPool) await serverPool.end();
  if (adminPool) await adminPool.end();
  await db.stop();
  await rm(root, { recursive: true, force: true });
}
