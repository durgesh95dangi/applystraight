import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { Miniflare, convertV4MiniflareOptions, Log, LogLevel } from "miniflare";
import { migrate } from "./migrate.mjs";
import { leverPosting, ashbyPosting } from "../tests/fixtures/providers.ts";

// Independent test cluster; never reads a hosted connection string or local accounts.
const root = await mkdtemp(join(tmpdir(), "directapply-worker-security-"));
const password = randomBytes(32).toString("hex");
const db = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port: 55435,
  user: "postgres",
  password,
  persistent: false,
  authMethod: "scram-sha-256",
  autoRehydrateSymlinks: true,
  postgresFlags: ["-h", "127.0.0.1"],
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});
let pool, mf;
try {
  await db.initialise();
  await db.start();
  pool = new Pool({
    host: "127.0.0.1",
    port: 55435,
    user: "postgres",
    password,
    database: "postgres",
  });
  await migrate(pool);
  const bundle = join(root, "bundle");
  await promisify(execFile)(
    process.execPath,
    [
      "node_modules/wrangler/bin/wrangler.js",
      "deploy",
      "--dry-run",
      "--outdir",
      bundle,
    ],
    {
      env: { ...process.env, WRANGLER_LOG_PATH: join(root, "wrangler.log") },
    },
  );
  const origin = "https://worker.test";
  let mail,
    assetRequests = 0;
  const html = await readFile("dist/index.html", "utf8");
  mf = new Miniflare(
    convertV4MiniflareOptions({
      log: new Log(LogLevel.ERROR),
      workers: [
        {
          name: "admin-security",
          modules: true,
          // Load the exact emitted bundle inline: file-based module roots on
          // Windows temp paths can fail during workerd startup.
          script: await readFile(join(bundle, "worker.js"), "utf8"),
          compatibilityDate: "2026-11-29",
          bindings: {
            BETTER_AUTH_URL: origin,
            BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
            DATABASE_URL: `postgresql://postgres:${password}@127.0.0.1:55435/postgres?options=-c%20role%3Ddirectapply_server`,
            RESEND_API_KEY: "worker-test-only",
            EMAIL_FROM: "qa@example.test",
          },
          serviceBindings: {
            ASSETS: async () => {
              assetRequests++;
              return new Response(html, {
                headers: { "Content-Type": "text/html" },
              });
            },
          },
          outboundService: async (request) => {
            const endpoint = new URL(request.url),
              site = endpoint.pathname.split("/").filter(Boolean)[2];
            if (site?.startsWith("worker-provider"))
              return Response.json(
                endpoint.hostname.endsWith("lever.co")
                  ? [leverPosting(1, site), leverPosting(2, site)]
                  : {
                      jobs: [
                        ashbyPosting(1, site),
                        ashbyPosting(2, site),
                        ashbyPosting(3, site, { isListed: false }),
                      ],
                    },
              );
            if (
              [
                "boards-api.greenhouse.io",
                "api.lever.co",
                "api.eu.lever.co",
                "api.ashbyhq.com",
              ].includes(new URL(request.url).hostname)
            )
              return Response.json(
                new URL(request.url).hostname.endsWith("lever.co")
                  ? []
                  : { jobs: [] },
              );
            if (request.url === "https://api.resend.com/emails") {
              mail = await request.json();
              return Response.json({ id: randomUUID() });
            }
            return new Response(null, { status: 404 });
          },
        },
        {
          name: "unconfigured-security",
          modules: true,
          script: await readFile(join(bundle, "worker.js"), "utf8"),
          compatibilityDate: "2026-11-29",
          serviceBindings: { ASSETS: async () => new Response("Public asset") },
        },
      ],
    }),
  );
  const fetch = (path, data, cookie) =>
    mf.dispatchFetch(origin + path, {
      method: data ? "POST" : "GET",
      redirect: "manual",
      headers: {
        origin,
        "Content-Type": "application/json",
        "cf-connecting-ip": "192.0.2.44",
        ...(cookie ? { cookie } : {}),
      },
      ...(data ? { body: JSON.stringify(data) } : {}),
    });
  const unconfigured = await mf.getWorker("unconfigured-security");
  const missingSecrets = await unconfigured.fetch(
    origin + "/api/admin/session",
  );
  assert.equal(missingSecrets.status, 503);
  assert.deepEqual(await missingSecrets.json(), {
    error: "Authentication needs server configuration.",
  });
  assert.equal((await unconfigured.fetch(origin + "/")).status, 200);
  assert.equal((await fetch("/admin/dashboard")).status, 302);
  assert.equal(
    assetRequests,
    0,
    "unauthorized documents must not reach assets",
  );
  assert.equal((await fetch("/api/admin/session")).status, 401);
  assert.equal(
    (await fetch("/api/admin/intelligence/configuration")).status,
    401,
  );
  assert.equal((await fetch("/admin%2Fdashboard")).status, 302);
  assert.equal((await fetch("/admin/login")).status, 200);
  assert.equal(assetRequests, 1);
  const modulePaths = [
    "/admin/companies",
    "/admin/jobs",
    "/admin/integrations",
    "/admin/sync",
    "/admin/normalization",
    "/admin/intelligence",
    "/admin/users",
    "/admin/audit-logs",
    "/admin/settings",
  ];
  for (const path of modulePaths) assert.equal((await fetch(path)).status, 302);
  // Public pages through the Worker.
  assert.equal((await fetch("/")).status, 200);
  for (const [path, text] of [
    ["/jobs", "All roles"],
    ["/jobs/product-designer", "Product designer jobs"],
    ["/about", "About ApplyStraight"],
    ["/llms.txt", "# ApplyStraight"],
    ["/sitemap.xml", "<sitemapindex"],
  ]) {
    const response = await fetch(path);
    assert.equal(response.status, 200, path);
    assert((await response.text()).includes(text), path);
  }
  assert.equal((await fetch("/no-such-page-xyz")).status, 404);
  const email = `${randomUUID()}@example.test`,
    pass = randomBytes(24).toString("hex");
  const signup = await fetch("/api/auth/sign-up/email", {
    name: "Worker Security Test",
    email,
    password: pass,
  });
  assert.equal(signup.status, 200);
  const user = (await signup.json()).user;
  assert.equal(user.role, "user");
  assert.equal(mail.to[0], email);
  const link = new URL(mail.text.split("\n")[2]);
  const token = new URLSearchParams(link.hash.slice(1)).get("token");
  assert.equal(
    (await fetch("/api/auth/verify-email?token=" + encodeURIComponent(token)))
      .status,
    200,
  );
  async function login() {
    const response = await fetch("/api/auth/sign-in/email", {
      email,
      password: pass,
    });
    assert.equal(response.status, 200);
    assert(
      response.headers
        .getSetCookie()
        .some(
          (c) =>
            c.includes("session_token") &&
            /; Secure/i.test(c) &&
            /; HttpOnly/i.test(c),
        ),
    );
    return response.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
  }
  assert.equal((await fetch("/api/customer/profile")).status, 401);
  const workerGuestSession = await fetch("/api/customer/session");
  assert.equal(workerGuestSession.status, 200);
  assert.deepEqual(await workerGuestSession.json(), { authenticated: false });
  assert.equal((await fetch("/robots.txt")).status, 200);
  assert.equal((await fetch("/sitemap.xml")).status, 200);
  assert.equal((await fetch("/login")).status, 200);

  let cookie = await login();
  assert.equal((await fetch("/admin/dashboard", null, cookie)).status, 403);
  assert.equal((await fetch("/api/admin/session", null, cookie)).status, 403);
  for (const path of modulePaths)
    assert.equal((await fetch(path, null, cookie)).status, 403);

  const workerCustSession = await fetch("/api/customer/session", null, cookie);
  assert.equal(workerCustSession.status, 200);
  const workerCustBody = await workerCustSession.json();
  assert.equal(workerCustBody.authenticated, true);
  assert.equal(workerCustBody.profile.onboarding_status, "not_started");
  assert.equal(
    (await fetch("/api/customer/taxonomy/roles?q=Product", null, cookie))
      .status,
    200,
  );
  assert.equal(
    (await fetch("/api/customer/taxonomy/locations?q=United", null, cookie))
      .status,
    200,
  );
  const crossOriginOnboarding = await mf.dispatchFetch(
    origin + "/api/customer/onboarding/complete",
    {
      method: "POST",
      headers: {
        origin: "https://untrusted.test",
        "Content-Type": "application/json",
        "cf-connecting-ip": "192.0.2.44",
        cookie,
      },
      body: JSON.stringify({ open_to_any_role: true }),
    },
  );
  assert.equal(crossOriginOnboarding.status, 403);
  const workerOnboardingPatch = await mf.dispatchFetch(
    origin + "/api/customer/onboarding",
    {
      method: "PATCH",
      headers: {
        origin,
        "Content-Type": "application/json",
        "cf-connecting-ip": "192.0.2.44",
        cookie,
      },
      body: JSON.stringify({
        onboarding_current_step: 2,
        open_to_any_role: true,
      }),
    },
  );
  assert.equal(workerOnboardingPatch.status, 200);
  const workerComplete = await fetch(
    "/api/customer/onboarding/complete",
    {
      open_to_any_role: true,
      open_to_any_location: true,
      experience_level: "mid",
    },
    cookie,
  );
  assert.equal(workerComplete.status, 200);
  assert.equal(
    (await workerComplete.json()).profile.onboarding_status,
    "completed",
  );
  const workerProfilePatch = await mf.dispatchFetch(
    origin + "/api/customer/profile",
    {
      method: "PATCH",
      headers: {
        origin,
        "Content-Type": "application/json",
        "cf-connecting-ip": "192.0.2.44",
        cookie,
      },
      body: JSON.stringify({ display_name: "Worker Customer" }),
    },
  );
  assert.equal(workerProfilePatch.status, 200);
  const workerAccount = await fetch("/api/customer/account", null, cookie);
  assert.equal(workerAccount.status, 200);
  assert.equal((await workerAccount.json()).account_deletion_supported, false);
  await pool.query(
    "update directapply_auth.\"user\" set role='admin' where id=$1",
    [user.id],
  );
  assert.equal((await fetch("/api/admin/session", null, cookie)).status, 401);
  cookie = await login();
  const dashboard = await fetch("/admin/dashboard", null, cookie);
  assert.equal(dashboard.status, 200);
  assert.equal(dashboard.headers.get("cache-control"), "no-store");
  for (const path of modulePaths)
    assert.equal((await fetch(path, null, cookie)).status, 200);
  const session = await fetch("/api/admin/session", null, cookie);
  const intelligenceConfig = await fetch(
    "/api/admin/intelligence/configuration",
    null,
    cookie,
  );
  assert.equal(intelligenceConfig.status, 200);
  const intelligence = await intelligenceConfig.json();
  assert.ok(intelligence.roles.length >= 374);
  assert.ok(intelligence.skills.length >= 332);
  const intelligenceTest = await fetch(
    "/api/admin/intelligence/test",
    {
      title: "Product Designer",
      description: "SolidWorks, CAD and manufacturing.",
    },
    cookie,
  );
  assert.equal(intelligenceTest.status, 200);
  assert.equal(
    (await intelligenceTest.json()).assigned[0].role_id,
    "industrial-designer",
  );
  assert.equal(session.status, 200);
  assert.equal((await session.json()).user.role, "admin");
  const created = await fetch(
    "/api/admin/companies",
    {
      name: "Worker Company QA",
      website_url: `https://${randomUUID()}.example.com`,
      internal_notes: "Worker-only private fixture",
    },
    cookie,
  );
  assert.equal(created.status, 201);
  const company = await created.json();
  assert.equal(company.created_by, user.id);
  assert.equal(
    (await fetch(`/api/admin/companies/${company.id}`, null, cookie)).status,
    200,
  );
  const updated = await mf.dispatchFetch(
    origin + `/api/admin/companies/${company.id}`,
    {
      method: "PATCH",
      headers: { origin, "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        status: "inactive",
        expected_version: company.version,
      }),
    },
  );
  assert.equal(updated.status, 200);
  const inactiveCompany = await updated.json();
  assert.equal(inactiveCompany.status, "inactive");
  const companyDashboard = await fetch("/api/admin/dashboard", null, cookie);
  assert.equal((await companyDashboard.json()).summary.total, 1);
  const boardConfig = {
    company_id: company.id,
    board_name: "Worker ATS QA",
    provider: "greenhouse",
    board_identifier: `qa-${randomUUID()}`,
    api_region: "global",
    board_url: "",
    is_enabled: true,
  };
  const preview = await fetch(
    "/api/admin/ats/test",
    {
      provider: boardConfig.provider,
      board_identifier: boardConfig.board_identifier,
      api_region: boardConfig.api_region,
    },
    cookie,
  );
  assert.equal(preview.status, 200);
  const verification = await preview.json();
  assert.equal(verification.result.status, "connected");
  assert.equal(verification.result.job_count, 0);
  const boardResponse = await fetch(
    "/api/admin/boards",
    { ...boardConfig, verification_receipt: verification.verification_receipt },
    cookie,
  );
  assert.equal(boardResponse.status, 201);
  const board = await boardResponse.json();
  assert.equal(board.connection_status, "connected");
  assert.equal(board.last_test_job_count, 0);
  const extract = () =>
    fetch(
      `/api/admin/boards/${board.id}/extract`,
      { expected_version: board.version },
      cookie,
    );
  assert.equal((await extract()).status, 409);
  const activated = await mf.dispatchFetch(
    origin + `/api/admin/companies/${company.id}`,
    {
      method: "PATCH",
      headers: { origin, "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        status: "active",
        expected_version: inactiveCompany.version,
      }),
    },
  );
  assert.equal(activated.status, 200);
  const extraction = await extract();
  assert.equal(extraction.status, 200);
  const run = await extraction.json();
  assert.equal(run.status, "success");
  assert.equal(run.received, 0);
  assert.equal(run.snapshot_complete, true);
  const normalizationConfiguration = await fetch(
    "/api/admin/normalization/configuration",
    null,
    cookie,
  );
  assert.equal(normalizationConfiguration.status, 200);
  assert.ok(
    (await normalizationConfiguration.json()).snapshot.rules.length > 100,
  );
  const playground = await fetch(
    "/api/admin/normalization/playground",
    {
      input: {
        title: "Sr. UX Designer",
        location_raw: "Remote — India only",
        description_html: "<h2>Safe content</h2><script>evil()</script>",
      },
    },
    cookie,
  );
  assert.equal(playground.status, 200);
  const normalizedSample = await playground.json();
  assert.equal(normalizedSample.jobs[0].normalized_role, "UX Designer");
  assert.equal(
    normalizedSample.jobs[0].remote_eligibility,
    "country_restricted",
  );
  assert.ok(
    !normalizedSample.jobs[0].description_html_sanitized.includes("script"),
  );
  const normalizedExtraction = await fetch(
    "/api/admin/normalization/extractions/" + run.normalization_preview_id,
    {},
    cookie,
  );
  assert.equal(normalizedExtraction.status, 200);
  assert.equal((await normalizedExtraction.json()).snapshot_complete, true);
  const ingestion = await fetch(
    `/api/admin/boards/${board.id}/import`,
    { expected_version: board.version },
    cookie,
  );
  assert.equal(ingestion.status, 200);
  const storedRun = await ingestion.json();
  assert.equal(storedRun.status, "completed");
  assert.equal(storedRun.new_jobs, 0);
  assert.equal(storedRun.snapshot_complete, true);
  const stored = await fetch("/api/admin/jobs", null, cookie);
  assert.equal(stored.status, 200);
  assert.equal((await stored.json()).total, 0);
  const history = await fetch("/api/admin/ingestions", null, cookie);
  assert.equal(history.status, 200);
  assert.equal((await history.json()).items[0].id, storedRun.id);
  assert.equal((await fetch("/api/admin/jobs")).status, 401);
  const manualCreated = await fetch(
    "/api/admin/jobs",
    {
      company_id: company.id,
      input: {
        title: "Worker Manual Engineer",
        description_html: "<p>Build safely.</p><script>evil()</script>",
        location_raw: "London, UK; Berlin, Germany",
        apply_url: "https://careers.example.com/worker-role",
      },
      selections: {},
      visibility_status: "draft",
    },
    cookie,
  );
  assert.equal(manualCreated.status, 201);
  let manualJob = await manualCreated.json();
  assert.equal(manualJob.job.source_provider, "manual");
  assert.equal(manualJob.job.board_id, null);
  assert.equal(manualJob.effective.locations.length, 2);
  assert.ok(!manualJob.effective.description_html_sanitized.includes("script"));
  const publication = await fetch(
    `/api/admin/jobs/${manualJob.job.id}/actions`,
    {
      action: "publish",
      expected_version: manualJob.job.version,
      reason: "Worker publication verification",
    },
    cookie,
  );
  assert.equal(publication.status, 200);
  manualJob = await publication.json();
  assert.equal(manualJob.job.is_customer_eligible, true);
  const observation = manualJob.job.last_seen_at;
  const renormalized = await fetch(
    `/api/admin/jobs/${manualJob.job.id}/actions`,
    {
      action: "renormalize",
      expected_version: manualJob.job.version,
      reason: "Worker stored normalization verification",
    },
    cookie,
  );
  assert.equal(renormalized.status, 200);
  manualJob = await renormalized.json();
  assert.equal(manualJob.job.last_seen_at, observation);
  const correction = await fetch(
    `/api/admin/jobs/${manualJob.job.id}/overrides`,
    {
      expected_version: manualJob.job.version,
      values: { workplace_type: "remote" },
      reason: "Worker correction verification",
    },
    cookie,
  );
  assert.equal(correction.status, 200);
  manualJob = await correction.json();
  assert.equal(manualJob.effective.workplace_type, "remote");

  // Step 14 Worker-runtime checks: public discovery + cache invalidation + 401/405 guards
  const workerPublicJobs = await fetch("/api/jobs?q=Worker+Manual");
  assert.equal(workerPublicJobs.status, 200);
  const workerPublicBody = await workerPublicJobs.json();
  assert.equal(workerPublicBody.total, 1);
  assert.equal(workerPublicBody.items[0].id, manualJob.job.id);
  assert.equal(workerPublicBody.items[0].workplace_type, "remote");
  assert.equal("admin_notes" in workerPublicBody.items[0], false);
  const workerFacets = await fetch("/api/jobs/filters");
  assert.equal(workerFacets.status, 200);
  assert((await workerFacets.json()).total_eligible_jobs >= 1);
  assert.equal((await fetch("/api/jobs/recent")).status, 200);
  assert.equal((await fetch("/api/jobs/suggestions?q=Worker")).status, 200);
  assert.equal((await fetch("/api/jobs", { bad: true })).status, 405);
  assert.equal((await fetch("/api/customer/jobs/recommended")).status, 401);
  assert.equal(
    (await fetch("/api/admin/intelligence/matching", null, cookie)).status,
    200,
  );
  assert.equal(
    (await fetch(`/api/admin/jobs/${manualJob.job.id}/source`)).status,
    401,
  );
  assert.equal(
    (await (await fetch("/api/admin/dashboard", null, cookie)).json())
      .extraction_activity[0].event,
    "ats.extraction_success",
  );
  assert.equal(
    (await fetch(`/api/admin/boards/${board.id}`, null, cookie)).status,
    200,
  );
  assert.equal(
    (await (await fetch("/api/admin/dashboard", null, cookie)).json()).boards
      .summary.connected,
    1,
  );
  assert.equal((await fetch("/api/admin/boards")).status, 401);
  for (const [provider, region] of [
    ["lever", "global"],
    ["lever", "eu"],
    ["ashby", "global"],
  ]) {
    await pool.query('delete from directapply_auth."rateLimit"');
    const createdBoard = await fetch(
      "/api/admin/boards",
      {
        company_id: company.id,
        provider,
        api_region: region,
        board_identifier: "worker-provider-" + provider + "-" + region,
        board_name: provider + " " + region,
        board_url: "",
        is_enabled: true,
      },
      cookie,
    );
    assert.equal(createdBoard.status, 201);
    let integration = await createdBoard.json();
    const tested = await fetch(
      "/api/admin/boards/" + integration.id + "/test",
      { expected_version: integration.version },
      cookie,
    );
    assert.equal(tested.status, 200);
    integration = (await tested.json()).board;
    assert.equal(integration.connection_status, "connected");
    const extracted = await fetch(
      "/api/admin/boards/" + integration.id + "/extract",
      { expected_version: integration.version },
      cookie,
    );
    assert.equal(extracted.status, 200);
    const preview = await extracted.json();
    assert.equal(preview.status, "success");
    assert.equal(preview.extracted, 2);
    assert.equal(preview.excluded_records, provider === "ashby" ? 1 : 0);
    const normalized = await fetch(
      "/api/admin/normalization/extractions/" +
        preview.normalization_preview_id,
      {},
      cookie,
    );
    assert.equal(normalized.status, 200);
    assert.equal((await normalized.json()).jobs.length, 2);
    const imported = await fetch(
      "/api/admin/boards/" + integration.id + "/import",
      { expected_version: integration.version },
      cookie,
    );
    assert.equal(imported.status, 200);
    const storedProvider = await imported.json();
    assert.equal(storedProvider.status, "completed");
    assert.equal(storedProvider.new_jobs, provider === "ashby" ? 2 : 0);
    assert.equal(storedProvider.excluded_records, provider === "ashby" ? 1 : 2);
    const repeated = await fetch(
      "/api/admin/boards/" + integration.id + "/import",
      { expected_version: integration.version },
      cookie,
    );
    assert.equal(repeated.status, 200);
    assert.equal(
      (await repeated.json()).unchanged_jobs,
      storedProvider.new_jobs,
    );
  }
  for (const path of [
    "company-imports",
    "company-imports/template",
    "monitoring",
    "monitoring/alerts",
    "users",
    "audit-logs",
    "settings",
    "exports/companies",
    "exports/boards",
    "exports/synchronization",
    "exports/quality",
  ]) {
    assert.equal(
      (await fetch("/api/admin/" + path, null, cookie)).status,
      200,
      path,
    );
    assert.equal((await fetch("/api/admin/" + path)).status, 401, path);
  }
  assert.equal((await fetch("/api/admin/companies")).status, 401);
  assert.equal(
    (await fetch("/api/auth/admin/list-users", null, cookie)).status,
    403,
  );
  await assert.rejects(
    () =>
      pool.query('update directapply_auth."user" set banned=true where id=$1', [
        user.id,
      ]),
    (e) => e.code === "23514",
  );
  await pool.query(
    `insert into directapply_auth."user"(id,name,email,"emailVerified",role) values($1,'Backup administrator',$2,true,'admin')`,
    [randomUUID(), "backup-" + randomUUID() + "@example.test"],
  );
  await pool.query(
    "update directapply_auth.\"user\" set role='user' where id=$1",
    [user.id],
  );
  assert.equal((await fetch("/api/admin/session", null, cookie)).status, 401);
  assert.equal((await fetch("/api/admin/companies", null, cookie)).status, 401);
  await pool.query('delete from directapply_auth."rateLimit"');
  cookie = await login();
  const workerCustRecs = await fetch(
    "/api/customer/jobs/recommended",
    null,
    cookie,
  );
  assert.equal(workerCustRecs.status, 200);
  const workerRecBody = await workerCustRecs.json();
  assert.equal(workerRecBody.weights_version, 1);
  assert(
    workerRecBody.exact_matches.some(
      (item) => item.title === "Worker Manual Engineer",
    ),
  );

  // Step 15 Worker-runtime checks: public job detail, company directory, clicks, reports, SEO & sitemaps
  const workerDetailRes = await fetch(`/api/jobs/${manualJob.job.id}`);
  assert.equal(workerDetailRes.status, 200);
  const workerDetail = await workerDetailRes.json();
  assert.equal(workerDetail.job.id, manualJob.job.id);
  assert.equal(workerDetail.job.title, "Worker Manual Engineer");
  assert.ok(!workerDetail.job.description_html?.includes("script"));

  const workerCompaniesRes = await fetch("/api/companies");
  assert.equal(workerCompaniesRes.status, 200);
  const workerCompanies = await workerCompaniesRes.json();
  assert(workerCompanies.items.some((item) => item.slug === company.slug));

  const workerCompanyJobsRes = await fetch(
    `/api/companies/${company.slug}/jobs`,
  );
  assert.equal(workerCompanyJobsRes.status, 200);
  assert(
    (await workerCompanyJobsRes.json()).items.some(
      (item) => item.id === manualJob.job.id,
    ),
  );

  const workerClickRes = await fetch(
    `/api/jobs/${manualJob.job.id}/apply-click`,
    {
      source_context: "job_detail",
    },
  );
  assert.equal(workerClickRes.status, 202);

  const workerReportRes = await fetch(`/api/jobs/${manualJob.job.id}/report`, {
    reason: "incorrect_location",
    description: "Worker runtime report verification",
  });
  assert.equal(workerReportRes.status, 201);

  const workerSitemapRes = await fetch("/sitemaps/jobs-1.xml");
  assert.equal(workerSitemapRes.status, 200);
  const workerSitemapXml = await workerSitemapRes.text();
  assert(workerSitemapXml.includes("<urlset"));
  assert(workerSitemapXml.includes(manualJob.job.id));
  assert(!workerSitemapXml.includes("/companies/"));

  const workerSeoDoc = await mf.dispatchFetch(
    `${origin}/jobs/${workerDetail.job.slug}`,
    { headers: { accept: "text/html" } },
  );
  assert.equal(workerSeoDoc.status, 200);
  const workerSeoHtml = await workerSeoDoc.text();
  assert(workerSeoHtml.includes("Worker Manual Engineer"));
  assert(workerSeoHtml.includes('rel="canonical"'));

  const workerMissingDoc = await mf.dispatchFetch(
    `${origin}/jobs/missing-${randomUUID()}`,
    { headers: { accept: "text/html" } },
  );
  assert.equal(workerMissingDoc.status, 404);

  console.log(
    "Workers-runtime checks passed: authentication/roles, company/ATS, Greenhouse, Lever global/EU and Ashby extraction/normalization/ingestion/idempotence, exclusions, permanent history/listing, manual jobs/publication/overrides, customer discovery/companies/reporting/SEO/sitemap, dashboard, Origin guards, HTTPS cookies and role revocation.",
  );
} finally {
  if (mf) await mf.dispose();
  if (pool) await pool.end();
  await db.stop();
}
