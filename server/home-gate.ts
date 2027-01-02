/**
 * Main-domain entry ("/"):
 * - a signed-in administrator goes to /admin/dashboard (admin-home.ts);
 * - a visitor with a session cookie goes straight to the job feed (/explore);
 * - everyone else gets the ApplyStraight marketing homepage, served at "/".
 *
 * Only the cookie's presence is checked (no database call). A stale cookie
 * still lands on /explore, which is public, so nothing is exposed.
 * The homepage files live in marketing-site/ and are served under /home/.
 */
export const HOME_DOCUMENT_PATH = "/home/index.html";

/**
 * The files behind "/" and the app also open under their own names, which
 * search engines see as copies of the homepage. Both go to "/".
 */
export function homeCopyRedirect(path: string): Response | null {
  return path === "/index.html" || path === HOME_DOCUMENT_PATH
    ? new Response(null, { status: 301, headers: { Location: "/" } })
    : null;
}

export const SESSION_COOKIE =
  /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=[^;\s]/;

export type HomeGateDecision = "explore" | "home" | null;

export function homeGate(request: Request): HomeGateDecision {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  if (new URL(request.url).pathname !== "/") return null;
  return SESSION_COOKIE.test(request.headers.get("cookie") ?? "")
    ? "explore"
    : "home";
}

export function exploreRedirect(): Response {
  return new Response(null, {
    status: 302,
    headers: { Location: "/explore", "Cache-Control": "no-store" },
  });
}
