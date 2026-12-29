import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { startWebRuntime } from "../server/web-runtime.mjs";
import { webConfiguration } from "../server/runtime-config.mjs";
import { provisionRuntimeLogins } from "./provision-runtime-logins.mjs";
import { SAMPLE_TESTIMONIALS } from "./sample-testimonials.mjs";
import { TESTIMONIALS } from "../src/shared/reviews.ts";

const started = Date.now(),
  root = await mkdtemp(join(tmpdir(), "directapply-step16-runtime-"));
const password = randomBytes(32).toString("hex"),
  webPassword = randomBytes(32).toString("hex"),
  workerPassword = randomBytes(32).toString("hex");
const role = "directapply_web";
const postgres = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port: 55458,
  user: "postgres",
  password,
  persistent: false,
  authMethod: "scram-sha-256",
  postgresFlags: ["-h", "127.0.0.1"],
  autoRehydrateSymlinks: true,
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});
const report = {
  started_at: new Date(started).toISOString(),
  environment:
    "Disposable PostgreSQL; built Vite assets; real Node production adapter; email transport stub",
  checks: [],
};
let owner, runtime;
const logs = [],
  mails = [];
const origin = "https://runtime.example.test",
  network = "http://127.0.0.1:5199";
function passed(name) {
  report.checks.push({ name, status: "passed" });
}
try {
  await postgres.initialise();
  await postgres.start();
  owner = new Pool({
    host: "127.0.0.1",
    port: 55458,
    user: "postgres",
    password,
    database: "postgres",
  });
  await migrate(owner);
  await migrate(owner);
  passed("Clean migrations and replay");
  await provisionRuntimeLogins(owner, {
    web: webPassword,
    worker: workerPassword,
  });
  await provisionRuntimeLogins(owner, {
    web: randomBytes(32).toString("hex"),
    worker: randomBytes(32).toString("hex"),
  });
  passed(
    "Runtime logins provision and replay without rotating existing passwords",
  );
  await assert.rejects(
    provisionRuntimeLogins(owner, { web: "short", worker: workerPassword }),
    /at least 32/,
  );
  await owner.query("alter role directapply_web createdb");
  await assert.rejects(
    provisionRuntimeLogins(owner, { web: webPassword, worker: workerPassword }),
    /Refusing to reuse privileged/,
  );
  await owner.query("alter role directapply_web nocreatedb");
  passed(
    "Provisioning rejects short passwords and elevated existing runtime logins",
  );
  const env = {
    NODE_ENV: "production",
    PORT: "5199",
    HOST: "127.0.0.1",
    BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    DATABASE_URL: `postgresql://${role}:${webPassword}@127.0.0.1:55458/postgres`,
    RESEND_API_KEY: "re_" + randomBytes(24).toString("hex"),
    EMAIL_FROM: "qa@example.test",
  };
  for (const field of [
    "DATABASE_URL",
    "BETTER_AUTH_URL",
    "BETTER_AUTH_SECRET",
    "RESEND_API_KEY",
    "EMAIL_FROM",
  ])
    assert.throws(() => webConfiguration({ ...env, [field]: "" }));
  assert.throws(() =>
    webConfiguration({ ...env, BETTER_AUTH_URL: "http://example.com" }),
  );
  assert.throws(() =>
    webConfiguration({ ...env, BETTER_AUTH_SECRET: "short" }),
  );
  assert.throws(() =>
    webConfiguration({
      ...env,
      BETTER_AUTH_URL: "https://user:password@example.com",
    }),
  );
  passed(
    "Startup rejects missing secrets, insecure public origins and invalid configuration",
  );
  await assert.rejects(
    () =>
      startWebRuntime({
        env: {
          ...env,
          DATABASE_URL: `postgresql://postgres:${password}@127.0.0.1:55458/postgres`,
        },
        sendMail: async () => {},
      }),
    /dedicated unprivileged/,
  );
  passed("Production adapter refuses owner/superuser database credentials");
  runtime = await startWebRuntime({
    env,
    sendMail: async (message) => {
      mails.push(message);
    },
    log: (...event) => logs.push(event),
  });
  for (const path of ["/health/live", "/health/ready", "/api/auth/ok"]) {
    const response = await fetch(network + path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.match(response.headers.get("x-request-id"), /^[\da-f-]{36}$/);
  }
  passed("Liveness, database readiness, auth dispatch and correlation IDs");
  for (const path of ["/api/admin/companies", "/api/customer/profile"])
    assert.equal((await fetch(network + path)).status, 401);
  const denied = await fetch(network + "/admin/dashboard", {
    redirect: "manual",
  });
  assert.equal(denied.status, 302);
  assert.match(denied.headers.get("location"), /\/admin\/login/);
  passed(
    "Protected administrator documents and customer/admin APIs retain server authorization",
  );
  const home = await fetch(network + "/", {
    headers: { Host: "untrusted.example.test" },
  });
  const html = await home.text();
  assert.equal(home.status, 200);
  assert(!html.includes("/@vite/client"));
  assert(!html.includes("untrusted.example.test"));
  // Made-up testimonials are for `npm run dev` only; no entry may be one.
  assert(!TESTIMONIALS.some((item) => item.sample));
  assert(!/sample preview/i.test(html));
  assert(!SAMPLE_TESTIMONIALS.some((item) => html.includes(item.text)));
  const asset = (await readdir("dist/assets")).find((name) =>
    name.endsWith(".js"),
  );
  const assetResponse = await fetch(network + "/assets/" + asset);
  assert.equal(assetResponse.status, 200);
  assert.match(assetResponse.headers.get("content-type"), /javascript/);
  assert.match(assetResponse.headers.get("cache-control"), /immutable/);
  assert.equal(assetResponse.headers.get("x-frame-options"), "DENY");
  assert.equal(assetResponse.headers.get("referrer-policy"), "no-referrer");
  assert.equal((await fetch(network + "/assets/nonexistent.js")).status, 404);
  passed(
    "Built assets, production document/SEO dispatch, host isolation and missing-asset handling",
  );
  // Public pages, read with the unprivileged runtime login.
  assert(html.includes('href="/jobs"'));
  assert(html.includes('"FAQPage"'));
  for (const [path, type, text] of [
    ["/jobs", /text\/html/, "All roles"],
    [
      "/jobs/product-designer/remote",
      /text\/html/,
      "Remote product designer jobs",
    ],
    ["/about", /text\/html/, "About ApplyStraight"],
    ["/alternatives/wellfound", /text\/html/, "Wellfound"],
    ["/llms.txt", /text\/plain/, "# ApplyStraight"],
    ["/robots.txt", /text\/plain/, "OAI-SearchBot"],
    ["/sitemap.xml", /xml/, "<sitemapindex"],
    ["/sitemaps/static.xml", /xml/, "/how-it-works"],
  ]) {
    const response = await fetch(network + path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-type"), type, path);
    assert((await response.text()).includes(text), path);
  }
  for (const file of ["/og.png", "/logo.png", "/home/pages.css"])
    assert.equal((await fetch(network + file)).status, 200, file);
  passed("Role pages, content pages, llms.txt, robots, sitemaps and images");
  const missing = await fetch(network + "/no-such-page-xyz");
  assert.equal(missing.status, 404);
  assert((await missing.text()).includes("This page isn’t here"));
  assert.equal((await fetch(network + "/prerender.json")).status, 404);
  for (const path of ["/pricing", "/terms", "/privacy", "/refund-policy"]) {
    const response = await fetch(network + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("x-robots-tag"), null, path);
    assert.match(await response.text(), /<h1[ >]/, path);
  }
  for (const path of ["/login", "/welcome", "/onboarding", "/admin/login"]) {
    const response = await fetch(network + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("x-robots-tag"), "noindex", path);
  }
  for (const path of ["/index.html", "/home/index.html"]) {
    const copy = await fetch(network + path, { redirect: "manual" });
    assert.equal(copy.status, 301, path);
    assert.equal(copy.headers.get("location"), "/", path);
  }
  const favicon = await fetch(network + "/favicon.ico");
  assert.equal(favicon.status, 200);
  assert.equal(favicon.headers.get("content-type"), "image/x-icon");
  passed("Real 404, prerendered pages, noindex private screens and favicon");
  const email = randomUUID() + "@example.test",
    accountPassword = randomBytes(24).toString("hex") + "Aa1!";
  async function post(path, body, cookie, requestOrigin = origin) {
    return fetch(network + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: requestOrigin,
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: JSON.stringify(body),
    });
  }
  const signup = await post("/api/auth/sign-up/email", {
    name: "Runtime QA",
    email,
    password: accountPassword,
  });
  assert.equal(signup.status, 200);
  const { user } = await signup.json();
  assert.equal(user.role, "user");
  assert.equal(mails.length, 1);
  assert.equal(new URL(mails[0].url).origin, origin);
  await owner.query(
    'update directapply_auth."user" set "emailVerified"=true where id=$1',
    [user.id],
  );
  const signedIn = await post("/api/auth/sign-in/email", {
    email,
    password: accountPassword,
  });
  assert.equal(signedIn.status, 200);
  const cookies = signedIn.headers.getSetCookie();
  assert(cookies.length > 0);
  assert(
    cookies.some(
      (cookie) =>
        /HttpOnly/i.test(cookie) &&
        /Secure/i.test(cookie) &&
        /SameSite=Lax/i.test(cookie),
    ),
  );
  let cookie = cookies.map((value) => value.split(";")[0]).join("; ");
  assert.equal(
    (
      await fetch(network + "/api/admin/companies", {
        headers: { Cookie: cookie },
      })
    ).status,
    403,
  );
  await owner.query(
    "update directapply_auth.\"user\" set role='admin' where id=$1",
    [user.id],
  );
  assert.equal(
    (
      await fetch(network + "/api/admin/companies", {
        headers: { Cookie: cookie },
      })
    ).status,
    401,
  );
  const adminSignIn = await post("/api/auth/sign-in/email", {
    email,
    password: accountPassword,
  });
  assert.equal(adminSignIn.status, 200);
  cookie = adminSignIn.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  assert.equal(
    (
      await fetch(network + "/api/admin/companies", {
        headers: { Cookie: cookie },
      })
    ).status,
    200,
  );
  const csrf = await post(
    "/api/admin/companies",
    { name: "Should not exist" },
    cookie,
    "https://untrusted.example.test",
  );
  assert.equal(csrf.status, 403);
  for (const path of ["/", "/explore", "/login", "/pricing"]) {
    const sent = await fetch(network + path, {
      redirect: "manual",
      headers: { cookie },
    });
    assert.equal(sent.status, 302, path);
    assert.equal(sent.headers.get("location"), "/admin/dashboard", path);
  }
  passed(
    "Real signup/sign-in, HTTPS cookies, role-change session revocation, fresh admin login and CSRF through Node HTTP",
  );
  const createdCompany = await post(
    "/api/admin/companies",
    {
      name: "Standalone PostgreSQL QA",
      website_url: "https://standalone.example.test",
      internal_notes: "STANDALONE_PRIVATE_COMPANY_NOTE",
    },
    cookie,
  );
  assert.equal(createdCompany.status, 201);
  const company = await createdCompany.json();
  for (const key of [company.id, company.slug]) {
    const response = await fetch(network + `/api/companies/${key}`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.company.id, company.id);
    assert.equal(body.company.active_job_count, 0);
    for (const privateField of [
      "internal_notes",
      "created_by",
      "version",
      "metrics",
      "boards",
    ])
      assert.equal(privateField in body.company, false);
    assert(!JSON.stringify(body).includes("STANDALONE_PRIVATE_COMPANY_NOTE"));
  }
  const companyPage = await fetch(network + `/companies/${company.slug}`);
  assert.equal(companyPage.status, 200);
  assert(
    !(await companyPage.text()).includes("STANDALONE_PRIVATE_COMPANY_NOTE"),
  );
  passed(
    "Administrator company write, public ID/slug projection and company SEO through the same Node server",
  );
  const createdJobRes = await post(
    "/api/admin/jobs",
    {
      company_id: company.id,
      input: {
        title: "Standalone Software Engineer",
        description_html:
          "<p>Build core PostgreSQL pipelines.<script>window.__xss=1</script></p>",
        location_raw: "Austin, United States",
        apply_url: "https://standalone.example.test/jobs/product-engineer",
        source_published_at: new Date().toISOString(),
      },
      selections: {
        workplace_type: "hybrid",
        employment_type: "full_time",
        seniority_level: "senior",
      },
      visibility_status: "draft",
      internal_notes: "STANDALONE_PRIVATE_JOB_NOTE",
    },
    cookie,
  );
  assert.equal(createdJobRes.status, 201);
  const createdJob = await createdJobRes.json();
  const publishJobRes = await post(
    `/api/admin/jobs/${createdJob.job.id}/actions`,
    {
      action: "publish",
      expected_version: createdJob.job.version,
      reason: "Standalone runtime Step 15 verification",
    },
    cookie,
  );
  assert.equal(publishJobRes.status, 200);
  const publicSearchRes = await fetch(network + "/api/jobs?q=Standalone");
  assert.equal(publicSearchRes.status, 200);
  const publicSearchJson = await publicSearchRes.json();
  assert(publicSearchJson.items.some((item) => item.id === createdJob.job.id));
  const publicJobDetail = await fetch(
    network + `/api/jobs/${createdJob.job.id}`,
  );
  assert.equal(publicJobDetail.status, 200);
  const detailJson = await publicJobDetail.json();
  assert(!JSON.stringify(detailJson).includes("STANDALONE_PRIVATE_JOB_NOTE"));
  assert(!detailJson.job.description_html.includes("<script"));
  const seoJobDoc = await fetch(network + `/jobs/${detailJson.job.slug}`);
  assert.equal(seoJobDoc.status, 200);
  const seoJobHtml = await seoJobDoc.text();
  // Applying needs Premium: no Google for Jobs data.
  assert(!seoJobHtml.includes('"@type":"JobPosting"'));
  assert(!seoJobHtml.includes("STANDALONE_PRIVATE_JOB_NOTE"));
  const outdatedJobRedirect = await fetch(
    network + `/jobs/outdated-${createdJob.job.id}`,
    { redirect: "manual" },
  );
  assert.equal(outdatedJobRedirect.status, 301);
  const sitemapRes = await fetch(network + "/sitemaps/jobs-1.xml");
  assert.equal(sitemapRes.status, 200);
  const sitemapXml = await sitemapRes.text();
  assert(!sitemapXml.includes("/companies/"));
  assert(sitemapXml.includes(detailJson.job.slug));
  assert.equal(
    (
      await post(
        `/api/jobs/${createdJob.job.id}/apply-click`,
        { source_context: "job_detail" },
        null,
      )
    ).status,
    202,
  );
  assert.equal(
    (
      await post(
        `/api/jobs/${createdJob.job.id}/report`,
        { reason: "incorrect_location", description: "Runtime report QA" },
        null,
      )
    ).status,
    201,
  );

  // Customer signup -> onboarding on standalone Node server
  const customerEmail = `cust-${randomUUID()}@example.test`;
  const customerPassword = `${randomBytes(24).toString("hex")}Aa1!`;
  const custSignup = await post("/api/auth/sign-up/email", {
    name: "Standalone Customer",
    email: customerEmail,
    password: customerPassword,
  });
  assert.equal(custSignup.status, 200);
  const { user: custUser } = await custSignup.json();
  await owner.query(
    'update directapply_auth."user" set "emailVerified"=true where id=$1',
    [custUser.id],
  );
  const custLogin = await post("/api/auth/sign-in/email", {
    email: customerEmail,
    password: customerPassword,
  });
  assert.equal(custLogin.status, 200);
  const custCookie = custLogin.headers
    .getSetCookie()
    .map((v) => v.split(";")[0])
    .join("; ");
  assert.equal(
    (
      await post(
        "/api/customer/onboarding/complete",
        { open_to_any_role: true, open_to_any_location: true },
        custCookie,
      )
    ).status,
    200,
  );
  passed(
    "Step 15 job search, detail SEO, sitemap, clicks, reports and customer onboarding work through standalone Node",
  );

  const workerSecretFile = join(root, "sync-url.secret");
  const ownerSecretFile = join(root, "owner-url.secret");
  await writeFile(
    workerSecretFile,
    `postgresql://directapply_sync:${workerPassword}@127.0.0.1:55458/postgres`,
    { mode: 0o600 },
  );
  await writeFile(
    ownerSecretFile,
    `postgresql://postgres:${password}@127.0.0.1:55458/postgres`,
    { mode: 0o600 },
  );
  await promisify(execFile)(process.execPath, ["scripts/migrate.mjs"], {
    env: { ...process.env, DATABASE_URL_FILE: ownerSecretFile },
    windowsHide: true,
    timeout: 30000,
  });
  const workerEnv = {
    ...process.env,
    SYNC_DATABASE_URL: `postgresql://directapply_sync:${workerPassword}@127.0.0.1:55458/postgres`,
  };
  const workerFileEnv = {
    ...process.env,
    SYNC_DATABASE_URL_FILE: workerSecretFile,
  };
  delete workerFileEnv.SYNC_DATABASE_URL;
  for (const args of [["--once"], ["--scheduler", "--once"]]) {
    const { stdout, stderr } = await promisify(execFile)(
      process.execPath,
      ["--experimental-strip-types", "scripts/sync-worker.mjs", ...args],
      {
        env: args[0] === "--once" ? workerFileEnv : workerEnv,
        windowsHide: true,
        timeout: 30000,
      },
    );
    assert(!stdout.includes(workerPassword));
    assert(!stderr.includes(workerPassword));
  }
  const healthRes = await promisify(execFile)(
    process.execPath,
    ["scripts/sync-health.mjs"],
    { env: workerFileEnv, windowsHide: true, timeout: 15000 },
  ).catch((err) => err);
  assert(JSON.parse(String(healthRes.stdout || "{}")).database === "healthy");
  const workers = (
    await owner.query(
      "select kind, stopped_at, scheduler_last_at from public.sync_workers",
    )
  ).rows;
  assert.equal(workers.length, 2);
  assert(workers.every((row) => row.stopped_at && row.scheduler_last_at));
  passed(
    "Worker and scheduler CLI run and shut down with a dedicated PostgreSQL login",
  );
  const oversized = await fetch(network + "/api/admin/companies", {
    method: "POST",
    headers: {
      Origin: origin,
      Cookie: cookie,
      "Content-Type": "application/json",
    },
    body: " ".repeat(8388609),
  });
  assert.equal(oversized.status, 413);
  passed("HTTP ingress body-size bound");
  assert.equal(
    (
      await owner.query(
        "select count(*)::int n from pg_constraint where not convalidated",
      )
    ).rows[0].n,
    0,
  );
  passed("All restored/new schema constraints are validated");
  const serialized = JSON.stringify(logs);
  for (const sensitive of [
    password,
    webPassword,
    workerPassword,
    env.BETTER_AUTH_SECRET,
    env.RESEND_API_KEY,
    accountPassword,
    email,
    cookie,
    customerPassword,
    customerEmail,
    custCookie,
  ])
    assert(!serialized.includes(sensitive));
  passed(
    "Structured request logs exclude tested passwords, secrets, cookies and email addresses",
  );
  await runtime.close();
  runtime = undefined;
  passed("Graceful HTTP and database pool shutdown");
  const startArgs = process.env.npm_execpath
    ? [process.env.npm_execpath, "start"]
    : [
        "--env-file-if-exists=.env",
        "--experimental-strip-types",
        "scripts/start-web.mjs",
      ];
  const cli = spawn(process.execPath, startArgs, {
    env: { ...process.env, ...env },
    detached: process.platform !== "win32",
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const cliOutput = [];
  cli.stdout.on("data", (chunk) => cliOutput.push(String(chunk)));
  cli.stderr.on("data", (chunk) => cliOutput.push(String(chunk)));
  const exited = new Promise((resolve, reject) => {
    cli.once("exit", resolve);
    cli.once("error", reject);
  });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (cli.exitCode !== null) break;
      ready = await fetch(network + "/health/ready")
        .then((res) => res.ok)
        .catch(() => false);
      if (ready) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert(ready, "npm start must expose database readiness");
    assert.equal((await fetch(network + "/explore")).status, 200);
    assert.equal((await fetch(network + "/api/auth/ok")).status, 200);
    passed("npm start serves frontend documents and backend APIs together");
  } finally {
    // npm spawns Node: stop its child too on Windows, where POSIX signals do
    // not propagate across the process tree. Never target unrelated services.
    if (process.platform === "win32") {
      await promisify(execFile)(
        "taskkill",
        ["/pid", String(cli.pid), "/t", "/f"],
        { windowsHide: true },
      ).catch(() => {});
    } else {
      process.kill(-cli.pid, "SIGTERM");
    }
    await exited;
  }
  for (const secret of [
    webPassword,
    workerPassword,
    env.BETTER_AUTH_SECRET,
    env.RESEND_API_KEY,
  ])
    assert(!cliOutput.join("").includes(secret));
} catch (error) {
  report.error = {
    code: error.code ?? "VERIFICATION_FAILED",
    message: error.message,
  };
  process.exitCode = 1;
} finally {
  await runtime?.close().catch(() => {});
  await owner?.end();
  await postgres.stop().catch(() => {});
  await mkdir("qa/step16", { recursive: true });
  Object.assign(report, {
    completed_at: new Date().toISOString(),
    duration_ms: Date.now() - started,
    status: process.exitCode ? "failed" : "passed",
  });
  await writeFile(
    "qa/step16/production-runtime.json",
    JSON.stringify(report, null, 2),
  );
  console.log(
    JSON.stringify({
      status: report.status,
      checks: report.checks.length,
      error: report.error,
    }),
  );
}
