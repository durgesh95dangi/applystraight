import { isPrivateAppPath } from "../src/shared/app-routes.ts";
import { isPublicSeoPath } from "./customer/seo.ts";
import { SESSION_COOKIE } from "./home-gate.ts";
import { requestPath, secureResponse } from "./security.ts";

/** Password and email-link pages an administrator uses too. */
const ADMIN_MAY_OPEN = new Set([
  "/forgot",
  "/forgot-password",
  "/reset-password",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/resend",
  "/auth/callback",
  "/account/change-password",
  "/design-system",
]);

/**
 * An administrator never sees the customer site: opening the homepage or any
 * customer page answers with a redirect to the dashboard, before any HTML is
 * sent. Returns null for everyone else. The role is read from the database,
 * and only when there is a session cookie, so guests cost nothing.
 */
export async function adminHomeRedirect(
  request: Request,
  requireAuth: (headers: Headers) => Promise<{ role: string }>,
): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  if (!SESSION_COOKIE.test(request.headers.get("cookie") ?? "")) return null;
  const path = requestPath(request);
  if (/\.[^/]+$/.test(path) || ADMIN_MAY_OPEN.has(path.toLowerCase()))
    return null;
  if (!isPrivateAppPath(path) && !isPublicSeoPath(path)) return null;
  // An expired session or an unreachable database: the page opens as usual.
  const user = await requireAuth(request.headers).catch(() => null);
  if (user?.role !== "admin") return null;
  return secureResponse(
    new Response(null, {
      status: 302,
      headers: { Location: "/admin/dashboard" },
    }),
  );
}
