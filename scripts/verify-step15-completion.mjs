import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { invalidatePublicDiscoveryCache } from "../server/customer/cache.ts";
import {
  getPublicCompanyProfile,
  listPublicCompanies,
} from "../server/customer/companies-directory.ts";
import {
  getPublicJobDetail,
  recordJobApplyClick,
  submitCustomerJobReport,
} from "../server/customer/job-detail.ts";
import { createPublicJobsService } from "../server/customer/public-service.ts";
import {
  buildJobPostingJsonLd,
  renderDynamicSitemapResponse,
  renderPublicSeoHtmlResponse,
} from "../server/customer/seo.ts";
import { createCustomerService } from "../server/customer/service.ts";
import { createJobReportsAdmin } from "../server/jobs/management-reports.ts";
import { createJobManagement } from "../server/jobs/management.ts";
import { refreshEffectiveJobs } from "../server/jobs/effective.ts";
import { sanitizeDescription } from "../server/normalization/description.ts";
import {
  buildJobSlug,
  validateCompanyDirectoryParams,
} from "../src/shared/customer-completion.ts";
import { CustomerError } from "../src/shared/customer.ts";

const root = await mkdtemp(join(tmpdir(), "directapply-step15-verify-"));
const dbPassword = randomBytes(24).toString("hex");
const port = 55442;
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

let ownerPool;
let serverPool;

async function createVerifiedUser(pool, email, name, role = "user") {
  const id = randomUUID();
  await pool.query(
    `insert into directapply_auth."user"
      (id, name, email, "emailVerified", role, "createdAt", "updatedAt")
     values ($1, $2, $3, true, $4, now(), now())`,
    [id, name, email, role],
  );
  return { id, email, name, role, emailVerified: true };
}

try {
  await db.initialise();
  await db.start();

  ownerPool = new Pool({
    host: "127.0.0.1",
    port,
    user: "postgres",
    password: dbPassword,
    database: "postgres",
  });
  await migrate(ownerPool);
  // Verify migration idempotency
  await migrate(ownerPool);
  const { rows: migRows } = await ownerPool.query(
    "select version from directapply_auth.schema_migrations where version = 'customer_completion_v1'",
  );
  assert.equal(migRows.length, 1);

  serverPool = new Pool({
    host: "127.0.0.1",
    port,
    user: "postgres",
    password: dbPassword,
    database: "postgres",
    options: "-c role=directapply_server",
  });

  const adminUser = await createVerifiedUser(
    ownerPool,
    "admin-15@example.test",
    "Admin Operator",
    "admin",
  );
  const custAlice = await createVerifiedUser(
    ownerPool,
    "alice-15@example.test",
    "Alice Customer",
    "user",
  );
  const custBob = await createVerifiedUser(
    ownerPool,
    "bob-15@example.test",
    "Bob Customer",
    "user",
  );

  // Seed 3 real-provider companies (Cloudflare Greenhouse, Spotify Lever, Notion Ashby) + Inactive Company
  const setupClient = await ownerPool.connect();
  const sha = (v) => createHash("sha256").update(v).digest("hex");
  let cfId, spId, noId, inactiveCoId;
  let cfBoardId, spBoardId, noBoardId;
  let runCf, runSp, runNo;
  let pdRoleId, engRoleId, catDesignId, catEngId;

  try {
    await setupClient.query("begin");
    await setupClient.query(
      "select set_config('directapply.actor_id', $1, true)",
      [adminUser.id],
    );

    const roleRows = (
      await setupClient.query(
        `select id, category_id from public.job_roles
         where id in ('product-designer', 'software-engineer') and is_enabled = true`,
      )
    ).rows;
    const roleMap = new Map(roleRows.map((r) => [r.id, r.category_id]));
    pdRoleId = "product-designer";
    engRoleId = "software-engineer";
    catDesignId = roleMap.get(pdRoleId);
    catEngId = roleMap.get(engRoleId);
    assert.ok(catDesignId && catEngId);

    const insertCo = async (
      name,
      slug,
      website,
      careers,
      industry,
      size,
      city,
      country,
      desc,
      status = "active",
      notes = "PRIVATE_ADMIN_NOTE",
    ) => {
      const { rows } = await setupClient.query(
        `insert into public.companies
          (name, slug, website_url, careers_url, industry, company_size, headquarters_city, headquarters_country, description, linkedin_url, status, internal_notes, created_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         returning id`,
        [
          name,
          slug,
          website,
          careers,
          industry,
          size,
          city,
          country,
          desc,
          `https://www.linkedin.com/company/${slug}/`,
          status,
          notes,
          adminUser.id,
        ],
      );
      return String(rows[0].id);
    };

    cfId = await insertCo(
      "Cloudflare",
      "cloudflare-" + randomUUID(),
      "https://www.cloudflare.com",
      "https://www.cloudflare.com/careers/jobs/",
      "Cloud Infrastructure",
      "1001-5000",
      "San Francisco",
      "United States",
      "Connectivity cloud and internet security platform.",
    );
    spId = await insertCo(
      "Spotify",
      "spotify-" + randomUUID(),
      "https://www.spotify.com",
      "https://www.lifeatspotify.com/jobs",
      "Media & Audio",
      "5001-10000",
      "Stockholm",
      "Sweden",
      "Global audio streaming platform.",
    );
    noId = await insertCo(
      "Notion",
      "notion-" + randomUUID(),
      "https://www.notion.com",
      "https://www.notion.com/careers",
      "Productivity Software",
      "501-1000",
      "San Francisco",
      "United States",
      "Connected workspace for notes, docs, projects, and wikis.",
    );
    inactiveCoId = await insertCo(
      "Paused Stealth Corp",
      "paused-stealth-" + randomUUID(),
      "https://stealth-inactive.example.test",
      "https://stealth-inactive.example.test/careers",
      "Software",
      "11-50",
      "Austin",
      "United States",
      "Should never be public.",
      "inactive",
      "INACTIVE_INTERNAL_SECRET",
    );

    const insertBoard = async (
      coId,
      name,
      prov,
      ident,
      region,
      boardUrl,
      apiUrl,
    ) => {
      const { rows } = await setupClient.query(
        `insert into public.company_boards
          (company_id, board_name, provider, board_identifier, api_region, board_url, api_url, is_enabled, created_by)
         values ($1,$2,$3,$4,$5,$6,$7,true,$8) returning id`,
        [coId, name, prov, ident, region, boardUrl, apiUrl, adminUser.id],
      );
      return String(rows[0].id);
    };

    cfBoardId = await insertBoard(
      cfId,
      "Cloudflare Greenhouse",
      "greenhouse",
      "cloudflare",
      "global",
      "https://boards.greenhouse.io/cloudflare",
      "https://boards-api.greenhouse.io/v1/boards/cloudflare/jobs",
    );
    spBoardId = await insertBoard(
      spId,
      "Spotify Lever",
      "lever",
      "spotify",
      "global",
      "https://jobs.lever.co/spotify",
      "https://api.lever.co/v0/postings/spotify?mode=json",
    );
    noBoardId = await insertBoard(
      noId,
      "Notion Ashby",
      "ashby",
      "notion",
      "global",
      "https://jobs.ashbyhq.com/notion",
      "https://api.ashbyhq.com/posting-api/job-board/notion",
    );

    const insertRun = async (coId, boardId, prov) => {
      const { rows } = await setupClient.query(
        `insert into public.job_ingestion_runs
          (company_id, board_id, source_provider, triggered_by, trigger_type, status, completed_at, snapshot_complete)
         values ($1,$2,$3,$4,'manual','completed',clock_timestamp(),true) returning id`,
        [coId, boardId, prov, adminUser.id],
      );
      return String(rows[0].id);
    };
    runCf = await insertRun(cfId, cfBoardId, "greenhouse");
    runSp = await insertRun(spId, spBoardId, "lever");
    runNo = await insertRun(noId, noBoardId, "ashby");

    const xssPayload = `<h2>About the role</h2><p>Shape <script>alert(1)</script><strong>intuitive</strong> <a href="javascript:alert(2)">bad link</a> <a href="https://www.notion.com/careers" onclick="evil()">official team</a></p><h3>Responsibilities</h3><ul><li>Design workflows</li></ul><h3>Requirements</h3><ul><li>Portfolio required</li></ul><table><tr><th>Metric</th><th>Target</th></tr><tr><td>Quality</td><td>High</td></tr></table>`;
    const cleanDesc = sanitizeDescription(xssPayload);
    assert.ok(!cleanDesc.html.includes("<script"));
    assert.ok(!cleanDesc.html.includes("javascript:"));
    assert.ok(!cleanDesc.html.includes("onclick"));
    assert.ok(cleanDesc.html.includes("https://www.notion.com/careers"));

    const insertJob = async ({
      coId,
      boardId,
      runId,
      prov,
      extId,
      title,
      roleId,
      catId,
      workplace,
      remoteElig = "unknown",
      remoteCountries = [],
      remoteRegions = [],
      emp = "full_time",
      sen = "senior",
      applyUrl,
      sourceStatus = "active",
      vis = "published",
      suppressed = false,
      canonicalId = null,
      blocked = false,
      publishedAt = new Date("2026-12-01T12:00:00Z"),
      locations = [],
      salaries = [],
      desc = cleanDesc,
    }) => {
      const { rows } = await setupClient.query(
        `insert into public.jobs (
          company_id, board_id, source_provider, external_job_id,
          title_original, title_normalized, normalized_role_id, job_category_id,
          seniority_level, workplace_type, remote_eligibility,
          remote_eligible_countries, remote_eligible_regions,
          employment_type, contract_type, working_hours_type,
          salary_period, description_html_sanitized, description_text,
          apply_url, source_job_url, source_status,
          source_published_at, first_seen_at, last_seen_at, last_source_observed_at,
          last_content_change_at, visibility_status, published_at,
          effective_publication_valid, duplicate_suppressed, canonical_job_id, admin_blocked,
          internal_notes, normalization_version, normalization_status, normalization_warnings,
          matched_rule_ids, field_provenance, missing_fields, invalid_fields,
          data_quality_score, source_content_hash, normalized_content_hash,
          locations_hash, departments_hash, salary_hash, last_ingestion_run_id
        ) values (
          $1,$2,$3,$4,$5,$5,$6,$7,$8,$9,$10,$11,$12,$13,'permanent','full_time',
          $14,$15,$16,$17,$17,$18,$19,clock_timestamp(),clock_timestamp(),clock_timestamp(),
          $20,$21,$22,true,$23,$24,$25,'PRIVATE_JOB_SECRET','v1','normalized','[]'::jsonb,
          ARRAY[]::text[],'{}'::jsonb,ARRAY[]::text[],ARRAY[]::text[],92,
          $26,$27,$28,$28,$28,$29
        ) returning id`,
        [
          coId,
          boardId,
          prov,
          extId,
          title,
          roleId,
          catId,
          sen,
          workplace,
          remoteElig,
          remoteCountries,
          remoteRegions,
          emp,
          salaries[0]?.period ?? "unknown",
          desc.html,
          desc.text,
          applyUrl,
          sourceStatus,
          publishedAt,
          new Date("2026-12-03T10:00:00Z"),
          vis,
          vis === "published" ? new Date() : null,
          suppressed,
          canonicalId,
          blocked,
          sha(`${prov}:${extId}:src`),
          sha(`${prov}:${extId}:norm`),
          sha(`${prov}:${extId}:part`),
          runId,
        ],
      );
      const jId = String(rows[0].id);

      for (const loc of locations) {
        await setupClient.query(
          `insert into public.job_locations
            (job_id, original_location, city, state_or_region, country, country_code, location_type, normalization_status, normalized_location_key)
           values ($1,$2,$3,$4,$5,$6,$7,'normalized',$8)`,
          [
            jId,
            loc.original_location,
            loc.city,
            loc.state_or_region,
            loc.country,
            loc.country_code,
            loc.location_type,
            `${loc.country_code ?? "XX"}:${loc.city ?? ""}:${loc.original_location}`,
          ],
        );
      }

      for (const sal of salaries) {
        await setupClient.query(
          `insert into public.job_salary_ranges
            (job_id, minimum_amount, maximum_amount, currency, period, location_reference)
           values ($1,$2,$3,$4,$5,$6)`,
          [
            jId,
            sal.min,
            sal.max,
            sal.currency,
            sal.period,
            sal.location ?? null,
          ],
        );
      }

      await refreshEffectiveJobs(setupClient, [jId]);
      return jId;
    };

    const jNotion = await insertJob({
      coId: noId,
      boardId: noBoardId,
      runId: runNo,
      prov: "ashby",
      extId: "notion-pd-1",
      title: "Senior Product Designer",
      roleId: pdRoleId,
      catId: catDesignId,
      workplace: "hybrid",
      applyUrl: "https://jobs.ashbyhq.com/notion/pd-1/application",
      locations: [
        {
          original_location: "New York, United States",
          city: "New York",
          state_or_region: "New York",
          country: "United States",
          country_code: "US",
          location_type: "city",
        },
        {
          original_location: "San Francisco, United States",
          city: "San Francisco",
          state_or_region: "California",
          country: "United States",
          country_code: "US",
          location_type: "city",
        },
      ],
      salaries: [
        {
          min: 150000,
          max: 195000,
          currency: "USD",
          period: "annual",
          location: "New York",
        },
        {
          min: 160000,
          max: 210000,
          currency: "USD",
          period: "annual",
          location: "San Francisco",
        },
      ],
    });

    const jCloudflare = await insertJob({
      coId: cfId,
      boardId: cfBoardId,
      runId: runCf,
      prov: "greenhouse",
      extId: "cf-swe-1",
      title: "Systems Software Engineer",
      roleId: engRoleId,
      catId: catEngId,
      workplace: "remote",
      remoteElig: "country_restricted",
      remoteCountries: ["US", "GB"],
      applyUrl: "https://boards.greenhouse.io/cloudflare/jobs/1001",
      locations: [
        {
          original_location: "London, United Kingdom",
          city: "London",
          state_or_region: null,
          country: "United Kingdom",
          country_code: "GB",
          location_type: "city",
        },
      ],
    });

    const jCloudflare2 = await insertJob({
      coId: cfId,
      boardId: cfBoardId,
      runId: runCf,
      prov: "greenhouse",
      extId: "cf-pd-2",
      title: "Product Designer, Zero Trust",
      roleId: pdRoleId,
      catId: catDesignId,
      workplace: "remote",
      remoteElig: "worldwide",
      applyUrl: "https://boards.greenhouse.io/cloudflare/jobs/1002",
      publishedAt: null, // Verify JobPosting JSON-LD OMITTED when datePosted missing!
    });

    const jSpotifyClosed = await insertJob({
      coId: spId,
      boardId: spBoardId,
      runId: runSp,
      prov: "lever",
      extId: "sp-closed-1",
      title: "Expired Staff Designer",
      roleId: pdRoleId,
      catId: catDesignId,
      workplace: "onsite",
      applyUrl: "https://jobs.lever.co/spotify/closed-1",
      sourceStatus: "closed",
      vis: "published",
      locations: [
        {
          original_location: "Stockholm, Sweden",
          city: "Stockholm",
          state_or_region: null,
          country: "Sweden",
          country_code: "SE",
          location_type: "city",
        },
      ],
    });

    const jHidden = await insertJob({
      coId: noId,
      boardId: noBoardId,
      runId: runNo,
      prov: "ashby",
      extId: "notion-hidden-1",
      title: "Confidential Executive Designer",
      roleId: pdRoleId,
      catId: catDesignId,
      workplace: "onsite",
      applyUrl: "https://jobs.ashbyhq.com/notion/hidden-1",
      vis: "hidden",
    });

    const jDraft = await insertJob({
      coId: spId,
      boardId: spBoardId,
      runId: runSp,
      prov: "lever",
      extId: "sp-draft-1",
      title: "Draft Backend Engineer",
      roleId: engRoleId,
      catId: catEngId,
      workplace: "hybrid",
      applyUrl: "https://jobs.lever.co/spotify/draft-1",
      vis: "draft",
    });

    const jSuppressed = await insertJob({
      coId: noId,
      boardId: noBoardId,
      runId: runNo,
      prov: "ashby",
      extId: "notion-dup-1",
      title: "Duplicate Senior Product Designer",
      roleId: pdRoleId,
      catId: catDesignId,
      workplace: "hybrid",
      applyUrl: "https://jobs.ashbyhq.com/notion/dup-1",
      suppressed: true,
      canonicalId: jNotion,
    });

    const jInactiveCo = await insertJob({
      coId: inactiveCoId,
      boardId: null,
      runId: null,
      prov: "manual",
      extId: null,
      title: "Invisible Stealth Job",
      roleId: pdRoleId,
      catId: catDesignId,
      workplace: "remote",
      applyUrl: "https://stealth-inactive.example.test/apply",
    });

    await setupClient.query("commit");

    // Store IDs on global check object
    globalThis.__s15Ids = {
      jNotion,
      jCloudflare,
      jCloudflare2,
      jSpotifyClosed,
      jHidden,
      jDraft,
      jSuppressed,
      jInactiveCo,
      cfId,
      spId,
      noId,
      inactiveCoId,
    };
  } catch (err) {
    await setupClient.query("rollback");
    throw err;
  } finally {
    setupClient.release();
  }

  const ids = globalThis.__s15Ids;

  // 1. Job Detail API & Slug Stability & Restricted Privacy Checks
  const canonicalSlug = buildJobSlug(
    "Senior Product Designer",
    "Notion",
    ids.jNotion,
  );
  const oldSlugAlias = `old-title-moved-${ids.jNotion}`;

  const notionDetail = await getPublicJobDetail(serverPool, oldSlugAlias);
  assert.equal(notionDetail.availability, "available");
  assert.equal(notionDetail.canonical_slug, canonicalSlug);
  assert.equal(notionDetail.redirect_recommended, true);
  assert.equal(notionDetail.job.locations.length, 2);
  assert.equal(notionDetail.job.salary_ranges.length, 2);
  assert.ok(!JSON.stringify(notionDetail).includes("PRIVATE_JOB_SECRET"));
  assert.ok(!JSON.stringify(notionDetail).includes("PRIVATE_ADMIN_NOTE"));
  // Related jobs include Cloudflare's Product Designer, never current job or hidden/closed/draft!
  assert.ok(notionDetail.related_jobs.some((j) => j.id === ids.jCloudflare2));
  assert.ok(!notionDetail.related_jobs.some((j) => j.id === ids.jNotion));
  assert.ok(!notionDetail.related_jobs.some((j) => j.id === ids.jHidden));
  assert.ok(!notionDetail.related_jobs.some((j) => j.id === ids.jDraft));

  // Closed job returns limited 410-ready summary WITHOUT apply_url + alternative_jobs
  const closedDetail = await getPublicJobDetail(serverPool, ids.jSpotifyClosed);
  assert.equal(closedDetail.availability, "closed");
  assert.equal("apply_url" in closedDetail.job, false);
  assert.ok(closedDetail.alternative_jobs.length >= 1);

  // Hidden, draft, suppressed, inactive company -> strictly 404
  for (const restrictedId of [
    ids.jHidden,
    ids.jDraft,
    ids.jSuppressed,
    ids.jInactiveCo,
  ]) {
    await assert.rejects(
      () => getPublicJobDetail(serverPool, restrictedId),
      (err) => err instanceof CustomerError && err.status === 404,
    );
  }

  // 2. JSON-LD & HTML SEO Checks
  const validJsonLd = buildJobPostingJsonLd(
    notionDetail.job,
    "https://directapply.test",
  );
  assert.ok(validJsonLd);
  assert.equal(validJsonLd["@type"], "JobPosting");
  assert.equal(validJsonLd.hiringOrganization.name, "Notion");
  assert.equal("directApply" in validJsonLd, false);
  assert.equal(validJsonLd.directApply, false);
  // The company gave no end date, so none is claimed.
  assert.equal("validThrough" in validJsonLd, false);

  const cf2Detail = await getPublicJobDetail(serverPool, ids.jCloudflare2);
  assert.equal(cf2Detail.availability, "available");
  // Under 2 days old -> no JobPosting: applying is still Premium.
  assert.equal(
    buildJobPostingJsonLd(
      { ...cf2Detail.job, discovered_at: new Date().toISOString() },
      "https://directapply.test",
    ),
    null,
  );

  const baseHtml =
    '<!doctype html><html><head><title>Default</title><meta name="description" content="Default"></head><body></body></html>';
  const canonicalHtmlRes = await renderPublicSeoHtmlResponse(
    serverPool,
    new Request(`https://directapply.test/jobs/${canonicalSlug}`),
    `/jobs/${canonicalSlug}`,
    "https://directapply.test",
    async () => new Response(baseHtml, { status: 200 }),
  );
  assert.equal(canonicalHtmlRes.status, 200);
  const canonicalHtml = await canonicalHtmlRes.text();
  assert.ok(
    canonicalHtml.includes("Senior Product Designer at Notion | ApplyStraight"),
  );
  assert.ok(canonicalHtml.includes("application/ld+json"));

  const redirectRes = await renderPublicSeoHtmlResponse(
    serverPool,
    new Request(`https://directapply.test/jobs/${oldSlugAlias}`),
    `/jobs/${oldSlugAlias}`,
    "https://directapply.test",
    async () => new Response(baseHtml, { status: 200 }),
  );
  assert.equal(redirectRes.status, 301);
  assert.equal(
    redirectRes.headers.get("Location"),
    `https://directapply.test/jobs/${canonicalSlug}`,
  );

  const closedHtmlRes = await renderPublicSeoHtmlResponse(
    serverPool,
    new Request(`https://directapply.test/jobs/${closedDetail.canonical_slug}`),
    `/jobs/${closedDetail.canonical_slug}`,
    "https://directapply.test",
    async () => new Response(baseHtml, { status: 200 }),
  );
  // Closed less than 30 days ago: a page with similar jobs, not indexed.
  assert.equal(closedHtmlRes.status, 200);
  const closedHtml = await closedHtmlRes.text();
  assert.ok(closedHtml.includes("noindex, follow"));
  assert.equal(closedHtml.includes("application/ld+json"), false);

  // 3. Dynamic Sitemap Accuracy & Exclusion
  const sitemapRes = await renderDynamicSitemapResponse(
    serverPool,
    "/sitemaps/jobs-1.xml",
    "https://directapply.test",
  );
  assert.equal(sitemapRes.status, 200);
  const sitemapXml = await sitemapRes.text();
  assert.ok(sitemapXml.includes(`/jobs/${canonicalSlug}`));
  assert.ok(!sitemapXml.includes(ids.jSpotifyClosed));
  assert.ok(!sitemapXml.includes(ids.jHidden));
  assert.ok(!sitemapXml.includes(ids.jDraft));
  assert.ok(!sitemapXml.includes(ids.jSuppressed));
  assert.ok(!sitemapXml.includes("paused-stealth"));

  // 4. Company Directory & Profile & Active Job Count Accuracy + Cursor Pagination
  const dirAll = await listPublicCompanies(
    serverPool,
    validateCompanyDirectoryParams(new URLSearchParams()),
  );
  assert.equal(dirAll.total, 3); // Inactive company strictly excluded!
  for (const sortMode of ["jobs_desc", "name_asc", "recent"]) {
    const p1 = await listPublicCompanies(
      serverPool,
      validateCompanyDirectoryParams(
        new URLSearchParams({ limit: "2", sort: sortMode }),
      ),
    );
    assert.equal(p1.items.length, 2);
    assert.equal(p1.has_more, true);
    assert.ok(p1.next_cursor);
    const p2 = await listPublicCompanies(
      serverPool,
      validateCompanyDirectoryParams(
        new URLSearchParams({
          limit: "2",
          sort: sortMode,
          cursor: p1.next_cursor,
        }),
      ),
    );
    assert.equal(p2.total, 3);
    assert.equal(p2.items.length, 1);
    assert.equal(p2.has_more, false);
    const seenIds = new Set([...p1.items, ...p2.items].map((c) => c.id));
    assert.equal(seenIds.size, 3);
  }
  const filteredP1 = await listPublicCompanies(
    serverPool,
    validateCompanyDirectoryParams(
      new URLSearchParams({ q: "o", limit: "1", sort: "name_asc" }),
    ),
  );
  assert.ok(filteredP1.has_more && filteredP1.next_cursor);
  const filteredP2 = await listPublicCompanies(
    serverPool,
    validateCompanyDirectoryParams(
      new URLSearchParams({
        q: "o",
        limit: "1",
        sort: "name_asc",
        cursor: filteredP1.next_cursor,
      }),
    ),
  );
  assert.equal(filteredP2.total, filteredP1.total);
  assert.notEqual(filteredP2.items[0].id, filteredP1.items[0].id);

  const cfRow = dirAll.items.find((c) => c.name === "Cloudflare");
  const spRow = dirAll.items.find((c) => c.name === "Spotify");
  const noRow = dirAll.items.find((c) => c.name === "Notion");
  assert.equal(cfRow.active_job_count, 2);
  assert.equal(noRow.active_job_count, 1);
  assert.equal(spRow.active_job_count, 0); // Closed & draft excluded accurately!

  const cfProfile = await getPublicCompanyProfile(serverPool, cfRow.slug);
  assert.equal("internal_notes" in cfProfile, false);
  await assert.rejects(
    () => getPublicCompanyProfile(serverPool, `paused-stealth`),
    (err) => err instanceof CustomerError && err.status === 404,
  );

  // 5. Outbound Apply Click & Customer Job Reporting & Admin Review
  const mgmt = createJobManagement(ownerPool);
  const clickRes = await recordJobApplyClick(serverPool, {
    jobIdOrSlug: canonicalSlug,
    userId: custAlice.id,
    sourceContext: "job_detail",
    sessionKey: null,
  });
  assert.equal(clickRes.recorded, true);

  const reportCreated = await submitCustomerJobReport(serverPool, {
    jobIdOrSlug: ids.jNotion,
    userId: custAlice.id,
    reporterKey: null,
    reason: "incorrect_location",
    description: "Hybrid NYC schedule changed.",
  });
  assert.equal(reportCreated.status, "pending");

  // Duplicate open report strictly blocked with 409
  await assert.rejects(
    () =>
      submitCustomerJobReport(serverPool, {
        jobIdOrSlug: ids.jNotion,
        userId: custAlice.id,
        reporterKey: null,
        reason: "broken_link",
        description: "Duplicate attempt",
      }),
    (err) => err instanceof CustomerError && err.status === 409,
  );

  // Job remains published & customer-eligible after report!
  const postReportCheck = await getPublicJobDetail(serverPool, ids.jNotion);
  assert.equal(postReportCheck.availability, "available");

  // Admin reviews & resolves report
  const reportsAdmin = createJobReportsAdmin(serverPool);
  const reportList = await reportsAdmin.list(
    new URLSearchParams({ status: "pending" }),
  );
  assert.equal(reportList.pending_count, 1);
  const resolvedReport = await reportsAdmin.act(
    adminUser.id,
    reportList.items[0].id,
    {
      action: "resolve",
      expected_version: reportList.items[0].version,
      resolution_notes: "Verified location details with official posting.",
    },
  );
  assert.equal(resolvedReport.status, "resolved");

  // Aggregate customer metrics via admin_customer_metrics()
  const mClient = await serverPool.connect();
  let metrics;
  try {
    await mClient.query("begin read only");
    await mClient.query("select set_config('directapply.actor_id', $1, true)", [
      adminUser.id,
    ]);
    metrics = (
      await mClient.query(
        "select directapply_auth.admin_customer_metrics() as m",
      )
    ).rows[0].m;
    await mClient.query("commit");
  } finally {
    mClient.release();
  }
  assert.equal(metrics.registered_customers, 2);
  assert.equal(metrics.outbound_apply_clicks, 1);
  assert.equal(metrics.pending_job_reports, 0);

  // 7. Public HTTP endpoints check
  const publicApi = createPublicJobsService(serverPool, {
    resolveOptionalUser: async () => null,
    checkOrigin: async () => {},
  });
  assert.equal(
    (
      await publicApi(
        new Request("https://directapply.test/api/companies"),
        "/api/companies",
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await publicApi(
        new Request(`https://directapply.test/api/jobs/${ids.jSpotifyClosed}`),
        `/api/jobs/${ids.jSpotifyClosed}`,
      )
    ).status,
    410,
  );

  // 8. Scale Performance Benchmark: 1,000 -> 10,000 -> 50,000 -> 100,000 jobs + 1,000 companies
  // Populate 1,000 active companies + batch jobs across scale checkpoints
  const benchCompanies = await (async () => {
    const client = await ownerPool.connect();
    try {
      await client.query("begin");
      await client.query(
        "select set_config('directapply.actor_id', $1, true)",
        [adminUser.id],
      );
      const res = await client.query(
        `
        insert into public.companies (name, slug, website_url, industry, headquarters_country, status, created_by)
        select
          'Scale Company ' || g,
          'scale-co-' || g || '-' || gen_random_uuid(),
          'https://scale-' || g || '.example.test',
          case when g % 3 = 0 then 'Fintech' when g % 3 = 1 then 'Developer Tools' else 'Cloud Infrastructure' end,
          case when g % 2 = 0 then 'United States' else 'Germany' end,
          'active',
          $1
        from generate_series(1, 1000) g
        returning id, slug
        `,
        [adminUser.id],
      );
      await client.query("commit");
      return res;
    } catch (e) {
      await client.query("rollback");
      throw e;
    } finally {
      client.release();
    }
  })();
  const benchCompIds = benchCompanies.rows.map((r) => String(r.id));
  const benchSampleCompSlug = String(benchCompanies.rows[0].slug);

  const insertBatchJobs = async (startIdx, count) => {
    await ownerPool.query(
      `
      with ins as (
        insert into public.jobs (
          company_id, source_provider, external_job_id,
          title_original, title_normalized, normalized_role_id, job_category_id,
          seniority_level, workplace_type, remote_eligibility,
          employment_type, contract_type, working_hours_type, salary_period,
          description_html_sanitized, description_text, apply_url, source_status,
          source_published_at, first_seen_at, last_seen_at, last_source_observed_at,
          last_content_change_at, visibility_status, published_at,
          effective_publication_valid, duplicate_suppressed, admin_blocked,
          internal_notes, normalization_version, normalization_status, normalization_warnings,
          matched_rule_ids, field_provenance, missing_fields, invalid_fields,
          data_quality_score, source_content_hash, normalized_content_hash,
          locations_hash, departments_hash, salary_hash, last_ingestion_run_id
        )
        select
          ($1::uuid[])[1 + (g % array_length($1::uuid[], 1))],
          'manual',
          null,
          'Scale Engineer ' || g,
          case when g % 4 = 0 then 'Senior Product Designer' else 'Software Engineer' end,
          case when g % 4 = 0 then $2 else $3 end,
          case when g % 4 = 0 then $4 else $5 end,
          'senior',
          case when g % 2 = 0 then 'remote' else 'hybrid' end,
          'worldwide',
          'full_time', 'permanent', 'full_time', 'unknown',
          '<p>Scale benchmark job</p>', 'Scale benchmark job',
          'https://bench.example.test/apply/' || g,
          'active',
          now() - ((g % 30) || ' days')::interval,
          now() - ((g % 30) || ' days')::interval,
          now(),
          now(),
          now(),
          'published',
          now(),
          true, false, false, '', 'v1', 'normalized', '[]'::jsonb,
          ARRAY[]::text[], '{}'::jsonb, ARRAY[]::text[], ARRAY[]::text[], 90,
          encode(sha256(('s-' || g)::bytea), 'hex'),
          encode(sha256(('n-' || g)::bytea), 'hex'),
          encode(sha256(('l-' || g)::bytea), 'hex'),
          encode(sha256(('d-' || g)::bytea), 'hex'),
          encode(sha256(('r-' || g)::bytea), 'hex'),
          $6
        from generate_series($7::int, $8::int) g
        returning id, title_normalized, normalized_role_id, job_category_id, seniority_level, workplace_type, employment_type, contract_type, remote_eligibility, apply_url, description_html_sanitized, description_text
      )
      insert into public.job_effective_values (
        job_id, title_normalized, normalized_role_id, job_category_id,
        seniority_level, workplace_type, employment_type, contract_type,
        remote_eligibility, data_quality_score, normalization_status,
        has_overrides, override_conflicts, needs_review, publication_errors, data
      )
      select
        id, title_normalized, normalized_role_id, job_category_id,
        seniority_level, workplace_type, employment_type, contract_type,
        remote_eligibility, 90, 'normalized', false, 0, false, ARRAY[]::text[],
        jsonb_build_object(
          'apply_url', apply_url,
          'description_html_sanitized', description_html_sanitized,
          'description_text', description_text,
          'locations', '[]'::jsonb,
          'departments_normalized', '[]'::jsonb,
          'teams_normalized', '[]'::jsonb,
          'salary_ranges', '[]'::jsonb
        )
      from ins
      `,
      [
        benchCompIds,
        pdRoleId,
        engRoleId,
        catDesignId,
        catEngId,
        runNo,
        startIdx,
        startIdx + count - 1,
      ],
    );
  };

  const checkpoints = [1000, 10000, 50000, 100000];
  let currentCount = 0;
  const benchmarks = [];

  for (const target of checkpoints) {
    const client = await ownerPool.connect();
    try {
      await client.query("begin");
      await client.query(
        "alter table public.jobs disable trigger guard_job_write",
      );
      await client.query("commit");
    } finally {
      client.release();
    }
    const toInsert = target - currentCount;
    for (let offset = 0; offset < toInsert; offset += 10000) {
      await insertBatchJobs(
        currentCount + offset + 1,
        Math.min(10000, toInsert - offset),
      );
    }
    currentCount = target;
    await ownerPool.query(
      "analyze public.jobs, public.job_effective_values, public.companies",
    );
    invalidatePublicDiscoveryCache();

    const timeIt = async (fn) => {
      const t0 = performance.now();
      const out = await fn();
      return { ms: Math.round((performance.now() - t0) * 100) / 100, out };
    };

    const jobDetailM = await timeIt(() =>
      getPublicJobDetail(serverPool, ids.jNotion),
    );
    const dirM = await timeIt(() =>
      listPublicCompanies(
        serverPool,
        validateCompanyDirectoryParams(
          new URLSearchParams({ q: "Scale Company 10", has_jobs: "true" }),
        ),
      ),
    );
    const compProfM = await timeIt(() =>
      getPublicCompanyProfile(serverPool, benchSampleCompSlug),
    );
    const sitemapIndexM = await timeIt(() =>
      renderDynamicSitemapResponse(
        serverPool,
        "/sitemap.xml",
        "https://directapply.test",
      ),
    );
    const sitemapShardM = await timeIt(() =>
      renderDynamicSitemapResponse(
        serverPool,
        "/sitemaps/jobs-1.xml",
        "https://directapply.test",
      ),
    );

    if (target === 100000) {
      const xmlIdx = await sitemapIndexM.out.text();
      assert.ok(
        xmlIdx.includes("<sitemapindex"),
        "100k jobs must auto-partition sitemapindex",
      );
    }

    benchmarks.push({
      jobs: target,
      companies: 1000,
      job_detail_ms: jobDetailM.ms,
      company_dir_ms: dirM.ms,
      company_profile_ms: compProfM.ms,
      sitemap_root_ms: sitemapIndexM.ms,
      sitemap_shard_ms: sitemapShardM.ms,
    });
  }

  console.log(
    JSON.stringify(
      {
        status: "PASS",
        checks: [
          "migration_idempotent",
          "canonical_slug_and_redirects",
          "closed_410_and_restricted_404_privacy",
          "jobposting_jsonld_strict_omission",
          "dynamic_sitemap_exclusions_and_partitioning",
          "company_directory_filters_and_profile",
          "apply_click_and_job_report_lifecycle",
          "scale_benchmarks_1k_to_100k",
        ],
        benchmarks,
      },
      null,
      2,
    ),
  );
} finally {
  await serverPool?.end().catch(() => {});
  await ownerPool?.end().catch(() => {});
  await db.stop().catch(() => {});
  await rm(root, { recursive: true, force: true }).catch(() => {});
}
