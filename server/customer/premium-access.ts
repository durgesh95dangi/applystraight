// The apply link is Premium for a job's first 2 days (Durga, 22 Dec 2026).
//
// While payments are on, guests and Free accounts get every job with its
// company, and without the apply link while the job is under 2 days old
// (src/shared/apply-access.ts). From then on everyone gets the link, signed
// in or not. Premium, a running no-card trial, admins and everyone while
// payments are off always get it (billing/dodo.ts hasFullAccess).
//
// This replaces the rule of 19-20 Dec 2026, which hid the company and the
// apply link of every job.
import type { AuthenticatedUser } from "../authorization.ts";
import { applyOpensAt, isEarlyJob } from "../../src/shared/apply-access.ts";

type Api = (request: Request, path: string) => Promise<Response>;
type Json = Record<string, unknown>;

function isJob(value: Json) {
  return (
    typeof value.title === "string" &&
    "company_name" in value &&
    "discovered_at" in value
  );
}

/** Takes the apply link out of a job that is under 2 days old. */
function lockJob(job: Json): Json {
  const found = job.discovered_at as string | null;
  if (!isEarlyJob(found)) return job;
  const locked: Json = { ...job, apply_url: "", apply_locked: true };
  if (found) locked.apply_opens_at = applyOpensAt(found).toISOString();
  // The careers page lists the same job, so it waits too.
  if ("company_careers_url" in job) locked.company_careers_url = null;
  // The link can also be written inside the job text, with or without its
  // query string. The excerpt is cut short, so any link in it goes.
  if (typeof job.apply_url === "string" && job.apply_url) {
    const links = [job.apply_url, job.apply_url.split(/[?#]/)[0]];
    for (const field of ["description_html", "description_text"]) {
      const text = job[field];
      if (typeof text !== "string") continue;
      locked[field] = links.reduce(
        (out, link) =>
          out
            .replaceAll(link, "")
            .replaceAll(link.replaceAll("&", "&amp;"), ""),
        text,
      );
    }
  }
  if (typeof job.description_excerpt === "string")
    locked.description_excerpt = job.description_excerpt
      .replace(/https?:\/\/\S*/gi, "")
      .replace(/ {2,}/g, " ");
  return locked;
}

/** Locks every job under 2 days old anywhere in a response. */
export function lockEarlyJobs(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(lockEarlyJobs);
  if (!value || typeof value !== "object") return value;
  const out: Json = {};
  for (const [key, child] of Object.entries(value as Json))
    out[key] = lockEarlyJobs(child);
  return isJob(out) ? lockJob(out) : out;
}

export const PREMIUM_REQUIRED = {
  error:
    "The apply link on this job is for Premium in its first 2 days. After that anyone can apply.",
  code: "PREMIUM_REQUIRED",
};

/**
 * Wraps the public jobs API and the customer API: for a viewer without full
 * access, jobs under 2 days old lose their apply link, and an apply click on
 * one is refused (403).
 */
export function withEarlyApplyLock(
  api: Api,
  options: {
    resolveUser: (request: Request) => Promise<AuthenticatedUser | null>;
    hasFullAccess: (user: AuthenticatedUser | null) => Promise<boolean>;
    /** When we first found the job; null when there is no such job. */
    firstSeen: (idOrSlug: string) => Promise<Date | null>;
  },
): Api {
  return async function lockedApi(request, path) {
    const touchesJobs =
      path === "/api/jobs" ||
      path.startsWith("/api/jobs/") ||
      /^\/api\/companies\/[^/]+\/jobs$/.test(path) ||
      path === "/api/customer/jobs/recommended";
    if (!touchesJobs) return api(request, path);
    const user = await options.resolveUser(request).catch(() => null);
    if (await options.hasFullAccess(user)) return api(request, path);

    const click = /^\/api\/jobs\/([^/]+)\/apply-click$/.exec(path);
    if (click) {
      const found = await options.firstSeen(click[1]);
      // An unknown job gets the API's own answer (404).
      if (found && isEarlyJob(found))
        return Response.json(PREMIUM_REQUIRED, {
          status: 403,
          headers: { "Cache-Control": "no-store" },
        });
      return api(request, path);
    }

    const response = await api(request, path);
    if (
      !(response.headers.get("content-type") ?? "").includes("application/json")
    )
      return response;
    // Errors carry no job data (a closed job answers 410 with its summary).
    if (!response.ok && response.status !== 410) return response;

    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.set("Cache-Control", "private, no-store");
    return new Response(JSON.stringify(lockEarlyJobs(await response.json())), {
      status: response.status,
      headers,
    });
  };
}
