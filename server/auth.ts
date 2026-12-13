import { betterAuth } from "better-auth";
import { AUTH_LINK_MINUTES } from "./auth-email.ts";
import { createAuthMiddleware } from "better-auth/api";
import { admin } from "better-auth/plugins";
import { userAc } from "better-auth/plugins/admin/access";
import { PostgresDialect } from "kysely";
import type { Pool } from "pg";
import { createAuthorization } from "./authorization.ts";
import { createSyncService } from "./sync/service.ts";
import { createAdministrationService } from "./admin/service.ts";
import { createCompanyServices } from "./companies.ts";
import { CompanyError } from "../src/shared/companies.ts";
import { AtsError } from "../src/shared/ats.ts";
import { createBoardServices } from "./ats/service.ts";
import { createNormalizationService } from "./normalization/service.ts";
import { createIntelligenceService } from "./intelligence/service.ts";
import { createCustomerService } from "./customer/service.ts";
import { createPublicJobsService } from "./customer/public-service.ts";
import { invalidatePublicDiscoveryCache } from "./customer/cache.ts";
import {
  isPublicSeoPath,
  renderDynamicSitemapResponse,
  renderPublicSeoHtmlResponse,
} from "./customer/seo.ts";
import { createIngestionService } from "./jobs/service.ts";
import { IngestionError } from "../src/shared/jobs.ts";
import { createJobManagementService } from "./jobs/management-service.ts";
import { NormalizationError } from "../src/shared/normalization.ts";
import type { AtsFetch } from "./ats/tester.ts";
import {
  AccessError,
  createAudit,
  isAdminPath,
  requestPath,
  secureResponse,
} from "./security.ts";

export type AuthMail = {
  to: string;
  subject: string;
  url: string;
  /** Which email this is; picks the wording in server/auth-email.ts. */
  kind?: "verify" | "reset";
  /** The person's name, for the greeting. */
  name?: string;
};
export type SendMail = (message: AuthMail) => Promise<void>;

export function createApi(
  pool: Pool,
  origin: string,
  secret: string,
  sendMail: SendMail,
  serveAdminDocument: (request: Request) => Promise<Response> = async () =>
    new Response("Not found", { status: 404 }),
  atsFetch?: AtsFetch,
) {
  const audit = createAudit(pool);
  let authorization: ReturnType<typeof createAuthorization>;
  const auth = betterAuth({
    appName: "ApplyStraight",
    baseURL: origin,
    secret,
    trustedOrigins: [origin],
    logger: { disabled: true },
    telemetry: { enabled: false },
    // The plugin is configured for roles, but account management is deliberately
    // disabled in this milestone. No public or browser-based role assignment.
    plugins: [
      admin({
        defaultRole: "user",
        adminRoles: ["admin"],
        roles: { admin: userAc, user: userAc },
      }),
    ],
    session: {
      cookieCache: { enabled: false },
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({ data: { ...user, role: "user" } }),
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // Hooks also apply to direct Better Auth server API calls. HTTP path
        // checks alone would leave those calls outside the authorization boundary.
        if (ctx.path === "/admin" || ctx.path.startsWith("/admin/")) {
          try {
            const user = await authorization.requireAdmin(
              ctx.headers ?? new Headers(),
            );
            await audit("admin.operation_blocked", "denied", user.id);
          } catch (error) {
            if (!(error instanceof AccessError)) throw error;
            throw ctx.error(
              error.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
              { message: error.message },
            );
          }
          throw ctx.error("FORBIDDEN", {
            message:
              "Administrative account operations are disabled. Use the trusted operator procedure.",
          });
        }
        if (
          ctx.path === "/update-user" &&
          ctx.body &&
          ["role", "banned", "banReason", "banExpires"].some((key) =>
            Object.hasOwn(ctx.body, key),
          )
        ) {
          await audit("account.role_edit_blocked", "denied");
          throw ctx.error("FORBIDDEN", {
            message: "Account permissions cannot be modified here.",
          });
        }
      }),
    },
    database: {
      dialect: new PostgresDialect({ pool }),
      type: "postgres",
      schemaName: "directapply_auth",
      transaction: true,
    },
    advanced: {
      database: { generateId: "uuid" },
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      useSecureCookies: new URL(origin).protocol === "https:",
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: new URL(origin).protocol === "https:",
      },
      disableCSRFCheck: false,
      disableOriginCheck: false,
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        "/sign-in/email": { window: 10, max: 5 },
        "/sign-up/email": { window: 60, max: 10 },
        "/send-verification-email": { window: 60, max: 3 },
        "/request-password-reset": { window: 60, max: 3 },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      // Matches the "works for 1 hour" line in server/auth-email.ts.
      resetPasswordTokenExpiresIn: AUTH_LINK_MINUTES * 60,
      sendResetPassword: async ({ user, token }) =>
        sendMail({
          kind: "reset",
          name: user.name,
          to: user.email,
          subject: "Reset your ApplyStraight password",
          url:
            origin + "/auth/reset-password#token=" + encodeURIComponent(token),
        }),
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: false,
      expiresIn: AUTH_LINK_MINUTES * 60,
      sendVerificationEmail: async ({ user, token }) =>
        sendMail({
          kind: "verify",
          name: user.name,
          to: user.email,
          subject: "Verify your ApplyStraight email",
          url: origin + "/auth/callback#token=" + encodeURIComponent(token),
        }),
    },
  });
  authorization = createAuthorization(auth, pool);

  async function checkOrigin(request: Request) {
    if (
      !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
      request.headers.get("origin") !== origin
    ) {
      await audit("request.origin_denied", "denied");
      throw new AccessError(403, "Untrusted request origin");
    }
  }

  const companiesApi = createCompanyServices(pool, async (request) => {
    const user = await authorization.requireAdmin(request.headers);
    await checkOrigin(request);
    return user;
  });
  const boardsApi = createBoardServices(
    pool,
    async (request) => {
      const user = await authorization.requireAdmin(request.headers);
      await checkOrigin(request);
      return user;
    },
    secret,
    atsFetch,
  );
  const normalizationApi = createNormalizationService(
    pool,
    async (request) => {
      const user = await authorization.requireAdmin(request.headers);
      await checkOrigin(request);
      return user;
    },
    secret,
  );
  const intelligenceApi = createIntelligenceService(pool, async (request) => {
    const user = await authorization.requireAdmin(request.headers);
    await checkOrigin(request);
    return user;
  });
  const ingestionApi = createIngestionService(
    pool,
    async (request) => {
      const user = await authorization.requireAdmin(request.headers);
      await checkOrigin(request);
      return user;
    },
    secret,
    atsFetch,
  );
  const jobsApi = createJobManagementService(pool, async (request) => {
    const user = await authorization.requireAdmin(request.headers);
    await checkOrigin(request);
    return user;
  });

  const syncApi = createSyncService(pool, async (request) => {
    const user = await authorization.requireAdmin(request.headers);
    await checkOrigin(request);
    return user;
  });
  const administrationApi = createAdministrationService(
    pool,
    async (request) => {
      const user = await authorization.requireAdmin(request.headers);
      await checkOrigin(request);
      return user;
    },
  );
  const customerApi = createCustomerService(pool, async (request) => {
    const user = await authorization.requireAuth(request.headers);
    await checkOrigin(request);
    return user;
  });
  const publicJobsApi = createPublicJobsService(pool, {
    resolveOptionalUser: (request) =>
      authorization.requireAuth(request.headers).catch(() => null),
    checkOrigin,
    analyticsSalt: secret,
  });
  async function route(request: Request) {
    const path = requestPath(request);
    let result: Response;
    if (
      (request.method === "GET" || request.method === "HEAD") &&
      isPublicSeoPath(path)
    ) {
      if (path === "/sitemap.xml" || path.startsWith("/sitemaps/")) {
        return renderDynamicSitemapResponse(pool, path, origin);
      }
      return renderPublicSeoHtmlResponse(
        pool,
        request,
        path,
        origin,
        serveAdminDocument,
      );
    }
    if (isAdminPath(path)) {
      if (path !== "/admin/login") {
        const user = await authorization.requireAdmin(request.headers);
        await audit("admin.access", "success", user.id);
      }
      if (request.method !== "GET" && request.method !== "HEAD")
        return new Response("Method not allowed", {
          status: 405,
          headers: { Allow: "GET, HEAD" },
        });
      if (path === "/admin")
        return Response.redirect(new URL("/admin/dashboard", origin), 302);
      return serveAdminDocument(request);
    }
    if (path === "/api/admin" || path.startsWith("/api/admin/")) {
      if (
        path.startsWith("/api/admin/company-imports") ||
        path === "/api/admin/companies/bulk" ||
        path.startsWith("/api/admin/monitoring") ||
        path.startsWith("/api/admin/users") ||
        path === "/api/admin/settings" ||
        path === "/api/admin/audit-logs" ||
        path.startsWith("/api/admin/exports/")
      )
        return administrationApi(request, path);
      if (
        path === "/api/admin/sync" ||
        path.startsWith("/api/admin/sync/") ||
        /^\/api\/admin\/(?:boards|companies)\/[^/]+\/sync$/.test(path)
      )
        return syncApi(request, path);
      if (path === "/api/admin/jobs" || path.startsWith("/api/admin/jobs/"))
        return jobsApi(request, path);
      if (
        path === "/api/admin/jobs" ||
        path === "/api/admin/ingestions" ||
        path.startsWith("/api/admin/ingestions/") ||
        path.startsWith("/api/admin/ingestion/") ||
        /^\/api\/admin\/boards\/[^/]+\/import$/.test(path)
      )
        return ingestionApi(request, path);
      if (
        path === "/api/admin/normalization" ||
        path.startsWith("/api/admin/normalization/")
      )
        return normalizationApi(request, path);
      if (
        path === "/api/admin/intelligence" ||
        path.startsWith("/api/admin/intelligence/")
      )
        return intelligenceApi(request, path);
      if (
        path === "/api/admin/boards" ||
        path.startsWith("/api/admin/boards/") ||
        path.startsWith("/api/admin/ats/")
      )
        return boardsApi(request, path);
      if (
        path === "/api/admin/companies" ||
        path.startsWith("/api/admin/companies/") ||
        path === "/api/admin/dashboard"
      )
        return companiesApi(request, path);
      const user = await authorization.requireAdmin(request.headers);
      await checkOrigin(request);
      if (path === "/api/admin/session" && request.method === "GET") {
        await audit("admin.access", "success", user.id);
        return Response.json({ user, authorized: true });
      }
      return Response.json(
        { error: "Unknown admin API route" },
        { status: 404 },
      );
    }
    if (path === "/api/auth/admin" || path.startsWith("/api/auth/admin/")) {
      const user = await authorization.requireAdmin(request.headers);
      await audit("admin.operation_blocked", "denied", user.id);
      throw new AccessError(
        403,
        "Administrative account operations are disabled. Use the trusted operator procedure.",
        user.id,
      );
    }
    if (path.startsWith("/api/auth/")) {
      await checkOrigin(request);
      const actor =
        path === "/api/auth/sign-out"
          ? await auth.api.getSession({
              headers: request.headers,
              query: { disableCookieCache: true },
            })
          : null;
      result = await auth.handler(request);
      if (path === "/api/auth/sign-in/email") {
        const body = await result
          .clone()
          .json()
          .catch(() => null);
        const id =
          typeof body?.user?.id === "string" ? body.user.id : undefined;
        await audit("auth.sign_in", result.ok ? "success" : "failure", id);
      } else if (path === "/api/auth/sign-out") {
        await audit(
          "auth.sign_out",
          result.ok ? "success" : "failure",
          actor?.user.id,
        );
      }
    } else if (path === "/api/profile" && request.method === "GET") {
      const user = await authorization.requireAuth(request.headers);
      const { rows } = await pool.query(
        "select id, created_at from public.profiles where id = $1",
        [user.id],
      );
      result = rows.length
        ? Response.json(rows[0])
        : Response.json({ error: "Profile unavailable" }, { status: 404 });
    } else if (path === "/api/customer" || path.startsWith("/api/customer/")) {
      return customerApi(request, path);
    } else if (
      path === "/api/jobs" ||
      path.startsWith("/api/jobs/") ||
      path === "/api/companies" ||
      path.startsWith("/api/companies/")
    ) {
      return publicJobsApi(request, path);
    } else {
      result = Response.json({ error: "Unknown API route" }, { status: 404 });
    }
    return result;
  }

  async function handle(request: Request): Promise<Response> {
    try {
      const response = await route(request);
      if (
        !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
        requestPath(request).startsWith("/api/admin/")
      ) {
        invalidatePublicDiscoveryCache();
      }
      return secureResponse(response);
    } catch (error) {
      if (
        error instanceof NormalizationError ||
        error instanceof IngestionError
      )
        return secureResponse(
          Response.json(
            { error: error.message, code: error.code },
            {
              status: error.status,
              headers: error.status === 429 ? { "Retry-After": "60" } : {},
            },
          ),
        );
      if (error instanceof AtsError)
        return secureResponse(
          Response.json(
            { error: error.message, code: error.code, board: error.board },
            {
              status: error.status,
              headers:
                error.status === 429
                  ? { "Retry-After": String(error.retryAfter ?? 60) }
                  : {},
            },
          ),
        );
      if (error instanceof CompanyError)
        return secureResponse(
          Response.json(
            {
              error: error.message,
              code: error.code,
              fields: error.fields,
              company: error.company,
            },
            { status: error.status },
          ),
        );
      if (error instanceof AccessError) {
        const path = requestPath(request);
        if (
          isAdminPath(path) ||
          path.startsWith("/api/admin") ||
          path.startsWith("/api/auth/admin")
        ) {
          try {
            await audit("admin.denied", "denied", error.actorId);
          } catch {
            return secureResponse(
              Response.json(
                { error: "Service temporarily unavailable" },
                { status: 503 },
              ),
            );
          }
        }
        if (isAdminPath(path)) {
          if (error.status === 401)
            return secureResponse(
              Response.redirect(new URL("/admin/login", origin), 302),
            );
          return secureResponse(
            new Response(
              '<!doctype html><html lang="en"><meta charset="utf-8"><title>Access denied</title><h1>Administrator access required</h1><p>This account cannot access the admin application.</p><a href="/admin/login">Admin login</a></html>',
              {
                status: 403,
                headers: {
                  "Content-Type": "text/html; charset=utf-8",
                  "Content-Security-Policy":
                    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
                },
              },
            ),
          );
        }
        return secureResponse(
          Response.json({ error: error.message }, { status: error.status }),
        );
      }
      // Do not serialize database exceptions, connection strings or auth payloads.
      return secureResponse(
        Response.json(
          { error: "Service temporarily unavailable" },
          { status: error instanceof URIError ? 400 : 503 },
        ),
      );
    }
  }
  return Object.assign(handle, authorization);
}
