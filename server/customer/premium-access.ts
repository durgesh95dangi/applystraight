// Company and apply link are Premium (Durga, 19-20 Dec 2026).
//
// While payments are on, guests and Free accounts whose 14-day trial has
// ended get every job without its company (name, logo, slug, website,
// careers page, "About" details, other jobs at that company) and without the
// apply link. The job's own slug contains the company name, so the job id is
// used in its place. Premium, the free trial, admins and everyone while
// payments are off get the full data (billing/dodo.ts hasFullAccess).
//
// Also (Durga, 20 Dec 2026, "finish the last step"): the company's name and
// web address are blanked out of the job description, a search by company
// name finds nothing (search.ts hideCompanies, told by HIDE_COMPANIES_HEADER),
// and company suggestions and the company filter list are left out.
//
// Left as it is: the server-rendered page for search engines (seo.ts) keeps
// the company so job listings stay valid for Google. A description can still
// name the company in a form other than its listed name (e.g. a brand name).
import type { AuthenticatedUser } from "../authorization.ts";

type Api = (request: Request, path: string) => Promise<Response>;

/** Request header the wrapper sets so search leaves company names out. */
export const HIDE_COMPANIES_HEADER = "x-applystraight-hide-companies";

const DESCRIPTION_FIELDS = ["description_html", "description_text"];
const COMPANY_WORD = "the company";
const LEGAL_SUFFIX =
  /[,\s]+(inc\.?|llc|ltd\.?|limited|corp\.?|corporation|co\.|gmbh|plc|pvt\.? ltd\.?|private limited)\s*$/i;

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The company's name (also without "Inc", "LLC" and the like) and its web
 * domain, as whole words in any case.
 */
function companyPattern(job: Json): RegExp | null {
  const names = new Set<string>();
  const name =
    typeof job.company_name === "string" ? job.company_name.trim() : "";
  if (name.length >= 2) {
    names.add(name);
    const short = name.replace(LEGAL_SUFFIX, "").trim();
    if (short.length >= 3) names.add(short);
  }
  const domain =
    typeof job.company_website_domain === "string"
      ? job.company_website_domain.replace(/^www\./i, "").trim()
      : "";
  if (domain.length >= 4) names.add(domain);
  if (names.size === 0) return null;
  const alternatives = [...names]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|");
  return new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`,
    "giu",
  );
}

function hideCompanyInText(job: Json, out: Json) {
  const pattern = companyPattern(job);
  if (!pattern) return;
  for (const field of DESCRIPTION_FIELDS) {
    const value = job[field];
    if (typeof value === "string")
      out[field] = value.replace(pattern, COMPANY_WORD);
  }
}
type Json = Record<string, unknown>;

const HIDDEN_COMPANY: Json = {
  company_id: "",
  company_name: "",
  company_slug: "",
  company_logo_url: null,
  apply_url: "",
  description_excerpt: null,
};

const HIDDEN_DETAIL: Json = {
  company_website_url: null,
  company_website_domain: "",
  company_careers_url: null,
  company_description: null,
  company_industry: null,
  company_size: null,
  company_headquarters_city: null,
  company_headquarters_country: null,
};

function isJob(value: Json) {
  return typeof value.title === "string" && "company_name" in value;
}

function maskJob(job: Json): Json {
  const masked: Json = { ...job, ...HIDDEN_COMPANY, slug: String(job.id) };
  hideCompanyInText(job, masked);
  if ("company_website_domain" in job) Object.assign(masked, HIDDEN_DETAIL);
  if (typeof job.canonical_url === "string") {
    try {
      masked.canonical_url = `${new URL(job.canonical_url).origin}/jobs/${String(job.id)}`;
    } catch {
      masked.canonical_url = `/jobs/${String(job.id)}`;
    }
  }
  return masked;
}

/** Hides the company and apply link of every job anywhere in a response. */
export function maskJobsDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(maskJobsDeep);
  if (!value || typeof value !== "object") return value;
  const object = value as Json;
  const out: Json = {};
  for (const [key, child] of Object.entries(object))
    out[key] = maskJobsDeep(child);
  return isJob(out) ? maskJob(out) : out;
}

/** Job detail: also no "more jobs at this company" and no slug redirect. */
function maskDetail(body: Json): Json {
  const masked = maskJobsDeep(body) as Json;
  const job = masked.job as Json | undefined;
  if (job) {
    masked.canonical_slug = String(job.id);
    masked.redirect_recommended = false;
  }
  if ("more_company_jobs" in masked) masked.more_company_jobs = [];
  if ("company_open_job_count" in masked) masked.company_open_job_count = 0;
  return masked;
}

export const PREMIUM_REQUIRED = {
  error:
    "The apply link is part of Premium. Start your free trial or go Premium.",
  code: "PREMIUM_REQUIRED",
};

/**
 * Wraps the public jobs API and the customer API: when the viewer may not
 * see companies, job data in the response is masked, company filters and
 * company job lists are dropped, and apply clicks are refused (403).
 */
export function withPremiumMasking(
  api: Api,
  options: {
    resolveUser: (request: Request) => Promise<AuthenticatedUser | null>;
    hasFullAccess: (user: AuthenticatedUser | null) => Promise<boolean>;
  },
): Api {
  return async function maskedApi(request, path) {
    const touchesJobs =
      path === "/api/jobs" ||
      path.startsWith("/api/jobs/") ||
      /^\/api\/companies\/[^/]+\/jobs$/.test(path) ||
      path === "/api/customer/jobs/recommended";
    if (!touchesJobs) return api(request, path);
    const user = await options.resolveUser(request).catch(() => null);
    if (await options.hasFullAccess(user)) return api(request, path);

    if (/^\/api\/jobs\/[^/]+\/apply-click$/.test(path))
      return Response.json(PREMIUM_REQUIRED, {
        status: 403,
        headers: { "Cache-Control": "no-store" },
      });

    // A company filter would tell whose jobs these are, and search must not
    // match a company's name (public-service.ts reads the header).
    const url = new URL(request.url);
    url.searchParams.delete("company");
    const forwarded = new Request(url, request);
    forwarded.headers.set(HIDE_COMPANIES_HEADER, "1");
    const response = await api(forwarded, path);
    if (
      !(response.headers.get("content-type") ?? "").includes("application/json")
    )
      return response;
    // Errors carry no job data (a closed job answers 410 with its summary).
    if (!response.ok && response.status !== 410) return response;

    const body = (await response.json()) as Json;
    let masked: unknown;
    if (path === "/api/jobs/suggestions")
      masked = {
        ...body,
        suggestions: Array.isArray(body.suggestions)
          ? (body.suggestions as Json[]).filter((s) => s.type !== "company")
          : body.suggestions,
      };
    else if (path === "/api/jobs/filters") masked = { ...body, companies: [] };
    else if (/^\/api\/companies\/[^/]+\/jobs$/.test(path))
      masked = { ...body, items: [], next_cursor: null, has_more: false };
    else if (/^\/api\/jobs\/[^/]+$/.test(path) && path !== "/api/jobs/recent")
      masked = maskDetail(body);
    else masked = maskJobsDeep(body);

    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.set("Cache-Control", "private, no-store");
    return new Response(JSON.stringify(masked), {
      status: response.status,
      headers,
    });
  };
}
