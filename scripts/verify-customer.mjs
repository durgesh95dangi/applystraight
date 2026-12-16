import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { createCustomerRepository } from "../server/customer/repository.ts";
import { createCustomerService } from "../server/customer/service.ts";
import {
  CustomerError,
  sanitizeCustomerRedirect,
  validatePreferencesUpdate,
  validateProfileUpdate,
} from "../src/shared/customer.ts";

const root = await mkdtemp(join(tmpdir(), "directapply-customer-verify-"));
const dbPassword = randomBytes(24).toString("hex");
const port = 55439;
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

async function createVerifiedUser(pool, email, name, role = "user") {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO directapply_auth."user"
      (id, name, email, "emailVerified", role, "createdAt", "updatedAt")
     VALUES ($1, $2, $3, true, $4, NOW(), NOW())`,
    [id, name, email, role],
  );
  return id;
}

async function seedTaxonomyAndJobs(pool, adminId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('directapply.actor_id', $1, true)", [
      adminId,
    ]);

    let {
      rows: [cat],
    } = await client.query(
      `SELECT id FROM public.job_categories WHERE is_enabled = true ORDER BY display_order ASC LIMIT 1`,
    );
    let categoryId = cat?.id;
    if (!categoryId) {
      const inserted = await client.query(
        `INSERT INTO public.job_categories
          (id, slug, name, display_order, created_by)
         VALUES ('design', 'design', 'Design & UX', 1, $1)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [adminId],
      );
      categoryId = inserted.rows[0].id;
    }

    let {
      rows: [role1],
    } = await client.query(
      `SELECT id, category_id FROM public.job_roles
       WHERE lower(name) = 'product designer' AND is_enabled = true
       LIMIT 1`,
    );
    if (!role1) {
      const inserted = await client.query(
        `INSERT INTO public.job_roles
          (id, category_id, role_family, slug, name, is_enabled, onboarding_enabled, created_by)
         VALUES ('product-designer', $1, 'Product Design', 'product-designer', 'Product Designer', true, true, $2)
         ON CONFLICT (id) DO UPDATE SET is_enabled = true, onboarding_enabled = true
         RETURNING id, category_id`,
        [categoryId, adminId],
      );
      role1 = inserted.rows[0];
    }

    let {
      rows: [role2],
    } = await client.query(
      `SELECT id, category_id FROM public.job_roles
       WHERE lower(name) = 'ux designer' AND is_enabled = true
       LIMIT 1`,
    );
    if (!role2) {
      const inserted = await client.query(
        `INSERT INTO public.job_roles
          (id, category_id, role_family, slug, name, is_enabled, onboarding_enabled, created_by)
         VALUES ('ux-designer', $1, 'UX Design', 'ux-designer', 'UX Designer', true, true, $2)
         ON CONFLICT (id) DO UPDATE SET is_enabled = true, onboarding_enabled = true
         RETURNING id, category_id`,
        [categoryId, adminId],
      );
      role2 = inserted.rows[0];
    }

    await client.query(
      `INSERT INTO public.job_roles
        (id, category_id, role_family, slug, name, is_enabled, onboarding_enabled, created_by)
       VALUES ('inactive-role-verify', $1, 'Other', 'inactive-role-verify', 'Inactive Role Verify', false, false, $2)
       ON CONFLICT (id) DO UPDATE SET is_enabled = false, onboarding_enabled = false`,
      [role1.category_id, adminId],
    );
    categoryId = role1.category_id;

    const {
      rows: [compPublic],
    } = await client.query(
      `INSERT INTO public.companies
        (name, slug, website_url, careers_url, headquarters_country, status, internal_notes, created_by)
       VALUES ('Acme Design Co', 'acme-design', 'https://acme.example', 'https://acme.example/careers', 'United States', 'active', 'ADMIN_ONLY_COMPANY_NOTE', $1)
       RETURNING id`,
      [adminId],
    );
    const {
      rows: [compInactive],
    } = await client.query(
      `INSERT INTO public.companies
        (name, slug, website_url, careers_url, headquarters_country, status, created_by)
       VALUES ('Stealth Inactive Co', 'stealth-inactive', 'https://inactive.example', 'https://inactive.example/careers', 'United States', 'inactive', $1)
       RETURNING id`,
      [adminId],
    );

    const {
      rows: [boardPublic],
    } = await client.query(
      `INSERT INTO public.company_boards
        (company_id, board_name, provider, board_identifier, api_region, board_url, api_url, is_enabled, created_by)
       VALUES (
         $1,
         'Acme Greenhouse',
         'greenhouse',
         'acmedesign',
         'global',
         'https://boards.greenhouse.io/acmedesign',
         'https://boards-api.greenhouse.io/v1/boards/acmedesign/jobs',
         true,
         $2
       )
       RETURNING id`,
      [compPublic.id, adminId],
    );
    const {
      rows: [boardInactive],
    } = await client.query(
      `INSERT INTO public.company_boards
        (company_id, board_name, provider, board_identifier, api_region, board_url, api_url, is_enabled, created_by)
       VALUES (
         $1,
         'Inactive Lever',
         'lever',
         'stealthinactive',
         'global',
         'https://jobs.lever.co/stealthinactive',
         'https://api.lever.co/v0/postings/stealthinactive?mode=json',
         true,
         $2
       )
       RETURNING id`,
      [compInactive.id, adminId],
    );

    const {
      rows: [runPublic],
    } = await client.query(
      `INSERT INTO public.job_ingestion_runs
        (company_id, board_id, source_provider, triggered_by, trigger_type, status, completed_at, snapshot_complete)
       VALUES ($1, $2, 'greenhouse', $3, 'manual', 'completed', clock_timestamp(), true)
       RETURNING id`,
      [compPublic.id, boardPublic.id, adminId],
    );
    const {
      rows: [runInactive],
    } = await client.query(
      `INSERT INTO public.job_ingestion_runs
        (company_id, board_id, source_provider, triggered_by, trigger_type, status, completed_at, snapshot_complete)
       VALUES ($1, $2, 'lever', $3, 'manual', 'completed', clock_timestamp(), true)
       RETURNING id`,
      [compInactive.id, boardInactive.id, adminId],
    );

    const sha = (v) => createHash("sha256").update(v).digest("hex");
    const { rows: insertedJobs } = await client.query(
      `INSERT INTO public.jobs (
        company_id, board_id, source_provider, external_job_id,
        title_original, title_normalized, normalized_role_id, job_category_id,
        seniority_level, workplace_type, remote_eligibility,
        employment_type, contract_type, working_hours_type, salary_period,
        source_job_url, apply_url, source_status,
        first_seen_at, last_seen_at, last_source_observed_at,
        visibility_status, published_at, effective_publication_valid,
        admin_blocked, internal_notes,
        normalization_version, normalization_status, normalization_warnings,
        matched_rule_ids, field_provenance, missing_fields, invalid_fields,
        data_quality_score, source_content_hash, normalized_content_hash,
        locations_hash, departments_hash, salary_hash, last_ingestion_run_id
      ) VALUES
      (
        $1, $3, 'greenhouse', 'gh-visible-1',
        'Senior Product Designer', 'Senior Product Designer', $5, $6,
        'senior', 'remote', 'worldwide',
        'full_time', 'permanent', 'full_time', 'unknown',
        'https://acme.example/jobs/1', 'https://acme.example/jobs/1/apply', 'active',
        NOW(), NOW(), NOW(),
        'published', NOW(), true,
        false, 'CONFIDENTIAL_ADMIN_NOTE',
        'v1', 'normalized', '[]'::jsonb,
        ARRAY[]::text[], '{}'::jsonb, ARRAY[]::text[], ARRAY[]::text[],
        95, $7, $8, $9, $10, $11, $12
      ),
      (
        $1, $3, 'greenhouse', 'gh-hidden-admin-2',
        'Internal Hidden Designer', 'Internal Hidden Designer', $5, $6,
        'mid', 'onsite', 'location_restricted',
        'full_time', 'permanent', 'full_time', 'unknown',
        'https://acme.example/jobs/2', 'https://acme.example/jobs/2/apply', 'active',
        NOW(), NOW(), NOW(),
        'hidden', NULL, true,
        false, 'SECRET_NOTE',
        'v1', 'normalized', '[]'::jsonb,
        ARRAY[]::text[], '{}'::jsonb, ARRAY[]::text[], ARRAY[]::text[],
        90, $13, $14, $9, $10, $11, $12
      ),
      (
        $1, $3, 'greenhouse', 'gh-closed-3',
        'Closed Role Designer', 'Closed Role Designer', $5, $6,
        'mid', 'onsite', 'location_restricted',
        'full_time', 'permanent', 'full_time', 'unknown',
        'https://acme.example/jobs/3', 'https://acme.example/jobs/3/apply', 'closed',
        NOW(), NOW(), NOW(),
        'published', NOW(), true,
        false, '',
        'v1', 'normalized', '[]'::jsonb,
        ARRAY[]::text[], '{}'::jsonb, ARRAY[]::text[], ARRAY[]::text[],
        90, $15, $16, $9, $10, $11, $12
      ),
      (
        $1, $3, 'greenhouse', 'gh-blocked-4',
        'Blocked Role Designer', 'Blocked Role Designer', $5, $6,
        'mid', 'remote', 'worldwide',
        'full_time', 'permanent', 'full_time', 'unknown',
        'https://acme.example/jobs/4', 'https://acme.example/jobs/4/apply', 'active',
        NOW(), NOW(), NOW(),
        'published', NOW(), true,
        true, 'ADMIN_BLOCKED_REASON',
        'v1', 'normalized', '[]'::jsonb,
        ARRAY[]::text[], '{}'::jsonb, ARRAY[]::text[], ARRAY[]::text[],
        90, $17, $18, $9, $10, $11, $12
      ),
      (
        $2, $4, 'lever', 'lv-company-inactive-5',
        'Inactive Company Designer', 'Inactive Company Designer', $5, $6,
        'mid', 'remote', 'worldwide',
        'full_time', 'permanent', 'full_time', 'unknown',
        'https://inactive.example/jobs/5', 'https://inactive.example/jobs/5/apply', 'active',
        NOW(), NOW(), NOW(),
        'published', NOW(), true,
        false, '',
        'v1', 'normalized', '[]'::jsonb,
        ARRAY[]::text[], '{}'::jsonb, ARRAY[]::text[], ARRAY[]::text[],
        90, $19, $20, $9, $10, $11, $21
      )
      RETURNING id, external_job_id, title_normalized, apply_url`,
      [
        compPublic.id,
        compInactive.id,
        boardPublic.id,
        boardInactive.id,
        role1.id,
        categoryId,
        sha("src-1"),
        sha("norm-1"),
        sha("loc"),
        sha("dept"),
        sha("sal"),
        runPublic.id,
        sha("src-2"),
        sha("norm-2"),
        sha("src-3"),
        sha("norm-3"),
        sha("src-4"),
        sha("norm-4"),
        sha("src-5"),
        sha("norm-5"),
        runInactive.id,
      ],
    );

    for (const jobRow of insertedJobs) {
      await client.query(
        `INSERT INTO public.job_effective_values (
          job_id, title_normalized, normalized_role_id, job_category_id,
          seniority_level, workplace_type, employment_type, contract_type,
          remote_eligibility, data_quality_score, normalization_status,
          has_overrides, override_conflicts, needs_review, data
        ) VALUES (
          $1, $2, $3, $4,
          'senior', 'remote', 'full_time', 'permanent',
          'worldwide', 95, 'normalized',
          false, 0, false,
          jsonb_build_object(
            'apply_url', $5::text,
            'description_text', 'Lead design systems and core customer workflows.',
            'locations', jsonb_build_array(
              jsonb_build_object(
                'original_location', 'London, United Kingdom',
                'city', 'London',
                'state_or_region', 'England',
                'country', 'United Kingdom',
                'country_code', 'GB',
                'location_type', 'city'
              )
            ),
            'salary_ranges', '[]'::jsonb
          )
        )`,
        [
          jobRow.id,
          jobRow.title_normalized,
          role1.id,
          categoryId,
          jobRow.apply_url,
        ],
      );
      await client.query(
        `INSERT INTO public.job_effective_locations (
          job_id, ordinal, original_location, city, state_or_region,
          country, country_code, location_type, normalization_status
        ) VALUES (
          $1, 0, 'London, United Kingdom', 'London', 'England',
          'United Kingdom', 'GB', 'city', 'normalized'
        )`,
        [jobRow.id],
      );
    }

    await client.query("COMMIT");
    return { role1, role2 };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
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

  // 1. Migration & Idempotency
  await migrate(adminPool, dbPassword);
  await migrate(adminPool, dbPassword);

  const serverConn = `postgresql://postgres:${dbPassword}@127.0.0.1:${port}/postgres?options=-c%20role%3Ddirectapply_server`;
  serverPool = new Pool({ connectionString: serverConn });

  // 2. Shared validation & redirect checks
  assert.equal(sanitizeCustomerRedirect("/profile"), "/profile");
  assert.equal(
    sanitizeCustomerRedirect("/profile/preferences?saved=1"),
    "/profile/preferences?saved=1",
  );
  assert.equal(sanitizeCustomerRedirect("https://evil.test"), "/home");
  assert.equal(sanitizeCustomerRedirect("//evil.test/steal"), "/home");
  assert.equal(sanitizeCustomerRedirect("/admin/dashboard"), "/home");
  assert.throws(
    () => validateProfileUpdate({ full_name: "A" }),
    (err) => err instanceof CustomerError && err.status === 400,
  );
  assert.throws(
    () => validatePreferencesUpdate({ experience_level: "wizard" }),
    (err) => err instanceof CustomerError && err.status === 400,
  );

  // 3. Seed roles & jobs, create admin + two users via directapply_auth.user (triggers profile creation)
  const adminId = await createVerifiedUser(
    adminPool,
    "admin@example.test",
    "Admin User",
    "admin",
  );
  const { role1, role2 } = await seedTaxonomyAndJobs(adminPool, adminId);
  const aliceId = await createVerifiedUser(
    adminPool,
    "alice@example.test",
    "Alice Designer",
    "user",
  );
  const bobId = await createVerifiedUser(
    adminPool,
    "bob@example.test",
    "Bob Engineer",
    "user",
  );

  const repo = createCustomerRepository(serverPool);

  const aliceUser = {
    id: aliceId,
    email: "alice@example.test",
    name: "Alice Designer",
    role: "user",
    emailVerified: true,
  };
  const bobUser = {
    id: bobId,
    email: "bob@example.test",
    name: "Bob Engineer",
    role: "user",
    emailVerified: true,
  };

  // Check backfilled/triggered default state for Alice and Bob
  const aliceInitial = await repo.getFullState(aliceUser);
  assert.equal(aliceInitial.profile.email, "alice@example.test");
  assert.equal(aliceInitial.profile.role, "user");
  assert.equal(aliceInitial.profile.onboarding_status, "not_started");
  assert.equal(aliceInitial.profile.onboarding_current_step, 1);

  // 4. Onboarding step progression + save & resume + custom + normalized roles + locations + completion
  await repo.saveOnboardingProgress(aliceUser, {
    onboarding_current_step: 3,
    roles: [
      { normalized_role_id: role1.id },
      { normalized_role_id: role2.id },
      { custom_role_text: "Design Systems Architect" },
    ],
    locations: [
      {
        location_type: "country",
        country_code: "US",
        country_name: "United States",
        state_or_region: null,
        city: null,
      },
      {
        location_type: "city",
        country_code: "GB",
        country_name: "United Kingdom",
        state_or_region: null,
        city: "London",
      },
    ],
    workplace_types: ["remote", "hybrid"],
  });

  const aliceMidway = await repo.getFullState(aliceUser);
  assert.equal(aliceMidway.profile.onboarding_status, "in_progress");
  assert.equal(aliceMidway.profile.onboarding_current_step, 3);
  assert.equal(aliceMidway.preferences.roles.length, 3);
  assert.equal(aliceMidway.preferences.locations.length, 2);
  assert.deepEqual(aliceMidway.preferences.workplace_types, [
    "hybrid",
    "remote",
  ]);

  const aliceCompleted = await repo.completeOnboarding(aliceUser, {
    roles: [
      { normalized_role_id: role1.id },
      { custom_role_text: "Design Systems Architect" },
    ],
    locations: [
      {
        location_type: "country",
        country_code: "US",
        country_name: "United States",
      },
      {
        location_type: "country",
        country_code: "GB",
        country_name: "United Kingdom",
      },
    ],
    workplace_types: ["remote", "hybrid"],
    employment_types: ["full_time", "contract"],
    experience_level: "mid",
  });
  assert.equal(aliceCompleted.profile.onboarding_status, "completed");
  assert.ok(aliceCompleted.profile.onboarding_completed_at);
  assert.equal(aliceCompleted.preferences.experience_level, "mid");
  assert.deepEqual(aliceCompleted.preferences.employment_types, [
    "contract",
    "full_time",
  ]);

  // Also test Bob exists cleanly
  const bobInitial = await repo.getFullState(bobUser);
  assert.equal(bobInitial.profile.email, "bob@example.test");

  // 5. Cross-user RLS isolation checks (under directapply_server role)
  // Without session variable set, direct select returns 0 rows.
  const noContextRows = await serverPool.query(
    "SELECT id FROM customer_profiles",
  );
  assert.equal(noContextRows.rows.length, 0);

  // Set context to Bob and ensure Alice's profile & preferences are invisible
  const client = await serverPool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT set_config('directapply.customer_id', $1, true)",
      [bobId],
    );
    const bobProfiles = await client.query(
      "SELECT user_id FROM customer_profiles",
    );
    assert.deepEqual(
      bobProfiles.rows.map((r) => r.user_id),
      [bobId],
    );
    const aliceLeak = await client.query(
      "SELECT id FROM customer_preferred_roles WHERE user_id = $1",
      [aliceId],
    );
    assert.equal(aliceLeak.rows.length, 0);
    await client.query("COMMIT");
  } finally {
    client.release();
  }

  // 6. Customer job & company projection checks (is_customer_eligible + zero internal field leak)
  const publicJobs = await repo.getEligibleJobsProjection(10);
  assert.equal(publicJobs.length, 1);
  assert.equal(publicJobs[0].title, "Senior Product Designer");
  assert.equal(publicJobs[0].company_name, "Acme Design Co");
  assert.equal("internal_notes" in publicJobs[0], false);
  assert.equal("review_reason" in publicJobs[0], false);
  assert.equal("admin_visibility" in publicJobs[0], false);
  assert.equal("raw_payload" in publicJobs[0], false);

  const publicCompanies = await repo.getEligibleCompaniesProjection(10);
  assert.equal(publicCompanies.length, 1);
  assert.equal(publicCompanies[0].name, "Acme Design Co");

  // 7. Role & location taxonomy searches
  const searchedRoles = await repo.searchRoles("product designer");
  assert.ok(searchedRoles.roles.some((r) => r.name === "Product Designer"));
  const inactiveSearch = await repo.searchRoles("inactive role verify");
  assert.equal(inactiveSearch.roles.length, 0);

  const searchedLocations = await repo.searchLocations("United");
  assert.ok(searchedLocations.some((loc) => loc.country_code === "US"));
  const cityLocations = await repo.searchLocations("London");
  assert.ok(cityLocations.some((loc) => loc.city === "London"));

  // 8. HTTP Service endpoint checks
  let activeUser = null;
  const service = createCustomerService(serverPool, async () => {
    if (!activeUser) throw new CustomerError(401, "Sign in to continue.");
    return activeUser;
  });

  // Unauthenticated check
  const unauthRes = await service(
    new Request("http://127.0.0.1:5174/api/customer/profile"),
    "/api/customer/profile",
  );
  assert.equal(unauthRes.status, 401);

  const guestSessionRes = await service(
    new Request("http://127.0.0.1:5174/api/customer/session"),
    "/api/customer/session",
  );
  assert.equal(guestSessionRes.status, 200);
  assert.deepEqual(await guestSessionRes.json(), { authenticated: false });

  // Authenticated Alice profile & preference checks
  activeUser = {
    id: aliceId,
    email: "alice@example.test",
    name: "Alice Designer",
    role: "user",
    emailVerified: true,
  };
  const aliceGet = await service(
    new Request("http://127.0.0.1:5174/api/customer/profile"),
    "/api/customer/profile",
  );
  assert.equal(aliceGet.status, 200);
  const aliceBody = await aliceGet.json();
  assert.equal(aliceBody.profile.name, "Alice Designer");
  assert.equal("internal_notes" in aliceBody.profile, false);

  const patchRes = await service(
    new Request("http://127.0.0.1:5174/api/customer/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        display_name: "Alice V. Designer",
        current_job_title: "Staff Product Designer",
        current_country_code: "US",
        current_city: "San Francisco",
      }),
    }),
    "/api/customer/profile",
  );
  assert.equal(patchRes.status, 200);
  const patched = await patchRes.json();
  assert.equal(patched.profile.display_name, "Alice V. Designer");
  assert.equal(patched.profile.current_city, "San Francisco");
  assert.equal(patched.profile.current_country_code, "US");

  // Delete account (Dec 16): closes the account, ends sessions, keeps data.
  await adminPool.query(
    `insert into directapply_auth.session(id,"expiresAt",token,"createdAt","updatedAt","userId")
     values($1, now() + interval '1 day', $2, now(), now(), $3)`,
    [randomUUID(), randomBytes(16).toString("hex"), bobId],
  );
  activeUser = {
    id: bobId,
    email: "bob@example.test",
    name: "Bob Engineer",
    role: "user",
    emailVerified: true,
  };
  const closeRes = await service(
    new Request("http://127.0.0.1:5174/api/customer/account/deactivate", {
      method: "POST",
    }),
    "/api/customer/account/deactivate",
  );
  assert.equal(closeRes.status, 200);
  assert.deepEqual(await closeRes.json(), { closed: true });
  const closed = (
    await adminPool.query(
      `select u.banned, u."banReason",
              (select count(*)::int from directapply_auth.session s where s."userId"=u.id) sessions,
              (select count(*)::int from public.profiles p where p.id=u.id) profiles,
              (select count(*)::int from directapply_auth.security_audit_log a
                where a.event='user.self_deactivate' and a.target_id=u.id) audits
         from directapply_auth."user" u where u.id=$1`,
      [bobId],
    )
  ).rows[0];
  assert.equal(closed.banned, true);
  assert.match(closed.banReason, /Closed by the customer/);
  assert.equal(closed.sessions, 0);
  assert.equal(closed.profiles, 1, "profile data is kept");
  assert.equal(closed.audits, 1);
  activeUser = {
    id: adminId,
    email: "admin@example.test",
    name: "Admin User",
    role: "admin",
    emailVerified: true,
  };
  const adminClose = await service(
    new Request("http://127.0.0.1:5174/api/customer/account/deactivate", {
      method: "POST",
    }),
    "/api/customer/account/deactivate",
  );
  assert.equal(adminClose.status, 403);

  // Unknown customer route returns 404
  const notFound = await service(
    new Request("http://127.0.0.1:5174/api/customer/unknown"),
    "/api/customer/unknown",
  );
  assert.equal(notFound.status, 404);

  console.log(
    JSON.stringify({
      ok: true,
      checks: [
        "migration_idempotent",
        "validation_and_redirect_sanitization",
        "onboarding_save_resume_complete",
        "rls_cross_user_isolation",
        "public_projection_excludes_hidden_and_internal_fields",
        "taxonomy_search",
        "http_customer_service_endpoints",
        "delete_account_deactivates_and_keeps_data",
      ],
    }),
  );
} finally {
  await serverPool?.end().catch(() => {});
  await adminPool?.end().catch(() => {});
  await db.stop().catch(() => {});
  await rm(root, { recursive: true, force: true }).catch(() => {});
}
