import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, relative, extname } from "node:path";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { Pool } from "pg";
import { createApi } from "./auth.ts";
import { POSTHOG_HOST } from "./event-proxy.ts";
import { renderAuthEmail } from "./auth-email.ts";
import {
  isAdminPath,
  noindexResponse,
  requestPath,
  secureResponse,
} from "./security.ts";
import { isPublicSeoPath } from "./customer/seo.ts";
import { peekSeoCatalogue } from "./customer/seo-catalogue.ts";
import { notFound } from "./customer/seo-pages.ts";
import {
  DEFAULT_DAILY_LIMIT,
  parseIndexingKey,
  startGoogleIndexing,
} from "./customer/google-indexing.ts";
import {
  parseTelegramSettings,
  startTelegramJobs,
} from "./admin/telegram-jobs.ts";
import { JOB_PAGES_HAVE_JOB_DATA } from "./customer/seo.ts";
import { isPrivateAppPath } from "../src/shared/app-routes.ts";
import {
  HOME_DOCUMENT_PATH,
  exploreRedirect,
  homeCopyRedirect,
  homeGate,
} from "./home-gate.ts";
import { adminHomeRedirect } from "./admin-home.ts";
import {
  boundedInteger,
  environmentValue,
  webConfiguration,
  operationalLog,
} from "./runtime-config.mjs";
import { billingConfiguration } from "./billing/dodo.ts";
import { withTrialDays } from "./customer/trial-days.ts";

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

export async function startWebRuntime({
  env = process.env,
  sendMail,
  dist = resolve("dist"),
  log = operationalLog,
} = {}) {
  const config = webConfiguration(env);
  const index = await readFile(resolve(dist, "index.html"));
  // Written by scripts/prerender.mjs, the last step of npm run build.
  const prerendered = JSON.parse(
    await readFile(resolve(dist, "prerender.json"), "utf8"),
  );
  const pool = new Pool({
    connectionString: config.DATABASE_URL,
    options: "-c role=directapply_server",
    max: config.poolMax,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 30000,
  });
  pool.on("error", () =>
    log(
      "web",
      "database.connection_error",
      { code: "DATABASE_UNAVAILABLE" },
      "error",
    ),
  );
  try {
    const {
      rows: [role],
    } =
      await pool.query(`select r.rolsuper, r.rolcreaterole, r.rolcreatedb, current_user as effective_role
      from pg_roles r where r.rolname = session_user`);
    if (
      !role ||
      role.rolsuper ||
      role.rolcreaterole ||
      role.rolcreatedb ||
      role.effective_role !== "directapply_server"
    )
      throw new Error(
        "DATABASE_URL must use a dedicated unprivileged login granted directapply_server.",
      );
  } catch (error) {
    await pool.end();
    throw error;
  }

  const mail =
    sendMail ??
    (async (message) => {
      const email = renderAuthEmail(message);
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: `Bearer ${config.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: config.EMAIL_FROM,
          to: [message.to],
          subject: email.subject,
          text: email.text,
          html: email.html,
        }),
      });
      if (!response.ok)
        throw new Error(`Email delivery failed (HTTP ${response.status}).`);
    });
  const document = async () =>
    new Response(index, {
      headers: {
        "Content-Type": contentTypes[".html"],
        "Cache-Control": "no-store",
      },
    });
  const billingConfig = billingConfiguration((name) =>
    environmentValue(env, name),
  );
  const api = createApi(
    pool,
    config.origin,
    config.BETTER_AUTH_SECRET,
    mail,
    document,
    undefined,
    {
      google:
        env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
          ? {
              clientId: env.GOOGLE_CLIENT_ID,
              clientSecret: env.GOOGLE_CLIENT_SECRET,
            }
          : null,
      // Dodo Payments; test or live is set by DODO_PAYMENTS_MODE alone.
      billing: { config: billingConfig },
      posthogHost: POSTHOG_HOST,
      prerendered: async (path) => prerendered[path],
      serveHomepage: async () =>
        new Response(await readFile(resolve(dist, "." + HOME_DOCUMENT_PATH)), {
          headers: { "Content-Type": contentTypes[".html"] },
        }),
    },
  );
  if (billingConfig)
    operationalLog("web", "billing.enabled", { mode: billingConfig.mode });
  let trustedProxy = { expires: 0, addresses: new Set() };
  async function clientAddress(incoming) {
    const remote = (incoming.socket.remoteAddress ?? "127.0.0.1").replace(
      /^::ffff:/,
      "",
    );
    const forwarded = incoming.headers["x-forwarded-for"];
    if (
      !config.proxyHost ||
      typeof forwarded !== "string" ||
      !isIP(forwarded.trim())
    )
      return remote;
    if (Date.now() > trustedProxy.expires) {
      try {
        trustedProxy = {
          expires: Date.now() + 30000,
          addresses: new Set(
            (await lookup(config.proxyHost, { all: true })).map(
              (item) => item.address,
            ),
          ),
        };
      } catch {
        return remote;
      }
    }
    return trustedProxy.addresses.has(remote) ? forwarded.trim() : remote;
  }
  async function handle(request) {
    let path;
    try {
      path = requestPath(request);
    } catch {
      return secureResponse(new Response("Invalid path", { status: 400 }));
    }
    if (path === "/health/live")
      return secureResponse(Response.json({ status: "ok", service: "web" }));
    if (path === "/health/ready") {
      try {
        await pool.query("select 1");
        return secureResponse(Response.json({ status: "ready" }));
      } catch {
        return secureResponse(
          Response.json({ status: "unavailable" }, { status: 503 }),
        );
      }
    }
    const adminHome = await adminHomeRedirect(request, api.requireAuth);
    if (adminHome) return adminHome;
    // "/" : signed-in visitors go to the job feed, guests get the homepage.
    const copy = homeCopyRedirect(path);
    if (copy) return secureResponse(copy);
    const gate = homeGate(request);
    if (gate === "explore") return secureResponse(exploreRedirect());
    if (gate === "home") {
      try {
        await stat(resolve(dist, "." + HOME_DOCUMENT_PATH));
        return api(request);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        // Homepage not built: fall through to the app shell.
      }
    }
    if (
      isAdminPath(path) ||
      path === "/api" ||
      path.startsWith("/api/") ||
      isPublicSeoPath(path)
    )
      return api(request);
    if (!["GET", "HEAD"].includes(request.method))
      return secureResponse(
        new Response("Method not allowed", { status: 405 }),
      );
    const target = resolve(dist, "." + path),
      child = relative(dist, target);
    if (
      child.startsWith("..") ||
      child.includes("\0") ||
      child === "prerender.json"
    )
      return secureResponse(new Response("Not found", { status: 404 }));
    try {
      if ((await stat(target)).isFile()) {
        const bytes = await readFile(target);
        return new Response(bytes, {
          headers: {
            "Content-Type":
              contentTypes[extname(target)] ?? "application/octet-stream",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            "Referrer-Policy": "no-referrer",
            "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
            "Cache-Control": path.startsWith("/assets/")
              ? "public, max-age=31536000, immutable"
              : "no-cache",
          },
        });
      }
    } catch (error) {
      if (!["ENOENT", "ENOTDIR"].includes(error.code)) throw error;
    }
    if (path.startsWith("/assets/") || extname(path))
      return secureResponse(new Response("Not found", { status: 404 }));
    if (!isPrivateAppPath(path))
      return secureResponse(notFound(config.origin, path));
    return secureResponse(
      noindexResponse(await withTrialDays(pool, await document())),
    );
  }

  const server = createServer(async (incoming, outgoing) => {
    const start = performance.now(),
      requestId = randomUUID();
    outgoing.setHeader("X-Request-ID", requestId);
    let path = "/",
      status = 500;
    try {
      const url = new URL(incoming.url ?? "/", config.origin);
      path = url.pathname;
      if (url.origin !== config.origin) {
        status = 400;
        outgoing.writeHead(400, { "Cache-Control": "no-store" });
        outgoing.end("Invalid request target");
        return;
      }
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) {
        if (
          [
            "cf-connecting-ip",
            "x-forwarded-for",
            "x-real-ip",
            "x-request-id",
          ].includes(name)
        )
          continue;
        if (Array.isArray(value))
          value.forEach((item) => headers.append(name, item));
        else if (value !== undefined) headers.set(name, value);
      }
      // The private reverse proxy supplies routing; rate limiting never trusts a public caller's forwarding headers.
      headers.set("cf-connecting-ip", await clientAddress(incoming));
      let body;
      if (!["GET", "HEAD"].includes(incoming.method ?? "GET")) {
        if (Number(headers.get("content-length")) > config.maxBody) {
          status = 413;
          // Drain rejected input without buffering it. Closing an unread request
          // can reset the socket before clients receive the 413 response.
          incoming.resume();
          outgoing.writeHead(413, {
            "Cache-Control": "no-store",
          });
          outgoing.end("Request too large");
          return;
        }
        body = Readable.toWeb(incoming);
        const reader = body.getReader();
        let size = 0;
        body = new ReadableStream({
          async pull(controller) {
            const { value, done } = await reader.read();
            if (done) return controller.close();
            size += value.byteLength;
            if (size > config.maxBody) {
              await reader.cancel();
              controller.error(new Error("REQUEST_TOO_LARGE"));
              return;
            }
            controller.enqueue(value);
          },
          cancel(reason) {
            return reader.cancel(reason);
          },
        });
      }
      const request = new Request(url, {
        method: incoming.method,
        headers,
        ...(body ? { body, duplex: "half" } : {}),
      });
      const response = await handle(request);
      status = response.status;
      outgoing.statusCode = status;
      response.headers.forEach((value, name) => {
        if (name !== "set-cookie") outgoing.setHeader(name, value);
      });
      const cookies = response.headers.getSetCookie();
      if (cookies.length) outgoing.setHeader("Set-Cookie", cookies);
      outgoing.setHeader("X-Request-ID", requestId);
      if (incoming.method === "HEAD" || !response.body) outgoing.end();
      else await pipeline(Readable.fromWeb(response.body), outgoing);
    } catch {
      if (!outgoing.headersSent) {
        outgoing.writeHead(500, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        outgoing.end(
          JSON.stringify({
            error: "Services are temporarily unavailable. Please try again.",
          }),
        );
      } else outgoing.destroy();
      log(
        "web",
        "request.failed",
        { request_id: requestId, code: "REQUEST_FAILED" },
        "error",
      );
    } finally {
      log("web", "request.completed", {
        request_id: requestId,
        method: incoming.method,
        path,
        status,
        duration_ms: Math.round(performance.now() - start),
      });
    }
  });
  server.requestTimeout = 30000;
  server.headersTimeout = 10000;
  server.keepAliveTimeout = 5000;
  await new Promise((done, fail) => {
    server.once("error", fail);
    server.listen(config.port, config.host, done);
  });
  log("web", "started", { port: config.port });
  // Loads the role page catalogue in the background; health checks don't wait.
  peekSeoCatalogue(pool);
  // Google's Indexing API, only with a key and on the real site, and only while
  // job pages carry JobPosting data, which they don't now. A bad setting
  // is logged and leaves it off: the site must open without it.
  let stopIndexing = async () => {};
  try {
    const key = parseIndexingKey(environmentValue(env, "GOOGLE_INDEXING_KEY"));
    if (JOB_PAGES_HAVE_JOB_DATA && key && config.origin.startsWith("https:")) {
      stopIndexing = startGoogleIndexing({
        pool,
        origin: config.origin,
        key,
        dailyLimit: boundedInteger(
          env,
          "GOOGLE_INDEXING_DAILY_LIMIT",
          DEFAULT_DAILY_LIMIT,
          1,
          100000,
        ),
        log,
      });
      log("web", "google_indexing.enabled");
    }
  } catch (error) {
    log(
      "web",
      "google_indexing.off",
      // A file error names the path, not what is in the file.
      { message: error.message },
      "error",
    );
  }
  // New jobs to the administrator's private Telegram chat, only on the real
  // site. A bad setting is logged and leaves it off.
  let stopTelegram = async () => {};
  try {
    const settings = parseTelegramSettings(
      environmentValue(env, "TELEGRAM_BOT_TOKEN"),
      environmentValue(env, "TELEGRAM_CHAT_ID"),
    );
    if (settings && config.origin.startsWith("https:")) {
      stopTelegram = startTelegramJobs({
        pool,
        origin: config.origin,
        settings,
        log,
      });
      log("web", "telegram_jobs.enabled");
    }
  } catch (error) {
    log("web", "telegram_jobs.off", { message: error.message }, "error");
  }
  let closing = false;
  return {
    server,
    pool,
    config,
    async close() {
      if (closing) return;
      closing = true;
      const indexingStopped = stopIndexing();
      const telegramStopped = stopTelegram();
      const timer = setTimeout(
        () => server.closeAllConnections(),
        config.shutdownSeconds * 1000,
      ).unref();
      await new Promise((done) => server.close(done));
      clearTimeout(timer);
      await indexingStopped;
      await telegramStopped;
      await pool.end();
      log("web", "stopped");
    },
  };
}
