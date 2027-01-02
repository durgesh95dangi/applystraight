import type { Pool } from "pg";
import { CustomerError } from "../../src/shared/customer.ts";
import {
  buildJobSlug,
  validateCompanyDirectoryParams,
  type CompanyAbout,
  type CustomerCompanyDirectoryResponse,
  type CustomerCompanyProfile,
  type CustomerJobDetail,
  type CustomerJobDetailResponse,
} from "../../src/shared/customer-completion.ts";
import {
  deadlinePassed,
  jobSummary,
  jobTeaser,
  LOCKED_DETAILS,
  LOCKED_INTRO,
  LOCKED_TITLE,
} from "../../src/shared/job-summary.ts";
import {
  EXPLORE_DEFAULT_WINDOW,
  parseCustomerSearchParams,
  type CustomerFeedResponse,
} from "../../src/shared/jobs-discovery.ts";
import {
  cleanJobTitle,
  companyDocumentTitle,
  companyLead,
  companyPageDescription,
  companyPageTitle,
  daysAgo,
  COMPANIES_DESCRIPTION,
  EXPLORE_DESCRIPTION,
  jobDocumentTitle,
  jobPageDescription,
  jobPageTitle,
  jobPlaceText,
  GUIDE_LINKS,
  MIN_INDEXED_COMPANY_JOBS,
  POPULAR_SEARCHES,
  PRICING_DESCRIPTION,
} from "../../src/shared/seo-text.ts";
import { formatJobLocationHeadline } from "../../src/shared/job-location.ts";
import { homeGate } from "../home-gate.ts";
import {
  getPublicDiscoveryCache,
  publicDiscoveryEpoch,
  setPublicDiscoveryCache,
} from "./cache.ts";
import { companyAbout } from "./company-about.ts";
import {
  getPublicCompanyProfile,
  listPublicCompanies,
} from "./companies-directory.ts";
import { customerListedSql } from "./duplicates.ts";
import { countryNameFromCode } from "./eligibility.ts";
import { getPublicJobDetail } from "./job-detail.ts";
import { PAGE_UPDATED } from "../../src/shared/page-dates.ts";
import {
  PLAN_IDS,
  planOfferText,
  PREMIUM_PLANS,
} from "../../src/shared/premium-plans.ts";
import { FREE_TRIAL_ON } from "../../src/shared/paywall.ts";
import { guestView } from "./premium-access.ts";
import { searchPublicJobs } from "./search.ts";
import {
  getSeoCatalogue,
  indexedCompanies,
  indexedRolePages,
} from "./seo-catalogue.ts";
import { CONTENT_UPDATED } from "./seo-content.ts";
import {
  breadcrumbJsonLd,
  escapeHtmlAttr,
  escapeXml,
  faqJsonLd,
  organizationJsonLd,
  pageTitle,
  safeJsonLd,
} from "./seo-html.ts";
import {
  isSeoPagePath,
  LIVE_PATHS,
  renderSeoPage,
  SEO_STATIC_PATHS,
} from "./seo-pages.ts";

const SITEMAP_CHUNK_SIZE = 5000;
/** A closed job keeps its page this long, then answers 410. */
const CLOSED_PAGE_DAYS = 30;

/** App screens search engines may open: their head comes from here. */
const APP_PAGES: Record<
  string,
  { title: string; description: string; index: boolean }
> = {
  "/explore": {
    title: "Explore jobs",
    description: EXPLORE_DESCRIPTION,
    index: true,
  },
  "/companies": {
    title: "Companies",
    description: COMPANIES_DESCRIPTION,
    index: true,
  },
  "/pricing": {
    title: "Pricing",
    description: PRICING_DESCRIPTION,
    index: true,
  },
  "/privacy": {
    title: "Privacy Policy",
    description:
      "How ApplyStraight handles your account, job preferences, payments and applications on employer sites.",
    index: true,
  },
  "/terms": {
    title: "Terms of Service",
    description:
      "Terms of service for ApplyStraight job discovery and the Premium subscription.",
    index: true,
  },
  "/refund-policy": {
    title: "Refund and Cancellation Policy",
    description:
      "Cancellation and refund policy for the ApplyStraight Premium subscription.",
    index: true,
  },
};

export function isPublicSeoPath(path: string): boolean {
  if (path === "/sitemap.xml") return true;
  if (/^\/sitemaps\/[a-z0-9-]+\.xml$/i.test(path)) return true;
  if (/^\/jobs\/[^/]+$/i.test(path) && !path.includes(".")) return true;
  if (/^\/companies\/[^/]+$/i.test(path) && !path.includes(".")) return true;
  return path in APP_PAGES || isSeoPagePath(path);
}

const EMPLOYMENT_SCHEMA_MAP: Record<string, string> = {
  full_time: "FULL_TIME",
  part_time: "PART_TIME",
  contract: "CONTRACTOR",
  temporary: "TEMPORARY",
  internship: "INTERN",
  freelance: "CONTRACTOR",
  volunteer: "VOLUNTEER",
};

const SALARY_UNIT_MAP: Record<string, string> = {
  hourly: "HOUR",
  daily: "DAY",
  weekly: "WEEK",
  monthly: "MONTH",
  annual: "YEAR",
};

/**
 * Off (Durga, 26 Dec 2026): applying needs Premium, and
 * Google doesn't allow JobPosting data on jobs people must pay to apply to.
 * Google's Indexing API is only for pages with that data, so it stays off too
 * (web-runtime.mjs), even with a key. Job pages stay open to normal search.
 */
export const JOB_PAGES_HAVE_JOB_DATA: boolean = false;

/**
 * JobPosting data for Google for Jobs, only when every required field is
 * known. Not on our pages now: see JOB_PAGES_HAVE_JOB_DATA.
 * datePosted is the company's own date, or the day we first found the job.
 * validThrough only when the company gave a last day to apply; Google asks to
 * leave it out otherwise. A closed job, and one past that day, has no data.
 */
export function buildJobPostingJsonLd(
  job: CustomerJobDetail,
  origin: string,
): Record<string, unknown> | null {
  if (
    !job.title.trim() ||
    !job.company_name.trim() ||
    !job.description_text?.trim() ||
    !job.apply_url ||
    deadlinePassed(job)
  ) {
    return null;
  }

  const physicalPlaces = (job.locations ?? [])
    // Google needs the country of every place.
    .filter((loc) => loc.country_code || loc.country)
    .map((loc) => ({
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        ...(loc.city ? { addressLocality: loc.city } : {}),
        ...(loc.state_or_region ? { addressRegion: loc.state_or_region } : {}),
        addressCountry: loc.country_code || loc.country,
      },
    }));

  const isRemote = job.workplace_type === "remote";
  let applicantReqs: Record<string, string>[] | undefined;

  if (isRemote) {
    if (
      job.remote_eligibility === "country_restricted" &&
      job.remote_eligible_countries.length > 0
    ) {
      applicantReqs = job.remote_eligible_countries.map((cc) => ({
        "@type": "Country",
        name: countryNameFromCode(cc),
      }));
    } else if (
      job.remote_eligibility === "region_restricted" &&
      job.remote_eligible_regions.length > 0
    ) {
      applicantReqs = job.remote_eligible_regions.map((region) => ({
        "@type": "AdministrativeArea",
        name: region,
      }));
    }
  }
  // Google needs at least one country: where people may live, or a place. A
  // remote job that names none (worldwide, "EMEA", unknown) gets no data.
  const hasCountry = applicantReqs?.some((item) => item["@type"] === "Country");
  if (!physicalPlaces.length && !hasCountry) return null;

  const structured: Record<string, unknown> = {
    "@context": "https://schema.org/",
    "@type": "JobPosting",
    title: cleanJobTitle(job.title),
    description: job.description_html || job.description_text,
    datePosted: job.source_published_at ?? job.discovered_at,
    ...(job.application_deadline
      ? { validThrough: job.application_deadline }
      : {}),
    directApply: false,
    url: `${origin}/jobs/${job.slug}`,
    identifier: {
      "@type": "PropertyValue",
      name: job.company_name,
      value: job.id,
    },
    hiringOrganization: {
      "@type": "Organization",
      name: job.company_name,
      ...(job.company_website_url ? { sameAs: job.company_website_url } : {}),
      ...(job.company_logo_url ? { logo: job.company_logo_url } : {}),
    },
  };

  if (isRemote) {
    structured.jobLocationType = "TELECOMMUTE";
    if (applicantReqs?.length) {
      structured.applicantLocationRequirements = applicantReqs;
    }
  }
  if (physicalPlaces.length) {
    structured.jobLocation =
      physicalPlaces.length === 1 ? physicalPlaces[0] : physicalPlaces;
  }

  const mappedEmp = EMPLOYMENT_SCHEMA_MAP[job.employment_type];
  if (mappedEmp) {
    structured.employmentType = mappedEmp;
  }

  const sal = job.salary_ranges?.[0];
  const unitText = sal?.period ? SALARY_UNIT_MAP[sal.period] : undefined;
  if (sal && sal.currency && unitText && (sal.min != null || sal.max != null)) {
    const val: Record<string, unknown> = {
      "@type": "QuantitativeValue",
      unitText,
    };
    if (sal.min != null && sal.max != null && sal.min !== sal.max) {
      val.minValue = sal.min;
      val.maxValue = sal.max;
    } else {
      val.value = sal.min ?? sal.max;
    }
    structured.baseSalary = {
      "@type": "MonetaryAmount",
      currency: sal.currency,
      value: val,
    };
  }

  return structured;
}

/** The two Premium plans, with the prices from premium-plans.ts. */
function premiumJsonLd(origin: string) {
  return {
    "@type": "Product",
    name: "ApplyStraight Premium",
    description: PRICING_DESCRIPTION,
    image: `${origin}/og.png`,
    brand: { "@id": `${origin}/#organization` },
    offers: PLAN_IDS.map((id) => {
      const { name, usd, period } = PREMIUM_PLANS[id];
      return {
        "@type": "Offer",
        name,
        description: planOfferText(id, true),
        url: `${origin}/pricing`,
        price: usd,
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          price: usd,
          priceCurrency: "USD",
          valueAddedTaxIncluded: true,
          referenceQuantity: {
            "@type": "QuantitativeValue",
            value: 1,
            unitCode: period === "month" ? "MON" : "WEE",
          },
        },
      };
    }),
  };
}

const link = (href: string, label: string) =>
  `<a class="underline" href="${escapeHtmlAttr(href)}">${escapeHtmlAttr(label)}</a>`;

/** Footer links for the server's copy of app pages; the app draws the same. */
const linkGroup = (
  heading: string,
  links: ReadonlyArray<readonly [string, string]>,
) =>
  `<nav aria-label="${heading}"><h2 class="font-semibold">${heading}</h2><ul>${links.map(([href, label]) => `<li>${link(href, label)}</li>`).join("")}</ul></nav>`;
const popularLinks = () =>
  linkGroup("Popular searches", POPULAR_SEARCHES) +
  linkGroup("Guides", GUIDE_LINKS);

const shell = (content: string) =>
  `<div class="public-site min-h-screen bg-background text-foreground"><main class="mx-auto max-w-6xl space-y-6 px-4 py-6">${content}${popularLinks()}</main></div>`;

type AvailableJob = Extract<
  CustomerJobDetailResponse,
  { availability: "available" }
>;

const lockedDetailsHtml = (job: AvailableJob["job"]) =>
  `<section><h2 class="text-lg font-semibold">In short</h2><p>${escapeHtmlAttr(jobTeaser(job))}</p></section>
<section><h2 class="text-lg font-semibold">${LOCKED_TITLE}</h2><p>${LOCKED_INTRO}</p><ul>${LOCKED_DETAILS.map((item) => `<li>${escapeHtmlAttr(item)}</li>`).join("")}</ul></section>`;

/** Everything about the job, while the launch offer is on (shared/paywall.ts). */
const openDetailsHtml = (job: AvailableJob["job"]) =>
  `<section><h2 class="text-lg font-semibold">In short</h2><dl>${jobSummary(job)
    .map(
      (row) =>
        `<dt>${escapeHtmlAttr(row.term)}</dt><dd>${escapeHtmlAttr(row.value)}</dd>`,
    )
    .join(
      "",
    )}${job.skills.length ? `<dt>Skills</dt><dd>${escapeHtmlAttr(job.skills.join(", "))}</dd>` : ""}</dl></section>
<section><h2 class="text-lg font-semibold">Job description</h2>${job.description_html ?? `<p>${escapeHtmlAttr(job.description_text ?? "No full job description text is available for this listing.")}</p>`}</section>`;

/**
 * The job page as plain HTML inside the app's root element, for readers that
 * don't run scripts. The app replaces it with the same words: our two lines,
 * then what Premium adds. Search engines get exactly what a
 * guest gets, so `detail` must be a guest's (guestView).
 */
function jobBodyHtml(detail: AvailableJob): string {
  const { job, related_jobs, more_company_jobs, role_page } = detail;
  const others = [...related_jobs, ...more_company_jobs];
  return shell(`
<nav aria-label="Breadcrumb">${link("/", "Home")} / ${link("/jobs", "Jobs")}${role_page ? ` / ${link(role_page.path, role_page.label)}` : ""}</nav>
<h1 class="text-2xl font-semibold">${escapeHtmlAttr(job.title)}</h1>
<p>${link(`/companies/${job.company_slug}`, job.company_name)}, ${escapeHtmlAttr(formatJobLocationHeadline(job))}</p>
${FREE_TRIAL_ON ? openDetailsHtml(job) : lockedDetailsHtml(job)}
${others.length ? `<section><h2 class="font-semibold">Similar jobs</h2><ul>${others.map((item) => `<li>${link(`/jobs/${item.slug}`, jobPageTitle(item.title, item.company_name))}</li>`).join("")}</ul></section>` : ""}
${role_page ? `<p>${link(role_page.path, `${role_page.label}: ${role_page.count.toLocaleString("en-US")} listed`)}</p>` : ""}`);
}

/** A company page as plain HTML: who is hiring, and its open jobs. */
function companyBodyHtml(
  company: CustomerCompanyProfile,
  feed: CustomerFeedResponse,
  about: CompanyAbout | null,
): string {
  const links = (title: string, items: CompanyAbout["roles"]) =>
    items.length
      ? `<section><h2 class="font-semibold">${escapeHtmlAttr(title)}</h2><ul>${items.map((item) => `<li>${link(item.href, item.label)}</li>`).join("")}</ul></section>`
      : "";
  const rows = feed.items.map((job) => {
    const place = jobPlaceText(job);
    return `<li>${link(`/jobs/${job.slug}`, cleanJobTitle(job.title))}${place ? `, ${escapeHtmlAttr(place)}` : ""}. Found ${daysAgo(job.discovered_at)}</li>`;
  });
  return shell(`
<nav aria-label="Breadcrumb">${link("/", "Home")} / ${link("/jobs", "Jobs")}</nav>
<h1 class="text-2xl font-semibold">${escapeHtmlAttr(companyPageTitle(company.name))}</h1>
<p>${escapeHtmlAttr(companyLead(company.name, company.active_job_count, feed.items[0]?.discovered_at))}</p>
${company.description ? `<p>${escapeHtmlAttr(company.description)}</p>` : ""}
${rows.length ? `<section><h2 class="font-semibold">Open roles at ${escapeHtmlAttr(company.name)}</h2><ul>${rows.join("")}</ul></section>` : ""}
${
  about
    ? `<section><h2 class="font-semibold">${escapeHtmlAttr(`Questions about ${company.name}`)}</h2>${about.faqs.map((item) => `<h3>${escapeHtmlAttr(item.q)}</h3><p>${escapeHtmlAttr(item.a)}</p>`).join("")}</section>${links("Roles it hires for", about.roles)}${about.similar ? links(about.similar.title, about.similar.links) : ""}`
    : ""
}`);
}

/** One job of a list: title, company, place and when it was found. */
const jobListItem = (job: CustomerFeedResponse["items"][number]) => {
  const place = jobPlaceText(job);
  return `<li>${link(`/jobs/${job.slug}`, jobPageTitle(job.title, job.company_name))}${place ? `, ${escapeHtmlAttr(place)}` : ""}. Found ${daysAgo(job.discovered_at)}</li>`;
};

type BrowseList = { body: string; data: { path: string; value: unknown } };

async function loadBrowseList(pool: Pool, path: string): Promise<BrowseList> {
  if (path === "/explore") {
    const filters = parseCustomerSearchParams(new URLSearchParams());
    // The same list as ExplorePage.tsx asks for.
    filters.discovered = EXPLORE_DEFAULT_WINDOW;
    filters.sort = "discovered";
    const feed = guestView(
      await searchPublicJobs(pool, filters),
    ) as CustomerFeedResponse;
    return {
      body: shell(
        `<h1 class="text-2xl font-semibold">Find a job</h1><ul>${feed.items.map(jobListItem).join("")}</ul>`,
      ),
      data: { path, value: feed },
    };
  }
  const directory = guestView(
    await listPublicCompanies(
      pool,
      validateCompanyDirectoryParams(new URLSearchParams()),
    ),
  ) as CustomerCompanyDirectoryResponse;
  return {
    body: shell(
      `<h1 class="text-2xl font-semibold">Companies</h1><ul>${directory.items.map((item) => `<li>${link(`/companies/${item.slug}`, companyPageTitle(item.name))} (${item.active_job_count.toLocaleString("en-US")})</li>`).join("")}</ul>`,
    ),
    data: { path, value: directory },
  };
}

/**
 * These lists take a second or more to query and are the same for every guest.
 * One is used as it is for a minute; up to 15 minutes old it is still sent at
 * once, while a new one loads. An admin change drops it.
 */
const BROWSE_FRESH_MS = 60_000;
const BROWSE_KEEP_MS = 15 * 60_000;
type BrowseCache = {
  lists: Map<string, { at: number; list: BrowseList }>;
  loading: Map<string, Promise<BrowseList>>;
};
const browseCaches = new WeakMap<Pool, BrowseCache>();

async function browseList(pool: Pool, path: string): Promise<BrowseList> {
  let cache = browseCaches.get(pool);
  if (!cache) {
    cache = { lists: new Map(), loading: new Map() };
    browseCaches.set(pool, cache);
  }
  const { lists, loading } = cache;
  const epoch = `${publicDiscoveryEpoch()}:`;
  const key = epoch + path;
  const kept = lists.get(key);
  const age = kept ? Date.now() - kept.at : Infinity;
  if (kept && age < BROWSE_FRESH_MS) return kept.list;
  let load = loading.get(key);
  if (!load) {
    load = loadBrowseList(pool, path)
      .then((list) => {
        for (const old of lists.keys())
          if (!old.startsWith(epoch)) lists.delete(old);
        lists.set(key, { at: Date.now(), list });
        return list;
      })
      .finally(() => loading.delete(key));
    loading.set(key, load);
  }
  if (kept && age < BROWSE_KEEP_MS) {
    load.catch((error: unknown) => logBrowseFailure(path, error));
    return kept.list;
  }
  return load;
}

const logBrowseFailure = (path: string, error: unknown) =>
  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: "error",
      service: "web",
      event: "seo.browse_page_failed",
      path,
      code: (error as { code?: string } | null)?.code ?? "UNKNOWN",
    }),
  );

/**
 * A search or filter of the two lists. Endless addresses with the same jobs,
 * so not for search engines. Campaign tags don't change the page.
 */
const isListSearch = (request: Request, path: string) =>
  (path === "/explore" || path === "/companies") &&
  [...new URL(request.url).searchParams.keys()].some(
    (key) => !/^(utm_|gad_)|^(gclid|fbclid|msclkid|ref)$/i.test(key),
  );

/**
 * The first screen of /explore and /companies, as a guest gets it: the list as
 * plain HTML, and its data for the app. Only for the plain address of someone
 * without a session: searches and signed-in lists come from the API. A failed
 * query leaves the page as the app alone draws it.
 */
async function browsePage(
  pool: Pool,
  request: Request,
  path: string,
): Promise<Partial<BrowseList>> {
  if (path !== "/explore" && path !== "/companies") return {};
  const root = new Request(new URL("/", request.url), {
    headers: { cookie: request.headers.get("cookie") ?? "" },
  });
  if (new URL(request.url).search || homeGate(root) === "explore") return {};
  try {
    return await browseList(pool, path);
  } catch (error) {
    logBrowseFailure(path, error);
    return {};
  }
}

export function injectDocumentSeoHtml(
  baseHtml: string,
  meta: {
    title: string;
    description: string;
    canonicalUrl?: string;
    ogType?: "website" | "article";
    robots: string;
    jsonLd?: Array<Record<string, unknown> | null>;
    /** Goes inside the app's root element. */
    body?: string;
    /**
     * The API answer the page is made of, for the app's first screen
     * (src/lib/customer/page-data.ts). Search engines may not open /api/, so
     * without it the app would replace this page with an error. Only what a
     * guest may see: lock early jobs first.
     */
    data?: { path: string; value: unknown };
  },
): string {
  let html = baseHtml.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtmlAttr(meta.title)}</title>`,
  );

  html = html.replace(
    /<meta\s+name=["']description["'][^>]*>/gi,
    `<meta name="description" content="${escapeHtmlAttr(meta.description)}" />`,
  );

  const image = meta.canonicalUrl
    ? `${new URL(meta.canonicalUrl).origin}/og.png`
    : null;
  const extraTags = [
    ...(image
      ? [
          `<meta property="og:image" content="${escapeHtmlAttr(image)}" />`,
          '<meta name="twitter:card" content="summary_large_image" />',
        ]
      : []),
    `<meta name="robots" content="${escapeHtmlAttr(meta.robots)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta property="og:type" content="${meta.ogType ?? "website"}" />`,
  ];
  if (meta.canonicalUrl) {
    extraTags.push(
      `<link rel="canonical" href="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
      `<meta property="og:url" content="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
    );
  }
  for (const data of meta.jsonLd ?? [])
    if (data)
      extraTags.push(
        `<script type="application/ld+json">${safeJsonLd({ "@context": "https://schema.org", ...data })}</script>`,
      );
  if (meta.data)
    extraTags.push(
      `<script type="application/json" id="page-data">${safeJsonLd(meta.data)}</script>`,
    );
  if (meta.body)
    html = html.replace(
      '<div id="root"></div>',
      () => `<div id="root">${meta.body}</div>`,
    );

  return html.replace(
    "</head>",
    () => `  ${extraTags.join("\n  ")}\n  </head>`,
  );
}

export async function renderPublicSeoHtmlResponse(
  pool: Pool,
  request: Request,
  path: string,
  origin: string,
  serveBaseHtml: (request: Request) => Promise<Response>,
  /** The React page as HTML (src/prerender.tsx), for pricing and policies. */
  prerendered?: (path: string) => Promise<string | null | undefined>,
): Promise<Response> {
  const page = await renderSeoPage(pool, path, origin);
  if (page) return page;

  const baseResponse = await serveBaseHtml(request);
  if (!baseResponse.ok) return baseResponse;
  const baseHtml = await baseResponse.text();

  const jobMatch = /^\/jobs\/([^/]+)$/i.exec(path);
  if (jobMatch) {
    const slug = decodeURIComponent(jobMatch[1]);
    try {
      const detail = await getPublicJobDetail(pool, slug);
      if (detail.redirect_recommended) {
        return Response.redirect(
          new URL(`/jobs/${detail.canonical_slug}`, origin),
          301,
        );
      }

      if (detail.availability === "closed") {
        const { job, alternative_jobs } = detail;
        const gone =
          !job.closed_at ||
          Date.now() - Date.parse(job.closed_at) >
            CLOSED_PAGE_DAYS * 86_400_000;
        const closedHtml = injectDocumentSeoHtml(baseHtml, {
          title: pageTitle(jobPageTitle(job.title, job.company_name)),
          description: `This job has closed. See similar open jobs from company careers pages on ApplyStraight.`,
          canonicalUrl: `${origin}/jobs/${detail.canonical_slug}`,
          ogType: "website",
          robots: "noindex, follow",
          data: {
            path: `/jobs/${detail.canonical_slug}`,
            value: guestView(detail),
          },
          body: shell(
            `<h1 class="text-2xl font-semibold">${escapeHtmlAttr(job.title)}</h1><p>${link(`/companies/${job.company_slug}`, job.company_name)}</p><p>This job has closed.${job.closed_at ? ` It left the company’s careers page ${daysAgo(job.closed_at)}.` : ""}</p>${alternative_jobs.length ? `<h2 class="font-semibold">Similar open jobs</h2><ul>${alternative_jobs.map((item) => `<li>${link(`/jobs/${item.slug}`, jobPageTitle(item.title, item.company_name))}</li>`).join("")}</ul>` : ""}`,
          ),
        });
        return new Response(closedHtml, {
          status: gone ? 410 : 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      }

      const job = detail.job;
      const locked = guestView(detail) as AvailableJob;
      const canonicalPath = `/jobs/${detail.canonical_slug}`;
      const html = injectDocumentSeoHtml(baseHtml, {
        title: `${jobDocumentTitle(job)} | ApplyStraight`,
        description: jobPageDescription(job),
        canonicalUrl: `${origin}${canonicalPath}`,
        ogType: "article",
        robots: "index, follow",
        jsonLd: [
          JOB_PAGES_HAVE_JOB_DATA ? buildJobPostingJsonLd(job, origin) : null,
          breadcrumbJsonLd(
            [
              { name: "Home", path: "/" },
              { name: "Jobs", path: "/jobs" },
              ...(detail.role_page
                ? [
                    {
                      name: detail.role_page.label,
                      path: detail.role_page.path,
                    },
                  ]
                : []),
              { name: cleanJobTitle(job.title), path: canonicalPath },
            ],
            origin,
          ),
        ],
        body: jobBodyHtml(locked),
        data: { path: canonicalPath, value: locked },
      });

      return new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    } catch (error) {
      if (error instanceof CustomerError && error.status === 404) {
        const notFoundHtml = injectDocumentSeoHtml(baseHtml, {
          title: "Job not found | ApplyStraight",
          description: "This job listing is unavailable or does not exist.",
          robots: "noindex, nofollow",
        });
        return new Response(notFoundHtml, {
          status: 404,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      }
      throw error;
    }
  }

  const companyMatch = /^\/companies\/([^/]+)$/i.exec(path);
  if (companyMatch) {
    const slug = decodeURIComponent(companyMatch[1]);
    try {
      const company = await getPublicCompanyProfile(pool, slug);
      if (slug !== company.slug) {
        return Response.redirect(
          new URL(`/companies/${company.slug}`, origin),
          301,
        );
      }
      const filters = parseCustomerSearchParams(new URLSearchParams());
      filters.companies = [company.slug];
      // The same answer as /api/companies/{slug}/jobs, as a guest gets it.
      const about = companyAbout(
        await getSeoCatalogue(pool).catch(() => null),
        company,
      );
      const page = guestView({
        company,
        about,
        ...(await searchPublicJobs(pool, filters)),
      }) as { company: CustomerCompanyProfile } & CustomerFeedResponse;
      const canonicalPath = `/companies/${company.slug}`;
      const html = injectDocumentSeoHtml(baseHtml, {
        title: `${companyDocumentTitle(company.name, company.active_job_count)} | ApplyStraight`,
        description: companyPageDescription(
          company.name,
          company.active_job_count,
        ),
        canonicalUrl: `${origin}${canonicalPath}`,
        ogType: "website",
        robots:
          company.active_job_count >= MIN_INDEXED_COMPANY_JOBS
            ? "index, follow"
            : "noindex, follow",
        jsonLd: [
          breadcrumbJsonLd(
            [
              { name: "Home", path: "/" },
              { name: "Jobs", path: "/jobs" },
              { name: companyPageTitle(company.name), path: canonicalPath },
            ],
            origin,
          ),
          about ? faqJsonLd(about.faqs) : null,
        ],
        body: companyBodyHtml(company, page, about),
        data: { path: canonicalPath, value: page },
      });
      return new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    } catch (error) {
      if (error instanceof CustomerError && error.status === 404) {
        const notFoundHtml = injectDocumentSeoHtml(baseHtml, {
          title: "Company not found | ApplyStraight",
          description: "This company profile is unavailable on ApplyStraight.",
          robots: "noindex, nofollow",
        });
        return new Response(notFoundHtml, {
          status: 404,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      }
      throw error;
    }
  }

  const appPage = APP_PAGES[path];
  if (appPage) {
    const index = appPage.index && !isListSearch(request, path);
    const browse = await browsePage(pool, request, path);
    return new Response(
      injectDocumentSeoHtml(baseHtml, {
        title: `${appPage.title} | ApplyStraight`,
        description: appPage.description,
        canonicalUrl: `${origin}${path}`,
        robots: index ? "index, follow" : "noindex, follow",
        jsonLd: index
          ? [
              organizationJsonLd(origin),
              path === "/pricing" ? premiumJsonLd(origin) : null,
            ]
          : [],
        body: browse.body ?? (await prerendered?.(path)) ?? undefined,
        data: browse.data,
      }),
      {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      },
    );
  }

  return new Response(baseHtml, {
    status: baseResponse.status,
    headers: baseResponse.headers,
  });
}

function xmlResponse(xml: string, status = 200): Response {
  return new Response(xml, {
    status,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "no-cache, must-revalidate",
    },
  });
}

const sitemapUrl = (origin: string, path: string, lastmod?: Date | string) =>
  `  <url>\n    <loc>${escapeXml(`${origin}${path}`)}</loc>${
    lastmod
      ? `\n    <lastmod>${typeof lastmod === "string" ? lastmod : lastmod.toISOString()}</lastmod>`
      : ""
  }\n  </url>`;

const urlset = (urls: string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;

/**
 * /sitemap.xml lists four kinds of files: static pages, role pages, company
 * pages and jobs. Only open jobs and pages meant for search engines are in
 * them. /explore and /companies are in the static file (Durga, 28 Dec 2026).
 */
export async function renderDynamicSitemapResponse(
  pool: Pool,
  path: string,
  origin: string,
): Promise<Response> {
  const cacheKey = `sitemap:${origin}:${path}`;
  const cached = getPublicDiscoveryCache<string>(cacheKey);
  if (cached) return xmlResponse(cached);
  const send = (xml: string) => {
    setPublicDiscoveryCache(cacheKey, xml);
    return xmlResponse(xml);
  };

  if (path === "/sitemaps/static.xml") {
    // The homepage and /jobs show the newest jobs and live counts, so they
    // last changed when the newest job was found.
    const newestJob = (await getSeoCatalogue(pool)).jobs[0]?.first_seen_at;
    return send(
      urlset([
        sitemapUrl(origin, "/", newestJob),
        ...SEO_STATIC_PATHS.map((item) =>
          sitemapUrl(
            origin,
            item,
            LIVE_PATHS.has(item)
              ? newestJob
              : item === "/alternatives/remjobs"
                ? "2027-01-02"
                : CONTENT_UPDATED,
          ),
        ),
        ...Object.entries(APP_PAGES)
          .filter(([, page]) => page.index)
          .map(([item]) =>
            sitemapUrl(
              origin,
              item,
              // Lists of jobs change with the newest one, like /jobs.
              PAGE_UPDATED[item as keyof typeof PAGE_UPDATED] ?? newestJob,
            ),
          ),
      ]),
    );
  }

  if (path === "/sitemaps/roles.xml")
    return send(
      urlset(
        indexedRolePages(await getSeoCatalogue(pool)).map((page) =>
          sitemapUrl(origin, page.path, page.jobs[0].first_seen_at),
        ),
      ),
    );

  if (path === "/sitemaps/companies.xml")
    return send(
      urlset(
        indexedCompanies(await getSeoCatalogue(pool)).map((company) =>
          sitemapUrl(origin, `/companies/${company.slug}`, company.newest),
        ),
      ),
    );

  const jobsShardMatch = /^\/sitemaps\/jobs-(\d+)\.xml$/i.exec(path);
  if (jobsShardMatch) {
    const pageNum = Number(jobsShardMatch[1]);
    if (!Number.isSafeInteger(pageNum) || pageNum < 1 || pageNum > 1000) {
      return new Response("Sitemap not found", { status: 404 });
    }
    const { rows } = await pool.query(
      `
      select
        j.id,
        e.title_normalized as title,
        c.name as company_name,
        greatest(j.published_at, j.last_content_change_at, e.updated_at) as lastmod
      from public.jobs j
      join public.companies c on c.id = j.company_id
      join public.job_effective_values e on e.job_id = j.id
      where ${await customerListedSql(pool)}
      order by j.first_seen_at asc, j.id asc
      limit $1 offset $2
      `,
      [SITEMAP_CHUNK_SIZE, (pageNum - 1) * SITEMAP_CHUNK_SIZE],
    );
    if (pageNum > 1 && rows.length === 0) {
      return new Response("Sitemap shard not found", { status: 404 });
    }
    return send(
      urlset(
        rows.map((row) =>
          sitemapUrl(
            origin,
            `/jobs/${buildJobSlug(String(row.title), String(row.company_name), String(row.id))}`,
            row.lastmod as Date,
          ),
        ),
      ),
    );
  }

  if (path !== "/sitemap.xml") {
    return new Response("Sitemap not found", { status: 404 });
  }

  const { rows } = await pool.query(
    `
    select count(*)::int as total
    from public.jobs j
    join public.companies c on c.id = j.company_id
    join public.job_effective_values e on e.job_id = j.id
    where ${await customerListedSql(pool)}
    `,
  );
  const jobFiles = Math.max(
    1,
    Math.ceil(Number(rows[0]?.total ?? 0) / SITEMAP_CHUNK_SIZE),
  );
  const files = [
    "static",
    "roles",
    "companies",
    ...Array.from({ length: jobFiles }, (_, index) => `jobs-${index + 1}`),
  ];
  return send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files.map((file) => `  <sitemap>\n    <loc>${escapeXml(`${origin}/sitemaps/${file}.xml`)}</loc>\n  </sitemap>`).join("\n")}\n</sitemapindex>\n`,
  );
}
