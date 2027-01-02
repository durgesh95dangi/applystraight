import { Pool } from "pg";
import { createApi, type AuthMail } from "./auth";
import { POSTHOG_HOST } from "./event-proxy";
import { renderAuthEmail } from "./auth-email";
import { isPrivateAppPath } from "../src/shared/app-routes";
import { isPublicSeoPath } from "./customer/seo";
import { notFound } from "./customer/seo-pages";
import { exploreRedirect, homeCopyRedirect, homeGate } from "./home-gate";
import { isAdminPath, noindexResponse, requestPath } from "./security";

type Env = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  BETTER_AUTH_URL: string;
  BETTER_AUTH_SECRET: string;
  DATABASE_URL: string;
  RESEND_API_KEY: string;
  EMAIL_FROM: string;
};

async function sendMail(env: Env, message: AuthMail) {
  const email = renderAuthEmail(message);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [message.to],
      subject: email.subject,
      text: email.text,
      html: email.html,
    }),
  });
  if (!response.ok)
    throw new Error(`Resend rejected the email (HTTP ${response.status}).`);
}

export default {
  async fetch(request: Request, env: Env) {
    let path: string;
    try {
      path = requestPath(request);
    } catch {
      return new Response("Invalid path", { status: 400 });
    }
    // "/" : signed-in visitors go to the job feed, guests get the homepage.
    // "/home/" (not /home/index.html) avoids the assets trailing-slash redirect.
    const copy = homeCopyRedirect(path);
    if (copy) return copy;
    const gate = homeGate(request);
    if (gate === "explore") return exploreRedirect();
    const homepage = () =>
      env.ASSETS.fetch(new Request(new URL("/home/", request.url), request));
    // Without a database the homepage still opens, without its live counts.
    if (gate === "home" && !env.DATABASE_URL) return homepage();
    if (
      gate !== "home" &&
      !isAdminPath(path) &&
      path !== "/api" &&
      !path.startsWith("/api/") &&
      !isPublicSeoPath(path)
    ) {
      if (path === "/prerender.json")
        return new Response("Not found", { status: 404 });
      // A file, such as /robots.txt or /assets/index.js.
      if (/\.[^/]+$/.test(path)) return env.ASSETS.fetch(request);
      return isPrivateAppPath(path)
        ? noindexResponse(await env.ASSETS.fetch(request))
        : notFound(new URL(request.url).origin, path);
    }
    if (
      !env.BETTER_AUTH_URL ||
      !env.DATABASE_URL ||
      !env.RESEND_API_KEY ||
      !env.EMAIL_FROM ||
      !env.BETTER_AUTH_SECRET ||
      env.BETTER_AUTH_SECRET.length < 32
    ) {
      return Response.json(
        { error: "Authentication needs server configuration." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    const origin = new URL(env.BETTER_AUTH_URL).origin;
    const pool = new Pool({
      connectionString: env.DATABASE_URL,
      max: 2,
      connectionTimeoutMillis: 8000,
    });
    try {
      const handle = createApi(
        pool,
        origin,
        env.BETTER_AUTH_SECRET,
        (message) => sendMail(env, message),
        (document) =>
          env.ASSETS.fetch(
            new Request(new URL("/index.html", document.url), document),
          ),
        undefined,
        {
          serveHomepage: homepage,
          posthogHost: POSTHOG_HOST,
          prerendered: async (page) => {
            const pages: Record<string, string> = await env.ASSETS.fetch(
              new Request(new URL("/prerender.json", request.url)),
            )
              .then((file) => file.json())
              .catch(() => ({}));
            return pages[page];
          },
        },
      );
      return await handle(request);
    } finally {
      await pool.end();
    }
  },
};
