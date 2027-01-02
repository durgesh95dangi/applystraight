// What guests and Free accounts get of a job (Durga, 26 and 27 Dec 2026).
//
// While payments are on, they get every job with its title, company, place,
// work type and found date, however old the job is. The apply link and the full
// details are only for Premium: the company's text, pay,
// skills, posted date, last day to apply, contract and hours. So are the links
// that lead around it: the company's careers page, website and LinkedIn.
// Everything is left out here, on the server, so it is not in the page source.
//
// Premium, a running free trial, admins and everyone while payments are off
// get all of it (billing/dodo.ts hasFullAccess).
//
// While the launch offer is on (src/shared/paywall.ts) everyone gets the full
// details, and only the apply link is left out: for a guest until they sign up
// (also while payments are off), then for a Free account after its trial.
import type { AuthenticatedUser } from "../authorization.ts";
import { FREE_TRIAL_ON } from "../../src/shared/paywall.ts";

type Api = (request: Request, path: string) => Promise<Response>;
type Json = Record<string, unknown>;

function isJob(value: Json) {
  return (
    typeof value.title === "string" &&
    "company_name" in value &&
    "discovered_at" in value
  );
}

function isCompany(value: Json) {
  return "careers_url" in value && "website_domain" in value;
}

const withoutLinks = (text: unknown) =>
  typeof text === "string"
    ? text.replace(/https?:\/\/\S*/gi, "").replace(/ {2,}/g, " ")
    : text;

/** Takes the links to a company's own pages out of it. */
function lockCompany(company: Json): Json {
  return {
    ...company,
    careers_url: null,
    website_url: null,
    website_domain: "",
    ...("linkedin_url" in company ? { linkedin_url: null } : {}),
    description: withoutLinks(company.description),
  };
}

/** What a job loses; only the fields it has. */
const LOCKED_JOB_FIELDS: Json = {
  description_html: null,
  description_text: null,
  description_excerpt: null,
  salary_ranges: [],
  skills: [],
  source_published_at: null,
  source_updated_at: null,
  application_deadline: null,
  company_careers_url: null,
  company_website_url: null,
  company_website_domain: "",
};

/** Takes the apply link and the full details out of a job. */
function lockJob(job: Json): Json {
  const locked: Json = { ...job, apply_url: "", apply_locked: true };
  for (const [field, empty] of Object.entries(LOCKED_JOB_FIELDS))
    if (field in job) locked[field] = empty;
  if ("company_description" in job)
    locked.company_description = withoutLinks(job.company_description);
  return locked;
}

/** Locks every job and company anywhere in a response. */
export function lockApplyLinks(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(lockApplyLinks);
  if (!value || typeof value !== "object") return value;
  const out: Json = {};
  for (const [key, child] of Object.entries(value as Json))
    out[key] = lockApplyLinks(child);
  if (isCompany(out)) return lockCompany(out);
  return isJob(out) ? lockJob(out) : out;
}

/** Takes one address out of a text, and out of the links in its HTML. */
function withoutAddress(text: unknown, address: string) {
  if (typeof text !== "string") return text;
  return [address, address.replace(/&/g, "&amp;")].reduce(
    (rest, url) => rest.replaceAll(` href="${url}"`, "").replaceAll(url, ""),
    text,
  );
}

/** The whole job without its apply link, while the launch offer is on. */
function hideApplyLink(job: Json): Json {
  const out: Json = { ...job, apply_url: "", apply_locked: true };
  const address = job.apply_url;
  if (typeof address === "string" && address)
    for (const field of [
      "description_html",
      "description_text",
      "description_excerpt",
    ])
      if (field in job) out[field] = withoutAddress(job[field], address);
  return out;
}

function hideApplyLinks(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(hideApplyLinks);
  if (!value || typeof value !== "object") return value;
  const out: Json = {};
  for (const [key, child] of Object.entries(value as Json))
    out[key] = hideApplyLinks(child);
  return isJob(out) ? hideApplyLink(out) : out;
}

/** What a viewer without the apply links gets: a guest, a search engine, a Free account. */
export const guestView = (value: unknown): unknown =>
  FREE_TRIAL_ON ? hideApplyLinks(value) : lockApplyLinks(value);

export const SIGN_UP_REQUIRED = {
  error: "Sign up to get the apply link.",
  code: "SIGN_UP_REQUIRED",
};

export const PREMIUM_REQUIRED = {
  error: "The apply link is part of Premium.",
  code: "PREMIUM_REQUIRED",
};

/**
 * Wraps the public jobs API and the customer API: for a viewer without full
 * access, jobs lose their apply link and full details, companies lose their
 * links, and an apply click is refused (403).
 */
export function withApplyLock(
  api: Api,
  options: {
    resolveUser: (request: Request) => Promise<AuthenticatedUser | null>;
    hasFullAccess: (user: AuthenticatedUser | null) => Promise<boolean>;
  },
): Api {
  return async function lockedApi(request, path) {
    const touchesJobs =
      path === "/api/jobs" ||
      path.startsWith("/api/jobs/") ||
      path === "/api/companies" ||
      path.startsWith("/api/companies/") ||
      path === "/api/customer/jobs/recommended" ||
      path === "/api/customer/jobs/saved";
    if (!touchesJobs) return api(request, path);
    const user = await options.resolveUser(request).catch(() => null);
    const signUpFirst = FREE_TRIAL_ON && !user;
    if (!signUpFirst && (await options.hasFullAccess(user)))
      return api(request, path);

    if (/^\/api\/jobs\/[^/]+\/apply-click$/.test(path))
      return Response.json(signUpFirst ? SIGN_UP_REQUIRED : PREMIUM_REQUIRED, {
        status: signUpFirst ? 401 : 403,
        headers: { "Cache-Control": "no-store" },
      });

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
    return new Response(JSON.stringify(guestView(await response.json())), {
      status: response.status,
      headers,
    });
  };
}
