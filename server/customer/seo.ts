import type { Pool } from "pg";
import { CustomerError } from "../../src/shared/customer.ts";
import { isEarlyJob } from "../../src/shared/apply-access.ts";
import {
  buildJobSlug,
  type CustomerJobDetail,
  type CustomerJobDetailResponse,
} from "../../src/shared/customer-completion.ts";
import {
  cleanJobTitle,
  daysAgo,
  jobPageDescription,
  jobPageTitle,
  jobPlaceText,
  GUIDE_LINKS,
  POPULAR_SEARCHES,
  PRICING_DESCRIPTION,
} from "../../src/shared/seo-text.ts";
import { getPublicDiscoveryCache, setPublicDiscoveryCache } from "./cache.ts";
import { getPublicCompanyProfile } from "./companies-directory.ts";
import { customerListedSql } from "./duplicates.ts";
import { countryNameFromCode } from "./eligibility.ts";
import { getPublicJobDetail } from "./job-detail.ts";
import { PAGE_UPDATED } from "../../src/shared/page-dates.ts";
import {
  PLAN_IDS,
  planOfferText,
  PREMIUM_PLANS,
} from "../../src/shared/premium-plans.ts";
import { lockEarlyJobs } from "./premium-access.ts";
import { getSeoCatalogue, indexedRolePages } from "./seo-catalogue.ts";
import { CONTENT_UPDATED } from "./seo-content.ts";
import {
  breadcrumbJsonLd,
  escapeHtmlAttr,
  escapeXml,
  organizationJsonLd,
  pageTitle,
  safeJsonLd,
} from "./seo-html.ts";
import { isSeoPagePath, renderSeoPage, SEO_STATIC_PATHS } from "./seo-pages.ts";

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
    description:
      "Search and filter tech and design jobs from company careers pages, newest first.",
    index: false,
  },
  "/companies": {
    title: "Companies",
    description: "Companies with jobs on ApplyStraight.",
    index: false,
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
 * JobPosting data for Google for Jobs, only when every required field is
 * known, and only once the job is 2 days old: before that the apply link is
 * Premium, and Google asks that visitors can apply without paying.
 * datePosted is the company's own date, or the day we first found the job.
 * There is no validThrough: companies don't tell us when a job ends, and
 * Google asks to leave it out then. A closed job loses this data instead.
 */
export function buildJobPostingJsonLd(
  job: CustomerJobDetail,
  origin: string,
): Record<string, unknown> | null {
  if (
    !job.title.trim() ||
    !job.company_name.trim() ||
    !job.description_text?.trim() ||
    isEarlyJob(job.discovered_at)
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

/**
 * The job page as plain HTML inside the app's root element, for readers that
 * don't run scripts. The app replaces it with the same facts. The apply link
 * of a job under 2 days old is never in it.
 */
function jobBodyHtml(
  detail: Extract<CustomerJobDetailResponse, { availability: "available" }>,
): string {
  const { job, related_jobs, more_company_jobs, role_page } = lockEarlyJobs(
    detail,
  ) as typeof detail;
  const pay = job.salary_ranges
    .filter((item) => item.min != null || item.max != null)
    .map((item) =>
      [
        item.currency,
        [item.min, item.max]
          .filter((value) => value != null)
          .map((value) => Number(value).toLocaleString("en-US"))
          .join(" to "),
        item.period && item.period !== "unknown" ? `(${item.period})` : null,
      ]
        .filter(Boolean)
        .join(" "),
    );
  const facts: Array<[string, string]> = [
    ["Company", job.company_name],
    ["Place", jobPlaceText(job)],
    ["Role", job.normalized_role_name ?? ""],
    ["Level", job.seniority_level === "unknown" ? "" : job.seniority_level],
    ["Pay", pay.join(", ")],
    [
      "Dates",
      `Found ${daysAgo(job.discovered_at)}, last checked ${daysAgo(job.last_checked_at)}`,
    ],
  ];
  const others = [...related_jobs, ...more_company_jobs];
  return shell(`
<nav aria-label="Breadcrumb">${link("/", "Home")} / ${link("/jobs", "Jobs")}${role_page ? ` / ${link(role_page.path, role_page.label)}` : ""}</nav>
<h1 class="text-2xl font-semibold">${escapeHtmlAttr(job.title)}</h1>
<dl>${facts
    .filter(([, value]) => value)
    .map(
      ([term, value]) =>
        `<dt class="font-semibold">${term}</dt><dd>${escapeHtmlAttr(value)}</dd>`,
    )
    .join("")}</dl>
${role_page ? `<p>${link(role_page.path, `${role_page.label}: ${role_page.count.toLocaleString("en-US")} listed`)}</p>` : ""}
${job.apply_url ? `<p><a class="underline" rel="noopener noreferrer" href="${escapeHtmlAttr(job.apply_url)}">Apply on ${escapeHtmlAttr(job.company_name)}’s site</a></p>` : `<p>The apply link opens for everyone 2 days after we find a job.</p>`}
<article class="space-y-3"><h2 class="text-lg font-semibold">Job description</h2>${job.description_html ?? `<p>${escapeHtmlAttr(job.description_text ?? "")}</p>`}</article>
${others.length ? `<section><h2 class="font-semibold">Similar jobs</h2><ul>${others.map((item) => `<li>${link(`/jobs/${item.slug}`, jobPageTitle(item.title, item.company_name))}</li>`).join("")}</ul></section>` : ""}`);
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
          body: shell(
            `<h1 class="text-2xl font-semibold">${escapeHtmlAttr(job.title)}</h1><p>${escapeHtmlAttr(job.company_name)}</p><p>This job has closed.</p>${alternative_jobs.length ? `<h2 class="font-semibold">Similar open jobs</h2><ul>${alternative_jobs.map((item) => `<li>${link(`/jobs/${item.slug}`, jobPageTitle(item.title, item.company_name))}</li>`).join("")}</ul>` : ""}`,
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
      const canonicalPath = `/jobs/${detail.canonical_slug}`;
      const html = injectDocumentSeoHtml(baseHtml, {
        title: `${jobPageTitle(job.title, job.company_name)} | ApplyStraight`,
        description: jobPageDescription(job),
        canonicalUrl: `${origin}${canonicalPath}`,
        ogType: "article",
        robots: "index, follow",
        jsonLd: [
          buildJobPostingJsonLd(job, origin),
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
        body: jobBodyHtml(detail),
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
      const desc = (
        company.description?.slice(0, 155) ||
        `Explore public openings and official career information for ${company.name} on ApplyStraight.`
      )
        .replace(/\s+/g, " ")
        .trim();
      const html = injectDocumentSeoHtml(baseHtml, {
        title: `${company.name} | ApplyStraight`,
        description: desc,
        canonicalUrl: `${origin}/companies/${company.slug}`,
        ogType: "website",
        // For people using the app. Company pages stay out of search
        // engines and the sitemap (Durga, 22 Dec 2026).
        robots: "noindex, follow",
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
  if (appPage)
    return new Response(
      injectDocumentSeoHtml(baseHtml, {
        title: `${appPage.title} | ApplyStraight`,
        description: appPage.description,
        canonicalUrl: `${origin}${path}`,
        robots: appPage.index ? "index, follow" : "noindex, follow",
        jsonLd: appPage.index
          ? [
              organizationJsonLd(origin),
              path === "/pricing" ? premiumJsonLd(origin) : null,
            ]
          : [],
        body: (await prerendered?.(path)) ?? undefined,
      }),
      {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      },
    );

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
 * /sitemap.xml lists three kinds of files: static pages, role pages and jobs.
 * Only open jobs and pages meant for search engines are in them. Company pages
 * and /explore are left out on purpose.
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
            item === "/jobs" ? newestJob : CONTENT_UPDATED,
          ),
        ),
        ...Object.entries(APP_PAGES)
          .filter(([, page]) => page.index)
          .map(([item]) =>
            sitemapUrl(
              origin,
              item,
              PAGE_UPDATED[item as keyof typeof PAGE_UPDATED],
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
    ...Array.from({ length: jobFiles }, (_, index) => `jobs-${index + 1}`),
  ];
  return send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files.map((file) => `  <sitemap>\n    <loc>${escapeXml(`${origin}/sitemaps/${file}.xml`)}</loc>\n  </sitemap>`).join("\n")}\n</sitemapindex>\n`,
  );
}
