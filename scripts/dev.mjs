import { createHash, randomBytes } from "node:crypto";
import {
  leverPosting,
  ashbyPosting,
  currentFixturePublication,
} from "../tests/fixtures/providers.ts";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { toNodeHandler } from "better-auth/node";
import { createApi } from "../server/auth.ts";
import { POSTHOG_HOST } from "../server/event-proxy.ts";
import { isPublicSeoPath } from "../server/customer/seo.ts";
import { notFound, renderTestimonials } from "../server/customer/seo-pages.ts";
import { TESTIMONIALS } from "../src/shared/reviews.ts";
import { SAMPLE_TESTIMONIALS } from "./sample-testimonials.mjs";
import { adminHomeRedirect } from "../server/admin-home.ts";
import { homeGate } from "../server/home-gate.ts";
import { isPrivateAppPath } from "../src/shared/app-routes.ts";
import { isAdminPath } from "../server/security.ts";
import { migrate } from "./migrate.mjs";
import { openMailbox } from "./local-mail.mjs";
import { envFileReader, googleConfig, resendMail } from "./dev-real-mail.mjs";
import { fakeDodo } from "./fake-dodo.mjs";
import { planPreview } from "./plan-preview.mjs";
import { billingConfiguration } from "../server/billing/dodo.ts";
import { currentTrialDays } from "../server/customer/trial-days.ts";
import { TRIAL_DAYS_SLOT } from "../src/shared/paywall.ts";
import { liveQaFetch } from "./qa-live-fetch.mjs";

const fixturePublishedAt = currentFixturePublication();
const test = process.argv.includes("--test");
const qa = process.argv.includes("--qa-live");
// npm run dev:plans: payments on with the stand-in Dodo, and /__preview.
const plans = !test && !qa && process.argv.includes("--plans");
const qaClean = qa && process.argv.includes("--qa-clean");
if (qa && (test || !process.env.DIRECTAPPLY_FINAL_QA_ROOT))
  throw new Error(
    "Live QA requires its dedicated private environment, without mocked test mode.",
  );
function qaPort(name, fallback) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1024 || value > 65535)
    throw new Error(`${name} must be a port between 1024 and 65535.`);
  return value;
}
const port = qa
  ? qaPort("DIRECTAPPLY_QA_APP_PORT", qaClean ? 5176 : 5175)
  : test
    ? qaPort("DIRECTAPPLY_TEST_APP_PORT", 5174)
    : 5173;
const dbPort = qa
  ? qaPort("DIRECTAPPLY_QA_DB_PORT", 55447)
  : test
    ? qaPort("DIRECTAPPLY_TEST_DB_PORT", 55434)
    : 55433;
const mailPort = qa
  ? qaPort("DIRECTAPPLY_QA_MAIL_PORT", qaClean ? 8028 : 8027)
  : test
    ? qaPort("DIRECTAPPLY_TEST_MAIL_PORT", 8026)
    : 8025;
const origin = `http://127.0.0.1:${port}`;
// Tests and QA read links from a captured local inbox; normal development
// sends real email through Resend only. Checked before the database starts.
// `--local-inbox` does the same for normal development (npm run dev:local).
const usesLocalInbox = test || qa || process.argv.includes("--local-inbox");
const resend = usesLocalInbox ? null : resendMail();
const workspace = createHash("sha256")
  .update(process.cwd())
  .digest("hex")
  .slice(0, 12);
const root = qa
  ? process.env.DIRECTAPPLY_FINAL_QA_ROOT
  : test
    ? await mkdtemp(join(tmpdir(), "directapply-test-"))
    : join(
        process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
        "DirectApply",
        workspace,
      );
await mkdir(root, { recursive: true, mode: 0o700 });
const keyFile = join(root, "local-keys.json");
if (!existsSync(keyFile)) {
  const random = () => randomBytes(32).toString("hex");
  await writeFile(
    keyFile,
    JSON.stringify({ password: random(), secret: random() }),
    { mode: 0o600, flag: "wx" },
  );
}
const keys = JSON.parse(await readFile(keyFile, "utf8"));
const password = test
  ? process.env.DIRECTAPPLY_TEST_DB_PASSWORD || keys.password
  : keys.password;
const secret = keys.secret;
const databaseDir = join(root, "pgdata");
const db = new EmbeddedPostgres({
  databaseDir,
  port: dbPort,
  user: "postgres",
  password,
  persistent: !test,
  authMethod: "scram-sha-256",
  postgresFlags: ["-h", "127.0.0.1"],
  autoRehydrateSymlinks: true,
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});
if (!qaClean) {
  if (!existsSync(join(databaseDir, "PG_VERSION"))) await db.initialise();
  await db.start();
}
const databaseConfig = {
  host: "127.0.0.1",
  port: dbPort,
  database: qaClean ? "final_admin_clean" : "postgres",
  user: "postgres",
  password,
};
let closing = false;
const onIdleDatabaseError = () => {
  if (!closing)
    console.warn(
      "Local database connection was interrupted; idle connection discarded.",
    );
};
const migrationPool = new Pool(databaseConfig);
migrationPool.on("error", onIdleDatabaseError);
await migrate(migrationPool);
// Exercise the same restricted group as the hosted runtime, rather than
// accidentally masking privilege/RLS failures with the local database owner.
const pool = new Pool({
  ...databaseConfig,
  options: "-c role=directapply_server",
});
pool.on("error", onIdleDatabaseError);
const mail = usesLocalInbox ? await openMailbox(mailPort) : null;
const authMail = mail
  ? {
      send: mail.send,
      mode: `captured in the local test inbox (http://127.0.0.1:${mailPort}/)`,
    }
  : resend;
/** Stand-in Dodo for automated tests and npm run dev:plans. */
let fakeBilling = null;
let api;
const handle = toNodeHandler(
  (api = createApi(
    pool,
    origin,
    secret,
    authMail.send,
    async (request) =>
      new Response(
        await vite.transformIndexHtml(
          new URL(request.url).pathname,
          await readFile(new URL("../index.html", import.meta.url), "utf8"),
        ),
        { headers: { "Content-Type": "text/html; charset=utf-8" } },
      ),
    qa
      ? liveQaFetch(root, "web")
      : test
        ? async (endpoint) => {
            const url = new URL(endpoint),
              identifier = url.pathname.split("/").filter(Boolean)[2];
            if (identifier?.startsWith("preview-providers")) {
              if (identifier.includes("failure"))
                return new Response(null, { status: 503 });
              if (url.hostname.endsWith("lever.co"))
                return Response.json([
                  leverPosting(1, identifier),
                  leverPosting(2, identifier),
                ]);
              if (url.hostname === "api.ashbyhq.com")
                return Response.json({
                  apiVersion: "1",
                  jobs: [
                    ashbyPosting(1, identifier),
                    ashbyPosting(2, identifier),
                    ashbyPosting(3, identifier, { isListed: false }),
                  ],
                });
            }
            if (
              url.hostname === "boards-api.greenhouse.io" &&
              (url.searchParams.has("content") ||
                url.pathname.split("/").length === 6) &&
              identifier?.startsWith("preview-")
            ) {
              await new Promise((resolve) => setTimeout(resolve, 250));
              if (identifier.startsWith("preview-failure"))
                return new Response(null, {
                  status: 429,
                  headers: { "Retry-After": "120" },
                });
              const fixture = {
                jobs: [
                  {
                    id: 1001,
                    first_published: fixturePublishedAt,
                    title: identifier.startsWith("preview-ingestion-")
                      ? "Product Designer"
                      : "Platform engineer",
                    location: { name: "London" },
                    departments: [{ name: "Engineering" }],
                    offices: [{ name: "UK" }],
                    metadata: [{ name: "Team", value: "Infrastructure" }],
                    content: "&lt;p&gt;Build reliable services.&lt;/p&gt;",
                    absolute_url:
                      "https://job-boards.greenhouse.io/example/jobs/1001",
                    updated_at: "2026-01-15T00:00:00Z",
                  },
                  {
                    id: 1002,
                    first_published: fixturePublishedAt,
                    title: identifier.startsWith("preview-normalization-")
                      ? "Operations lead " + identifier
                      : identifier.startsWith("preview-ingestion-")
                        ? "UI/UX Designer"
                        : "Operations lead",
                    location: { name: "Berlin" },
                    departments: [{ name: "Operations" }],
                    content: null,
                  },
                ],
                meta: { total: 2 },
              };
              const detailId = url.pathname.split("/")[5];
              if (detailId)
                return Response.json(
                  fixture.jobs.find((job) => String(job.id) === detailId),
                );
              if (url.searchParams.get("content") === "false")
                return Response.json({
                  ...fixture,
                  jobs: fixture.jobs.map(
                    ({ content: _content, ...job }) => job,
                  ),
                });
              return Response.json(fixture);
            }
            if (identifier?.includes("not-found"))
              return new Response("not found", { status: 404 });
            const body = identifier?.includes("empty")
              ? url.hostname.endsWith("lever.co")
                ? []
                : url.hostname.endsWith(".teamtailor.com")
                  ? { items: [] }
                  : url.hostname === "api.smartrecruiters.com"
                    ? { totalFound: 0, content: [] }
                    : url.hostname.endsWith(".recruitee.com")
                      ? { offers: [] }
                      : url.hostname.endsWith(".bamboohr.com")
                        ? { result: [] }
                        : { jobs: [] }
              : url.hostname === "api.ashbyhq.com"
                ? {
                    jobs: [
                      {
                        title: "Isolated ATS fixture",
                        jobUrl: "https://jobs.ashbyhq.com/qa/fixture",
                      },
                    ],
                  }
                : url.hostname.endsWith("lever.co")
                  ? [{ id: "qa-job", text: "Isolated ATS fixture" }]
                  : url.hostname === "apply.workable.com"
                    ? {
                        jobs: [
                          {
                            shortcode: "QA1234",
                            title: "Isolated ATS fixture",
                          },
                        ],
                      }
                    : url.hostname.endsWith(".teamtailor.com")
                      ? {
                          items: [
                            { id: "qa-job", title: "Isolated ATS fixture" },
                          ],
                        }
                      : url.hostname === "api.smartrecruiters.com"
                        ? {
                            totalFound: 1,
                            content: [
                              { id: "qa-job", name: "Isolated ATS fixture" },
                            ],
                          }
                        : url.hostname.endsWith(".recruitee.com")
                          ? {
                              offers: [
                                { id: 1, title: "Isolated ATS fixture" },
                              ],
                            }
                          : url.hostname.endsWith(".bamboohr.com")
                            ? {
                                result: [
                                  {
                                    id: "1",
                                    jobOpeningName: "Isolated ATS fixture",
                                  },
                                ],
                              }
                            : {
                                jobs: [
                                  { id: 1, title: "Isolated ATS fixture" },
                                ],
                              };
            return Response.json(body);
          }
        : undefined,
    {
      google: usesLocalInbox ? null : googleConfig(),
      // Nothing leaves the machine in tests, QA and the plan preview.
      posthogHost: test || qa || plans ? null : POSTHOG_HOST,
      // Tests use a stand-in Dodo; normal development reads DODO_PAYMENTS_*
      // from .env (payments stay off when they are not set).
      billing:
        test || plans
          ? (fakeBilling ??= fakeDodo(origin))
          : { config: qa ? null : billingConfiguration(envFileReader()) },
      prerendered: async (path) => {
        const { PRERENDERED_PATHS, renderAppPage } =
          await vite.ssrLoadModule("/src/prerender.tsx");
        return PRERENDERED_PATHS.includes(path) ? renderAppPage(path) : null;
      },
      serveHomepage: async () =>
        new Response(
          (
            await readFile(
              new URL("../marketing-site/index.html", import.meta.url),
              "utf8",
            )
          ).replace("<!--testimonials-->", (marker) =>
            test || qa || TESTIMONIALS.length
              ? marker
              : // Made up, to judge the design with; see the file.
                renderTestimonials(SAMPLE_TESTIMONIALS),
          ),
          { headers: { "Content-Type": "text/html; charset=utf-8" } },
        ),
    },
  )),
);
const preview = plans
  ? planPreview({
      pool: migrationPool,
      origin,
      productId: fakeBilling.config.productIds.monthly,
    })
  : null;
const vite = await createServer({
  define: {
    "import.meta.env.VITE_ADMIN_ENVIRONMENT": JSON.stringify(
      qa ? "QA" : test ? "TEST" : "LOCAL",
    ),
    "import.meta.env.VITE_LOCAL_INBOX": JSON.stringify(
      usesLocalInbox ? `http://127.0.0.1:${mailPort}/` : "",
    ),
    // QA never sends product analytics (src/lib/analytics.ts). Tests use a
    // made-up key: tests/page-views.spec.ts reads what the browser sends, and
    // the server drops it.
    ...(test || qa || plans
      ? { "import.meta.env.VITE_POSTHOG_KEY": test ? '"phc_test"' : '""' }
      : {}),
  },
  server: { host: "127.0.0.1", port, strictPort: true },
  // Concurrent isolated apps must not rewrite another process's dependency
  // optimizer cache. Each disposable test/QA environment owns its cache.
  cacheDir: test || qa ? join(root, "vite-cache") : "node_modules/.vite",
  plugins: [
    {
      name: "directapply-api",
      // Before the homepage gate in vite.config.ts.
      enforce: "pre",
      // As server/web-runtime.mjs does for the app's own screens.
      transformIndexHtml: async (html) =>
        html.replaceAll(TRIAL_DAYS_SLOT, String(await currentTrialDays(pool))),
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          let path;
          try {
            path = decodeURIComponent(
              new URL(req.url, origin).pathname,
            ).replace(/\/{2,}/g, "/");
          } catch {
            res.writeHead(400).end();
            return;
          }
          // Tests only: drive the stand-in Dodo (a failed renewal, the last
          // checkout sent). Never present outside DIRECTAPPLY_TEST.
          if (test && fakeBilling && path.startsWith("/__fake-dodo/")) {
            const reply = (status, body) => {
              res.writeHead(status, { "Content-Type": "application/json" });
              res.end(JSON.stringify(body));
            };
            if (path === "/__fake-dodo/last-checkout")
              return reply(200, fakeBilling.control.lastCheckout());
            const match = path.match(/^\/__fake-dodo\/subscriptions\/([^/]+)$/);
            if (match && req.method === "POST") {
              let raw = "";
              req.on("data", (chunk) => (raw += chunk));
              req.on("end", () => {
                const found = fakeBilling.control.update(
                  match[1],
                  JSON.parse(raw || "{}"),
                );
                reply(found ? 200 : 404, found ?? { error: "not found" });
              });
              return;
            }
            return reply(404, { error: "not found" });
          }
          if (preview && path === "/__preview") {
            if (req.headers.host !== new URL(origin).host)
              return res.writeHead(403).end();
            void preview(req, res);
            return;
          }
          // As server/web-runtime.mjs does: no customer pages for an admin.
          const adminHome = await adminHomeRedirect(
            new Request(new URL(req.url, origin), {
              method: req.method,
              headers: { cookie: String(req.headers.cookie ?? "") },
            }),
            api.requireAuth,
          );
          if (adminHome) {
            res.writeHead(302, Object.fromEntries(adminHome.headers));
            res.end();
            return;
          }
          const isSeoSitemap =
            path === "/sitemap.xml" ||
            path === "/llms.txt" ||
            path.startsWith("/sitemaps/");
          const isHomepage =
            path === "/" &&
            homeGate(
              new Request(new URL(req.url, origin), {
                method: req.method,
                headers: { cookie: String(req.headers.cookie ?? "") },
              }),
            ) === "home";
          const isSeoHtmlDoc =
            isPublicSeoPath(path) &&
            !isSeoSitemap &&
            (req.headers.accept ?? "").includes("text/html");
          if (
            !path.startsWith("/api/") &&
            path !== "/api" &&
            !isAdminPath(path) &&
            !isSeoSitemap &&
            !isHomepage &&
            !isSeoHtmlDoc
          ) {
            // As server/web-runtime.mjs does: a real 404 for an address with no
            // screen, noindex for private ones. Files and Vite's own go on.
            const page = path.replace(/\/$/, "") || "/";
            if (
              (req.headers.accept ?? "").includes("text/html") &&
              !/\.[^/]+$/.test(page) &&
              !page.startsWith("/@")
            ) {
              if (!isPrivateAppPath(page)) {
                const missing = notFound(origin, page);
                void missing.text().then((html) => {
                  res.writeHead(404, Object.fromEntries(missing.headers));
                  res.end(html);
                });
                return;
              }
              res.setHeader("X-Robots-Tag", "noindex");
            }
            return next();
          }
          if (req.headers.host !== new URL(origin).host) {
            res.writeHead(403).end();
            return;
          }
          req.headers["cf-connecting-ip"] = req.socket.remoteAddress;
          // The Fetch adapter may leave a rejected oversized body unread. Do not
          // reuse that HTTP/1 connection for a later request with leftover bytes.
          if (
            (path.startsWith("/api/admin/") ||
              path.startsWith("/api/customer/")) &&
            Number(req.headers["content-length"]) > 131072
          ) {
            res.shouldKeepAlive = false;
            res.setHeader("Connection", "close");
          }
          void handle(req, res).catch(() => {
            if (!res.headersSent) res.writeHead(500);
            res.end();
          });
        });
      },
    },
  ],
});
await vite.listen();
if (plans) console.log(`Free, trial and Premium views: ${origin}/__preview`);
console.log(
  `DirectApply: ${origin}\nAuth emails: ${authMail.mode}\nGoogle sign-in: ${!usesLocalInbox && googleConfig() ? "on" : "off (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET)"}`,
);
async function stop() {
  if (closing) return;
  closing = true;
  await vite.close();
  mail?.server.close();
  await pool.end();
  await migrationPool.end();
  if (!qaClean) await db.stop();
  process.exit(0);
}
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
