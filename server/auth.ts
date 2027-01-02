import { betterAuth } from "better-auth";
import { AUTH_LINK_MINUTES, SIGN_IN_CODE_MINUTES } from "./auth-email.ts";
import { createAuthMiddleware } from "better-auth/api";
import { admin, emailOTP } from "better-auth/plugins";
import { userAc } from "better-auth/plugins/admin/access";
import { PostgresDialect } from "kysely";
import type { Pool } from "pg";
import { createAuthorization } from "./authorization.ts";
import { createSyncService } from "./sync/service.ts";
import { createAdministrationService } from "./admin/service.ts";
import { createInsightsService } from "./admin/insights.ts";
import { createCompanyServices } from "./companies.ts";
import { CompanyError } from "../src/shared/companies.ts";
import { AtsError } from "../src/shared/ats.ts";
import { createBoardServices } from "./ats/service.ts";
import { createNormalizationService } from "./normalization/service.ts";
import { createIntelligenceService } from "./intelligence/service.ts";
import { createCustomerService } from "./customer/service.ts";
import { createPublicJobsService } from "./customer/public-service.ts";
import { createEventProxy, EVENT_PROXY_PATH } from "./event-proxy.ts";
import { recordOnboardingEvent } from "./customer/onboarding-events.ts";
import {
  ANONYMOUS_ID_PATTERN,
  cleanOnboardingEvent,
} from "../src/shared/onboarding-events.ts";
import { invalidatePublicDiscoveryCache } from "./customer/cache.ts";
import { renderHomepage } from "./customer/seo-pages.ts";
import { withApplyLock } from "./customer/premium-access.ts";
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
import { createBillingService, type BillingOptions } from "./billing/dodo.ts";
import { withTrialDays } from "./customer/trial-days.ts";
import {
  AccessError,
  createAudit,
  isAdminPath,
  noindexResponse,
  requestPath,
  secureResponse,
} from "./security.ts";

export type AuthMail = {
  to: string;
  subject: string;
  /** Link for the verify and reset emails. The code email has no link. */
  url?: string;
  /** The 6-digit sign-in code, for kind "code" only. */
  code?: string;
  /** Which email this is; picks the wording in server/auth-email.ts. */
  kind?: "verify" | "reset" | "code";
  /** The person's name, for the greeting. */
  name?: string;
};

/** Optional sign-in providers. Google is on only when both values are set. */
export type ApiOptions = {
  google?: { clientId: string; clientSecret: string } | null;
  /** Dodo Payments; off when config is null (see server/billing/dodo.ts). */
  billing?: BillingOptions;
  /** Where page views and events are passed on to; off when not set. */
  posthogHost?: string | null;
  /** The homepage file; its live job counts are filled in here. */
  serveHomepage?: (request: Request) => Promise<Response>;
  /** Pricing and policy pages as HTML, by path (src/prerender.tsx). */
  prerendered?: (path: string) => Promise<string | null | undefined>;
};
export type SendMail = (message: AuthMail) => Promise<void>;

/** Seconds before another code can be sent to the same email. */
export const CODE_RESEND_SECONDS = 60;

/** Code endpoints of the email-OTP plugin that this app does not use. */
const BLOCKED_CODE_PATHS = new Set([
  "/email-otp/check-verification-otp",
  "/email-otp/verify-email",
  "/email-otp/request-password-reset",
  "/email-otp/reset-password",
  "/forget-password/email-otp",
  "/email-otp/request-email-change",
  "/email-otp/change-email",
]);

type CodeCtx = {
  error: (
    status: "TOO_MANY_REQUESTS",
    body: { code: string; message: string },
  ) => Error;
};

export function createApi(
  pool: Pool,
  origin: string,
  secret: string,
  sendMail: SendMail,
  serveAdminDocument: (request: Request) => Promise<Response> = async () =>
    new Response("Not found", { status: 404 }),
  atsFetch?: AtsFetch,
  options: ApiOptions = {},
) {
  const audit = createAudit(pool);
  let authorization: ReturnType<typeof createAuthorization>;
  const google =
    options.google?.clientId && options.google.clientSecret
      ? options.google
      : null;

  /**
   * Per-email and per-IP limits for sign-in codes, kept in the same
   * rateLimit table the rest of the API uses. Better Auth's own limiter only
   * counts per IP and path, so it cannot express "one code per email a
   * minute". Throws a 429 the sign-up screen shows as plain text.
   */
  // What the next code_sent event for an email should say: set by the send
  // guard, read once the code has actually gone out.
  const codeSendContext = new Map<
    string,
    { isResend: boolean; anonymousId: string | null }
  >();

  async function guardCodeSend(
    email: string,
    ip: string,
    ctx: CodeCtx,
    anonymousId: string | null,
  ) {
    const now = Date.now();
    const keys = {
      last: `email-code:last:${email}`,
      hour: `email-code:hour:${email}`,
      ip: `email-code:ip:${ip}`,
    };
    const { rows } = await pool.query<{
      key: string;
      count: number;
      lastRequest: string;
    }>(
      `select key, count, "lastRequest" from directapply_auth."rateLimit" where key = any($1)`,
      [Object.values(keys)],
    );
    const row = (key: string) => rows.find((r) => r.key === key);
    const last = row(keys.last);
    const sinceLast = last ? now - Number(last.lastRequest) : Infinity;
    if (sinceLast < CODE_RESEND_SECONDS * 1000) {
      const wait = Math.ceil((CODE_RESEND_SECONDS * 1000 - sinceLast) / 1000);
      throw ctx.error("TOO_MANY_REQUESTS", {
        code: "RESEND_TOO_SOON",
        message: `Please wait ${wait} seconds before asking for another code.`,
      });
    }
    const overHourly = (key: string, max: number) => {
      const r = row(key);
      return (
        r && now - Number(r.lastRequest) < 3_600_000 && Number(r.count) >= max
      );
    };
    if (overHourly(keys.hour, 5) || overHourly(keys.ip, 20)) {
      await audit("auth.code_rate_limited", "denied");
      throw ctx.error("TOO_MANY_REQUESTS", {
        code: "RATE_LIMITED",
        message: "Too many codes were sent. Please wait an hour and try again.",
      });
    }
    codeSendContext.set(email, {
      // A resend is a new code while the previous one could still be valid.
      isResend: sinceLast < SIGN_IN_CODE_MINUTES * 60_000,
      anonymousId,
    });
    if (codeSendContext.size > 1000) codeSendContext.clear();
    await pool.query(
      `insert into directapply_auth."rateLimit"(key, count, "lastRequest") values ($1, 1, $2)
       on conflict (key) do update set count = directapply_auth."rateLimit".count + 1, "lastRequest" = $2`,
      [keys.last, now],
    );
    // Hourly keys keep the window start in "lastRequest" and reset after it.
    for (const key of [keys.hour, keys.ip]) {
      await pool.query(
        `insert into directapply_auth."rateLimit"(key, count, "lastRequest") values ($1, 1, $2)
         on conflict (key) do update set
           count = case when directapply_auth."rateLimit"."lastRequest" < $2 - 3600000 then 1 else directapply_auth."rateLimit".count + 1 end,
           "lastRequest" = case when directapply_auth."rateLimit"."lastRequest" < $2 - 3600000 then $2 else directapply_auth."rateLimit"."lastRequest" end`,
        [key, now],
      );
    }
  }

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
        // Shown when a closed (Delete account) or suspended account tries to
        // sign in. Data is kept, so support can reopen it.
        bannedUserMessage: (user) =>
          String(user.banReason ?? "").startsWith("Closed by the customer")
            ? "This account was deleted. Contact support to reopen it."
            : "This account is suspended. Contact support for help.",
      }),
      // Customers sign up and sign in with a 6-digit email code. The same
      // flow serves new and returning people; a new email becomes a verified
      // account once its code is entered. Codes are stored hashed, a new code
      // replaces the old one, and 5 wrong guesses end a code.
      emailOTP({
        otpLength: 6,
        expiresIn: SIGN_IN_CODE_MINUTES * 60,
        allowedAttempts: 5,
        storeOTP: "hashed",
        resendStrategy: "rotate",
        sendVerificationOTP: async ({ email, otp, type }) => {
          // Only sign-in codes are ever emailed; other code types are
          // refused in the hook below before they get here.
          if (type !== "sign-in") return;
          await sendMail({
            kind: "code",
            to: email,
            code: otp,
            subject: "Your ApplyStraight code",
          });
          await audit("auth.code_sent", "success");
          const sent = codeSendContext.get(email);
          codeSendContext.delete(email);
          await recordOnboardingEvent(
            pool,
            {
              name: "code_sent",
              anonymous_id: sent?.anonymousId ?? null,
              properties: { is_resend: sent?.isResend ?? false },
            },
            null,
          );
        },
      }),
    ],
    ...(google
      ? {
          socialProviders: {
            google: {
              clientId: google.clientId,
              clientSecret: google.clientSecret,
              // openid, email and profile only.
              scope: ["openid", "email", "profile"],
              prompt: "select_account" as const,
            },
          },
          account: {
            // Someone who signed up with an email code and later uses Google
            // with the same address keeps one account.
            accountLinking: { enabled: true, trustedProviders: ["google"] },
          },
        }
      : {}),
    session: {
      cookieCache: { enabled: false },
      // A customer stays signed in on this browser for a year, counted again
      // from each visit (Durga, 2 Jan 2027). Administrators keep 7 days: see
      // ADMIN_IDLE_DAYS in authorization.ts.
      expiresIn: 60 * 60 * 24 * 365,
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
        if (BLOCKED_CODE_PATHS.has(ctx.path)) {
          // Codes are for signing in only: no code-based password reset,
          // email change or separate verification emails.
          throw ctx.error("NOT_FOUND", { message: "Not available." });
        }
        if (ctx.path === "/email-otp/send-verification-otp") {
          const body = (ctx.body ?? {}) as { email?: unknown; type?: unknown };
          if (body.type !== "sign-in")
            throw ctx.error("BAD_REQUEST", { message: "Invalid code type." });
          const email =
            typeof body.email === "string"
              ? body.email.trim().toLowerCase()
              : "";
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
            throw ctx.error("BAD_REQUEST", {
              code: "INVALID_EMAIL",
              message: "Enter a valid email address.",
            });
          ctx.body = { ...ctx.body, email };
          const ip =
            ctx.request?.headers.get("cf-connecting-ip") ??
            ctx.headers?.get("cf-connecting-ip") ??
            "unknown";
          const aid =
            ctx.request?.headers.get("x-applystraight-aid") ??
            ctx.headers?.get("x-applystraight-aid") ??
            "";
          await guardCodeSend(
            email,
            ip,
            ctx as unknown as CodeCtx,
            ANONYMOUS_ID_PATTERN.test(aid) ? aid : null,
          );
        }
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
        // Per-email resend and hourly limits are in guardCodeSend; these are
        // only a per-IP burst ceiling. Sign-in allows 5 wrong tries per code.
        "/email-otp/send-verification-otp": { window: 60, max: 5 },
        "/sign-in/email-otp": { window: 60, max: 10 },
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
          // An administrator returns to the admin login afterwards.
          url:
            origin +
            ((user as { role?: unknown }).role === "admin"
              ? "/forgot"
              : "/auth/reset-password") +
            "#token=" +
            encodeURIComponent(token),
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

  /**
   * Customers sign in with an emailed code (or Google). After a code sign-in
   * they are offered a password, so they can also sign in with one later.
   * GET says whether the account has one; POST adds one (only if it has
   * none: changing a password stays on /account/change-password).
   */
  async function customerPassword(request: Request): Promise<Response> {
    const user = await authorization.requireAuth(request.headers);
    const hasPassword = async () =>
      (
        await pool.query(
          `select 1 from directapply_auth.account
           where "userId" = $1 and "providerId" = 'credential' and password is not null
           limit 1`,
          [user.id],
        )
      ).rows.length > 0;
    if (request.method === "GET")
      return Response.json(
        {
          has_password: await hasPassword(),
          google:
            (
              await pool.query(
                `select 1 from directapply_auth.account
                 where "userId" = $1 and "providerId" = 'google' limit 1`,
                [user.id],
              )
            ).rows.length > 0,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    if (request.method !== "POST")
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    await checkOrigin(request);
    const body = (await request.json().catch(() => null)) as {
      password?: unknown;
    } | null;
    const password = typeof body?.password === "string" ? body.password : "";
    if (password.length < 12 || password.length > 128)
      return Response.json(
        {
          code: "PASSWORD_LENGTH",
          error: "Use between 12 and 128 characters.",
        },
        { status: 400 },
      );
    if (await hasPassword())
      return Response.json(
        {
          code: "PASSWORD_ALREADY_SET",
          error: "You already have a password. Use Change password instead.",
        },
        { status: 409 },
      );
    try {
      await auth.api.setPassword({
        body: { newPassword: password },
        headers: request.headers,
      });
    } catch {
      await audit("auth.password_set", "failure", user.id);
      return Response.json(
        { error: "We could not save your password. Please try again." },
        { status: 400 },
      );
    }
    await audit("auth.password_set", "success", user.id);
    return Response.json({ has_password: true });
  }

  const companiesApi = createCompanyServices(
    pool,
    async (request) => {
      const user = await authorization.requireAdmin(request.headers);
      await checkOrigin(request);
      return user;
    },
    atsFetch,
  );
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
  const insightsApi = createInsightsService(pool, async (request) => {
    const user = await authorization.requireAdmin(request.headers);
    await checkOrigin(request);
    return user;
  });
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
  const billing = createBillingService(
    pool,
    origin,
    options.billing ?? { config: null },
    (event, fields) =>
      console.log(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: "info",
          service: "web",
          event,
          ...fields,
        }),
      ),
  );
  // The apply link is for Premium, admins and accounts in their free trial,
  // or for everyone while payments are off (customer/premium-access.ts).
  // Company names are public.
  const applyLock = {
    resolveUser: (request: Request) =>
      authorization.requireAuth(request.headers).catch(() => null),
    hasFullAccess: billing.hasFullAccess,
  };
  const customerApi = withApplyLock(
    createCustomerService(pool, async (request) => {
      const user = await authorization.requireAuth(request.headers);
      await checkOrigin(request);
      return user;
    }),
    applyLock,
  );
  const publicJobsApi = withApplyLock(
    createPublicJobsService(pool, {
      resolveOptionalUser: (request) =>
        authorization.requireAuth(request.headers).catch(() => null),
      checkOrigin,
      analyticsSalt: secret,
    }),
    applyLock,
  );
  const passEvent = createEventProxy(options.posthogHost ?? null);
  async function route(request: Request) {
    const path = requestPath(request);
    let result: Response;
    if (path === "/" && options.serveHomepage)
      return renderHomepage(pool, await options.serveHomepage(request));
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
        options.prerendered,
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
      return noindexResponse(await serveAdminDocument(request));
    }
    if (path === "/api/admin" || path.startsWith("/api/admin/")) {
      if (
        path.startsWith("/api/admin/company-imports") ||
        path === "/api/admin/companies/bulk" ||
        path.startsWith("/api/admin/monitoring") ||
        path.startsWith("/api/admin/users") ||
        path === "/api/admin/settings" ||
        path === "/api/admin/free-trial" ||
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
        path === "/api/admin/insights" ||
        path.startsWith("/api/admin/insights/")
      )
        return insightsApi(request, path);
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
    if (path === "/api/billing/dodo/webhook") {
      // Signed by Dodo, not a browser: no session or origin check.
      if (request.method !== "POST")
        return Response.json(
          { error: "Method not allowed" },
          { status: 405, headers: { Allow: "POST" } },
        );
      return billing.webhook(request);
    }
    if (path === "/api/billing/status" && request.method === "GET") {
      // Tells the pricing page whether checkout is open, and in which mode.
      return Response.json({
        enabled: billing.enabled,
        mode: billing.mode,
        plans: billing.plans,
      });
    }
    if (
      path === "/api/customer/billing" ||
      path.startsWith("/api/customer/billing/")
    ) {
      const user = await authorization.requireAuth(request.headers);
      await checkOrigin(request);
      return billing.customerRoute(request, path, user);
    }
    if (path === "/api/auth-options" && request.method === "GET") {
      // Tells the sign-up screen which sign-in buttons to show.
      return Response.json({
        google: Boolean(google),
        code_resend_seconds: CODE_RESEND_SECONDS,
        code_minutes: SIGN_IN_CODE_MINUTES,
      });
    }
    if (path.startsWith(`${EVENT_PROXY_PATH}/`))
      return passEvent(request, path);
    if (path === "/api/events") {
      // Sign-up and onboarding funnel events from the browser.
      if (request.method !== "POST")
        return Response.json(
          { error: "Method not allowed" },
          { status: 405, headers: { Allow: "POST" } },
        );
      await checkOrigin(request);
      const ip =
        request.headers.get("cf-connecting-ip")?.trim().slice(0, 64) ||
        "127.0.0.1";
      const now = Date.now();
      const { rows } = await pool.query<{ count: number }>(
        `insert into directapply_auth."rateLimit"(key, count, "lastRequest") values ($1, 1, $2)
         on conflict (key) do update set
           count = case when directapply_auth."rateLimit"."lastRequest" < $2 - 60000 then 1 else directapply_auth."rateLimit".count + 1 end,
           "lastRequest" = case when directapply_auth."rateLimit"."lastRequest" < $2 - 60000 then $2 else directapply_auth."rateLimit"."lastRequest" end
         returning count`,
        [`onboarding-events:${ip}`, now],
      );
      if (Number(rows[0]?.count ?? 0) > 120)
        return Response.json({ error: "Too many events." }, { status: 429 });
      const text = await request.text();
      let body: unknown = null;
      if (text.length <= 4096) {
        try {
          body = JSON.parse(text);
        } catch {
          body = null;
        }
      }
      const event = cleanOnboardingEvent(body);
      if (!event)
        return Response.json({ error: "Unknown event." }, { status: 400 });
      const user = await authorization
        .requireAuth(request.headers)
        .catch(() => null);
      await recordOnboardingEvent(pool, event, user?.id ?? null);
      return new Response(null, { status: 204 });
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
      // Before this call can renew it.
      if (path === "/api/auth/get-session")
        await authorization.endIdleAdminSessions();
      result = await auth.handler(request);
      if (
        path === "/api/auth/sign-in/email" ||
        path === "/api/auth/sign-in/email-otp"
      ) {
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
    } else if (path === "/api/customer/password") {
      result = await customerPassword(request);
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
      const response = await withTrialDays(pool, await route(request));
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
