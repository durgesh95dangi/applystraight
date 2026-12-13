import type { Pool } from "pg";
import { CustomerError } from "../../src/shared/customer.ts";
import {
  buildJobSlug,
  type CustomerCompanyProfile,
  type CustomerJobDetail,
} from "../../src/shared/customer-completion.ts";
import { getPublicDiscoveryCache, setPublicDiscoveryCache } from "./cache.ts";
import { getPublicCompanyProfile } from "./companies-directory.ts";
import { countryNameFromCode, CUSTOMER_ELIGIBLE_SQL } from "./eligibility.ts";
import { getPublicJobDetail } from "./job-detail.ts";

const SITEMAP_CHUNK_SIZE = 5000;

export function isPublicSeoPath(path: string): boolean {
  if (path === "/sitemap.xml") return true;
  if (/^\/sitemaps\/[a-z0-9-]+\.xml$/i.test(path)) return true;
  if (/^\/jobs\/[^/]+$/i.test(path) && !path.includes(".")) return true;
  if (/^\/companies\/[^/]+$/i.test(path) && !path.includes(".")) return true;
  return false;
}

function escapeXml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function escapeHtmlAttr(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeJsonLd(payload: unknown): string {
  return JSON.stringify(payload).replaceAll("<", "\\u003c");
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
 * Generates Google-compliant JobPosting structured data ONLY when all required
 * fields are supported by verified source values. Never fabricates datePosted,
 * validThrough, salaries, directApply, or employer identity.
 */
export function buildJobPostingJsonLd(
  job: CustomerJobDetail,
  origin: string,
): Record<string, unknown> | null {
  if (
    !job.title.trim() ||
    !job.company_name.trim() ||
    !job.description_text?.trim() ||
    !job.source_published_at
  ) {
    return null;
  }

  const physicalPlaces = (job.locations ?? [])
    .filter((loc) => loc.country_code || loc.country || loc.city)
    .map((loc) => ({
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        ...(loc.city ? { addressLocality: loc.city } : {}),
        ...(loc.state_or_region ? { addressRegion: loc.state_or_region } : {}),
        ...(loc.country_code || loc.country
          ? { addressCountry: loc.country_code ?? loc.country }
          : {}),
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
    } else if (job.remote_eligibility !== "worldwide") {
      // If remote geography is unknown and no physical countries exist, omit
      // JobPosting JSON-LD rather than claiming Worldwide eligibility.
      if (!physicalPlaces.length) return null;
    }
  } else if (!physicalPlaces.length) {
    return null;
  }

  const structured: Record<string, unknown> = {
    "@context": "https://schema.org/",
    "@type": "JobPosting",
    title: job.title,
    description: job.description_html || job.description_text,
    datePosted: job.source_published_at,
    url: `${origin}/jobs/${job.slug}`,
    identifier: {
      "@type": "PropertyValue",
      name: job.company_name,
      value: job.id,
    },
    hiringOrganization: {
      "@type": "Organization",
      name: job.company_name,
      sameAs: job.company_website_url,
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

export function buildOrganizationJsonLd(
  company: CustomerCompanyProfile,
  origin: string,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org/",
    "@type": "Organization",
    name: company.name,
    url: company.website_url,
    mainEntityOfPage: `${origin}/companies/${company.slug}`,
    ...(company.logo_url ? { logo: company.logo_url } : {}),
    ...(company.description ? { description: company.description } : {}),
    ...(company.linkedin_url ? { sameAs: [company.linkedin_url] } : {}),
  };
}

export function injectDocumentSeoHtml(
  baseHtml: string,
  meta: {
    title: string;
    description: string;
    canonicalUrl?: string;
    ogType?: "website" | "article";
    robots: string;
    jsonLd?: Record<string, unknown> | null;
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

  const extraTags = [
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
  if (meta.jsonLd) {
    extraTags.push(
      `<script type="application/ld+json">${safeJsonLd(meta.jsonLd)}</script>`,
    );
  }

  return html.replace("</head>", `  ${extraTags.join("\n  ")}\n  </head>`);
}

export async function renderPublicSeoHtmlResponse(
  pool: Pool,
  request: Request,
  path: string,
  origin: string,
  serveBaseHtml: (request: Request) => Promise<Response>,
): Promise<Response> {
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
        const closedHtml = injectDocumentSeoHtml(baseHtml, {
          title: "Job no longer available | ApplyStraight",
          description:
            "This position is no longer accepting applications through ApplyStraight.",
          canonicalUrl: `${origin}/jobs/${detail.canonical_slug}`,
          ogType: "website",
          robots: "noindex, nofollow",
          jsonLd: null,
        });
        return new Response(closedHtml, {
          status: 410,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      }

      const job = detail.job;
      const summaryDesc = (
        job.description_text?.slice(0, 155) ||
        `${job.title} at ${job.company_name}. Apply directly on the official company career page.`
      )
        .replace(/\s+/g, " ")
        .trim();
      const jsonLd = buildJobPostingJsonLd(job, origin);
      const html = injectDocumentSeoHtml(baseHtml, {
        title: `${job.title} at ${job.company_name} | ApplyStraight`,
        description: summaryDesc,
        canonicalUrl: `${origin}/jobs/${detail.canonical_slug}`,
        ogType: "article",
        robots: "index, follow",
        jsonLd,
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
          jsonLd: null,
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
        robots: "index, follow",
        jsonLd: buildOrganizationJsonLd(company, origin),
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
          jsonLd: null,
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

function buildStaticUrls(origin: string): string[] {
  const staticPaths = [
    ["/", "weekly", "1.0"],
    ["/explore", "daily", "0.9"],
    ["/companies", "daily", "0.8"],
    ["/privacy", "monthly", "0.3"],
    ["/terms", "monthly", "0.3"],
    ["/pricing", "monthly", "0.5"],
    ["/refund-policy", "monthly", "0.3"],
  ] as const;
  return staticPaths.map(
    ([loc, freq, prio]) =>
      `  <url>\n    <loc>${escapeXml(`${origin}${loc}`)}</loc>\n    <changefreq>${freq}</changefreq>\n    <priority>${prio}</priority>\n  </url>`,
  );
}

export async function renderDynamicSitemapResponse(
  pool: Pool,
  path: string,
  origin: string,
): Promise<Response> {
  const cacheKey = `sitemap:${origin}:${path}`;
  const cached = getPublicDiscoveryCache<string>(cacheKey);
  if (cached) return xmlResponse(cached);

  if (path === "/sitemaps/static.xml") {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${buildStaticUrls(origin).join("\n")}\n</urlset>\n`;
    setPublicDiscoveryCache(cacheKey, xml);
    return xmlResponse(xml);
  }

  if (path === "/sitemaps/companies.xml") {
    const { rows } = await pool.query(`
      select
        c.slug,
        greatest(
          c.updated_at,
          coalesce(
            (
              select max(greatest(j.published_at, j.last_content_change_at, e.updated_at))
              from public.jobs j
              join public.job_effective_values e on e.job_id = j.id
              where j.company_id = c.id and ${CUSTOMER_ELIGIBLE_SQL}
            ),
            c.updated_at
          )
        ) as lastmod
      from public.companies c
      where c.status = 'active'
      order by c.created_at asc, c.id asc
      limit 10000
    `);
    const entries = rows.map(
      (r) =>
        `  <url>\n    <loc>${escapeXml(`${origin}/companies/${r.slug}`)}</loc>\n    <lastmod>${(r.lastmod as Date).toISOString()}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.7</priority>\n  </url>`,
    );
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
    setPublicDiscoveryCache(cacheKey, xml);
    return xmlResponse(xml);
  }

  const jobsShardMatch = /^\/sitemaps\/jobs-(\d+)\.xml$/i.exec(path);
  if (jobsShardMatch) {
    const pageNum = Number(jobsShardMatch[1]);
    if (!Number.isSafeInteger(pageNum) || pageNum < 1 || pageNum > 1000) {
      return new Response("Sitemap not found", { status: 404 });
    }
    const offset = (pageNum - 1) * SITEMAP_CHUNK_SIZE;
    const { rows } = await pool.query(
      `
      select
        j.id,
        e.title_normalized as title,
        c.name as company_name,
        greatest(j.published_at, j.last_content_change_at, e.updated_at, c.updated_at) as lastmod
      from public.jobs j
      join public.companies c on c.id = j.company_id
      join public.job_effective_values e on e.job_id = j.id
      where ${CUSTOMER_ELIGIBLE_SQL}
      order by j.first_seen_at asc, j.id asc
      limit $1 offset $2
      `,
      [SITEMAP_CHUNK_SIZE, offset],
    );
    if (pageNum > 1 && rows.length === 0) {
      return new Response("Sitemap shard not found", { status: 404 });
    }
    const entries = rows.map((r) => {
      const slug = buildJobSlug(
        String(r.title),
        String(r.company_name),
        String(r.id),
      );
      return `  <url>\n    <loc>${escapeXml(`${origin}/jobs/${slug}`)}</loc>\n    <lastmod>${(r.lastmod as Date).toISOString()}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.8</priority>\n  </url>`;
    });
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
    setPublicDiscoveryCache(cacheKey, xml);
    return xmlResponse(xml);
  }

  if (path !== "/sitemap.xml") {
    return new Response("Sitemap not found", { status: 404 });
  }

  const [jobCountRes, compCountRes] = await Promise.all([
    pool.query(
      `
      select count(*)::int as total
      from public.jobs j
      join public.companies c on c.id = j.company_id
      join public.job_effective_values e on e.job_id = j.id
      where ${CUSTOMER_ELIGIBLE_SQL}
      `,
    ),
    pool.query(
      "select count(*)::int as total from public.companies where status = 'active'",
    ),
  ]);

  const jobCount = Number(jobCountRes.rows[0]?.total ?? 0);
  const compCount = Number(compCountRes.rows[0]?.total ?? 0);

  if (jobCount + compCount + 5 <= SITEMAP_CHUNK_SIZE) {
    const [companiesRes, jobsRes] = await Promise.all([
      pool.query(
        `
        select c.slug, c.updated_at as lastmod
        from public.companies c
        where c.status = 'active'
        order by c.created_at asc, c.id asc
        `,
      ),
      pool.query(
        `
        select
          j.id,
          e.title_normalized as title,
          c.name as company_name,
          greatest(j.published_at, j.last_content_change_at, e.updated_at, c.updated_at) as lastmod
        from public.jobs j
        join public.companies c on c.id = j.company_id
        join public.job_effective_values e on e.job_id = j.id
        where ${CUSTOMER_ELIGIBLE_SQL}
        order by j.first_seen_at desc, j.id desc
        `,
      ),
    ]);

    const urls = [
      ...buildStaticUrls(origin),
      ...companiesRes.rows.map(
        (r) =>
          `  <url>\n    <loc>${escapeXml(`${origin}/companies/${r.slug}`)}</loc>\n    <lastmod>${(r.lastmod as Date).toISOString()}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.7</priority>\n  </url>`,
      ),
      ...jobsRes.rows.map((r) => {
        const slug = buildJobSlug(
          String(r.title),
          String(r.company_name),
          String(r.id),
        );
        return `  <url>\n    <loc>${escapeXml(`${origin}/jobs/${slug}`)}</loc>\n    <lastmod>${(r.lastmod as Date).toISOString()}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.8</priority>\n  </url>`;
      }),
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
    setPublicDiscoveryCache(cacheKey, xml);
    return xmlResponse(xml);
  }

  const jobShards = Math.max(1, Math.ceil(jobCount / SITEMAP_CHUNK_SIZE));
  const indexEntries = [
    `  <sitemap>\n    <loc>${escapeXml(`${origin}/sitemaps/static.xml`)}</loc>\n  </sitemap>`,
    `  <sitemap>\n    <loc>${escapeXml(`${origin}/sitemaps/companies.xml`)}</loc>\n  </sitemap>`,
    ...Array.from(
      { length: jobShards },
      (_, idx) =>
        `  <sitemap>\n    <loc>${escapeXml(`${origin}/sitemaps/jobs-${idx + 1}.xml`)}</loc>\n  </sitemap>`,
    ),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexEntries.join("\n")}\n</sitemapindex>\n`;
  setPublicDiscoveryCache(cacheKey, xml);
  return xmlResponse(xml);
}
