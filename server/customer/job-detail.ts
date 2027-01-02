import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { CustomerError } from "../../src/shared/customer.ts";
import {
  buildJobSlug,
  extractUuidFromSlug,
  type ApplicationSourceContext,
  type CustomerJobDetail,
  type CustomerJobDetailResponse,
  type JobReportReason,
} from "../../src/shared/customer-completion.ts";
import type { CustomerJobCardItem } from "../../src/shared/jobs-discovery.ts";
import {
  companyDisplayDescription,
  companyDisplayName,
  companyWebsite,
} from "../../src/shared/company-display.ts";
import { getPublicDiscoveryCache, setPublicDiscoveryCache } from "./cache.ts";
import { customerCardsSql, placesOf, sameJobs } from "./duplicates.ts";
import { pageLabel, peekSeoCatalogue, rolePageOfJob } from "./seo-catalogue.ts";
import {
  CUSTOMER_ELIGIBLE_SQL,
  formatRemoteLabel,
  mapRowToCustomerJobCard,
  validateSafeApplyUrl,
} from "./eligibility.ts";

type CachedJobDetailPayload = {
  canonical_slug: string;
  job: CustomerJobDetail;
  related_jobs: CustomerJobCardItem[];
  more_company_jobs: CustomerJobCardItem[];
  company_open_job_count: number;
  role_page: { path: string; label: string; count: number } | null;
  other_postings: { slug: string; places: string[] }[];
};

export const CARD_PROJECTION_SQL = `
  j.id,
  e.title_normalized as title,
  c.id as company_id,
  c.name as company_name,
  c.slug as company_slug,
  c.logo_url as company_logo_url,
  e.normalized_role_id,
  r.name as normalized_role_name,
  e.job_category_id,
  cat.name as job_category_name,
  e.data->'departments_normalized' as departments,
  e.data->'locations' as locations,
  e.workplace_type,
  coalesce(e.remote_eligibility, j.remote_eligibility) as remote_eligibility,
  case when jsonb_typeof(e.data->'remote_eligible_countries') = 'array'
       then e.data->'remote_eligible_countries'
       else to_jsonb(j.remote_eligible_countries)
  end as remote_eligible_countries,
  case when jsonb_typeof(e.data->'remote_eligible_regions') = 'array'
       then e.data->'remote_eligible_regions'
       else to_jsonb(j.remote_eligible_regions)
  end as remote_eligible_regions,
  e.employment_type,
  e.seniority_level,
  e.data->'salary_ranges' as salary_ranges,
  left(nullif(btrim(e.data->>'description_text'), ''), 260) as description_excerpt,
  j.source_published_at,
  j.source_updated_at,
  j.first_seen_at as discovered_at,
  e.data->>'apply_url' as apply_url
`;

/**
 * Skills that legal and benefits text mentions on almost every job ("C" also
 * comes from "C-suite"). Shown only when they belong to the job's role.
 */
const BOILERPLATE_SKILLS = [
  "C",
  "R",
  "Accessibility",
  "Compensation and Benefits",
  "GDPR",
  "Learning and Development",
  "Networking",
  "Payroll",
  "Recruitment",
  "Talent Acquisition",
];
const MAX_SKILLS = 8;

/** Up to 8 skills: the role's own first, then the ones the text asks for. */
const SKILLS_SQL = `
  (
    select coalesce(json_agg(s.name order by s.of_role desc, s.asked, s.name), '[]')
    from (
      select k.name, rs.skill_id is not null as of_role,
        case js.requirement when 'required' then 0 when 'preferred' then 1 else 2 end as asked
      from public.job_skills js
      join public.skills k on k.id = js.skill_id and k.is_enabled
      left join public.role_skills rs
        on rs.skill_id = js.skill_id
        and rs.role_id = e.normalized_role_id
        and rs.is_enabled
        and rs.indicator <> 'negative'
      where js.job_id = j.id
        and (
          rs.skill_id is not null
          or (k.skill_type in ('technical', 'method', 'tool') and k.name <> all($2::text[]))
        )
      order by of_role desc, asked, k.name
      limit ${MAX_SKILLS}
    ) s
  )
`;

/** The most related jobs of one company. */
const RELATED_PER_COMPANY = 2;

/**
 * Jobs for the same role, by the stored role tag that also decides which jobs
 * a role's list shows, never by words in the title. One card per opening and
 * at most two per company. Jobs of the same level, work type and country come
 * first, then the newest. Without a role tag there is nothing to compare, so
 * none are shown (Durga, 2 Jan 2027).
 *
 * Ranks on ids first: with the card fields in the same query every job's
 * large stored text was read (8 s, 28 Dec 2026).
 */
async function relatedJobs(
  pool: Pool,
  job: {
    id: string;
    company_id: string;
    workplace_type: string;
    seniority_level: string;
    countries: string[];
  },
  options: { ownCompany: boolean; limit: number },
): Promise<CustomerJobCardItem[]> {
  const same = await sameJobs(pool);
  const own = [job.id, ...(same.get(job.id) ?? []).map((item) => item.id)];
  const { rows } = await pool.query(
    `
    with candidates as materialized (
      select
        j.id, j.first_seen_at,
        (case when e.seniority_level = $3 and $3 <> 'unknown' then 3 else 0 end)
        + (case when e.workplace_type = $4 and $4 <> 'unknown' then 2 else 0 end)
        + (case when coalesce(e.remote_eligibility, j.remote_eligibility) = 'worldwide'
          or exists (
            select 1 from public.job_effective_locations l
             where l.job_id = j.id and l.country_code = any($5::text[])
          ) then 4 else 0 end) as score,
        j.company_id
      from public.jobs j
      join public.companies c on c.id = j.company_id
      join public.job_effective_values e on e.job_id = j.id
      where ${await customerCardsSql(pool)}
        and j.id <> all($1::uuid[])
        and ($7::boolean or j.company_id <> $2)
        and exists (
          select 1 from public.job_role_tags mine
            join public.job_role_tags other on other.role_id = mine.role_id
           where mine.job_id = $6 and other.job_id = j.id
        )
    ),
    ranked as (
      select id, score, first_seen_at,
        row_number() over (
          partition by company_id order by score desc, first_seen_at desc, id
        ) as nth
      from candidates
    ),
    best as (
      select id, score from ranked where nth <= ${RELATED_PER_COMPANY}
      order by score desc, first_seen_at desc, id desc
      limit ${options.limit}
    )
    select ${CARD_PROJECTION_SQL}
    from best
    join public.jobs j on j.id = best.id
    join public.companies c on c.id = j.company_id
    join public.job_effective_values e on e.job_id = j.id
    join public.job_categories cat on cat.id = e.job_category_id
    left join public.job_roles r on r.id = e.normalized_role_id
    order by best.score desc, j.first_seen_at desc, j.id desc
    `,
    [
      own,
      job.company_id,
      job.seniority_level,
      job.workplace_type,
      job.countries,
      job.id,
      options.ownCompany,
    ],
  );
  return rows.map((row) => cardWithPlaces(row, same));
}

/** A card that says "4 locations" when the opening is posted that often. */
function cardWithPlaces(
  row: Parameters<typeof mapRowToCustomerJobCard>[0],
  same: Awaited<ReturnType<typeof sameJobs>>,
): CustomerJobCardItem {
  const item = mapRowToCustomerJobCard(row);
  const group = same.get(item.id);
  return group
    ? { ...item, location_count: placesOf(group).length || 1 }
    : item;
}

/** The date a company gave as the last day to apply, from its own job data. */
const DEADLINE_SQL = `
  (
    select case p.source_provider
      when 'greenhouse' then p.raw_source_data->>'application_deadline'
      when 'recruitee' then p.raw_source_data->>'close_at'
    end
    from directapply_auth.job_source_payloads p
    where p.job_id = j.id
  )
`;

const countryCodes = (locations: unknown): string[] =>
  Array.isArray(locations)
    ? [
        ...new Set(
          locations
            .map((place) => place?.country_code)
            .filter((code): code is string => typeof code === "string"),
        ),
      ]
    : [];

/** "2027-01-04 22:59:59 UTC" and ISO dates to ISO; anything else to null. */
export function parseDeadline(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const time = Date.parse(raw.trim().replace(/^(\S+) (\S+) UTC$/, "$1T$2Z"));
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

export async function getPublicJobDetail(
  pool: Pool,
  idOrSlug: string,
): Promise<CustomerJobDetailResponse> {
  const jobId = extractUuidFromSlug(idOrSlug);
  if (!jobId) {
    throw new CustomerError(404, "JOB_NOT_FOUND", "Job listing not found.");
  }

  const trimmedInput = idOrSlug.trim();
  const cacheKey = `job-detail:${jobId}`;
  const cached = getPublicDiscoveryCache<CachedJobDetailPayload>(cacheKey);
  if (cached) {
    return {
      availability: "available",
      canonical_slug: cached.canonical_slug,
      redirect_recommended: trimmedInput !== cached.canonical_slug,
      job: cached.job,
      related_jobs: cached.related_jobs,
      more_company_jobs: cached.more_company_jobs,
      company_open_job_count: cached.company_open_job_count,
      role_page: cached.role_page,
      other_postings: cached.other_postings,
    };
  }

  const { rows } = await pool.query(
    `
    select
      ${CARD_PROJECTION_SQL},
      r.role_family,
      e.data->>'description_html_sanitized' as description_html,
      e.data->>'description_text' as description_text,
      coalesce(j.last_seen_at, j.last_source_observed_at, j.first_seen_at) as last_checked_at,
      c.website_url as company_website_url,
      c.website_domain as company_website_domain,
      c.careers_url as company_careers_url,
      left(nullif(btrim(c.description), ''), 1200) as company_description,
      c.industry as company_industry,
      c.company_size as company_size,
      c.headquarters_city as company_headquarters_city,
      c.headquarters_country as company_headquarters_country,
      ${SKILLS_SQL} as skills,
      ${DEADLINE_SQL} as application_deadline
    from public.jobs j
    join public.companies c on c.id = j.company_id
    join public.job_effective_values e on e.job_id = j.id
    join public.job_categories cat on cat.id = e.job_category_id
    left join public.job_roles r on r.id = e.normalized_role_id
    where j.id = $1
      and ${CUSTOMER_ELIGIBLE_SQL}
    `,
    [jobId, BOILERPLATE_SKILLS],
  );

  const row = rows[0];
  if (!row) {
    // Check whether this job was legitimately expired/closed while active at company level.
    // Hidden, draft, duplicate-suppressed, admin-blocked, or inactive-company jobs stay 404.
    const { rows: closedRows } = await pool.query(
      `
      select
        j.id,
        e.title_normalized as title,
        c.id as company_id,
        c.name as company_name,
        c.slug as company_slug,
        c.logo_url as company_logo_url,
        e.normalized_role_id,
        e.job_category_id,
        e.data->'locations' as locations,
        e.workplace_type,
        e.employment_type,
        e.seniority_level,
        j.closed_at,
        j.first_seen_at as discovered_at
      from public.jobs j
      join public.companies c on c.id = j.company_id
      join public.job_effective_values e on e.job_id = j.id
      where j.id = $1
        and c.status = 'active'
        and j.source_status = 'closed'
        and j.visibility_status = 'published'
        and not j.duplicate_suppressed
        and not j.admin_blocked
      `,
      [jobId],
    );

    const closed = closedRows[0];
    if (!closed) {
      throw new CustomerError(404, "JOB_NOT_FOUND", "Job listing not found.");
    }

    const canonicalSlug = buildJobSlug(
      String(closed.title),
      String(closed.company_name),
      String(closed.id),
    );
    const alternatives = await relatedJobs(
      pool,
      {
        id: jobId,
        company_id: String(closed.company_id),
        workplace_type: String(closed.workplace_type ?? "unknown"),
        seniority_level: String(closed.seniority_level ?? "unknown"),
        countries: countryCodes(closed.locations),
      },
      { ownCompany: true, limit: 4 },
    );

    return {
      availability: "closed",
      canonical_slug: canonicalSlug,
      redirect_recommended: trimmedInput !== canonicalSlug,
      job: {
        id: String(closed.id),
        slug: canonicalSlug,
        title: String(closed.title),
        company_id: String(closed.company_id),
        company_name: companyDisplayName(String(closed.company_name), null),
        company_slug: String(closed.company_slug),
        company_logo_url:
          typeof closed.company_logo_url === "string"
            ? closed.company_logo_url
            : null,
        locations: Array.isArray(closed.locations) ? closed.locations : [],
        workplace_type: String(closed.workplace_type ?? "unknown"),
        employment_type: String(closed.employment_type ?? "unknown"),
        closed_at: closed.closed_at
          ? (closed.closed_at as Date).toISOString()
          : null,
        discovered_at: (closed.discovered_at as Date).toISOString(),
      },
      alternative_jobs: alternatives,
    };
  }

  const baseCard = mapRowToCustomerJobCard(row);
  const canonicalSlug = baseCard.slug;

  const same = await sameJobs(pool);
  const postings = same.get(jobId) ?? [];
  const cardsSql = await customerCardsSql(pool);

  const [companyCountRes, moreCompanyRes, related] = await Promise.all([
    pool.query(
      `
      select count(*)::int as total
      from public.jobs j
      join public.companies c on c.id = j.company_id
      join public.job_effective_values e on e.job_id = j.id
      where j.company_id = $1 and ${cardsSql}
      `,
      [baseCard.company_id],
    ),
    pool.query(
      `
      select ${CARD_PROJECTION_SQL}
      from public.jobs j
      join public.companies c on c.id = j.company_id
      join public.job_effective_values e on e.job_id = j.id
      join public.job_categories cat on cat.id = e.job_category_id
      left join public.job_roles r on r.id = e.normalized_role_id
      where j.company_id = $1
        and j.id <> all($2::uuid[])
        and ${cardsSql}
      order by
        (case when e.normalized_role_id = $3 then 10 else 0 end) desc,
        j.first_seen_at desc,
        j.id desc
      limit 4
      `,
      [
        baseCard.company_id,
        [jobId, ...postings.map((item) => item.id)],
        row.normalized_role_id ?? null,
      ],
    ),
    relatedJobs(
      pool,
      {
        id: jobId,
        company_id: baseCard.company_id,
        workplace_type: baseCard.workplace_type,
        seniority_level: baseCard.seniority_level,
        countries: countryCodes(baseCard.locations),
      },
      { ownCompany: false, limit: 6 },
    ),
  ]);

  // Website from the careers page domain, not a name match (Dec 14 review).
  const companyWebsiteUrl = validateSafeApplyUrl(
    companyWebsite(row.company_website_url, row.company_careers_url),
  );
  const detail: CustomerJobDetail = {
    ...baseCard,
    remote_label: formatRemoteLabel({
      workplace_type: baseCard.workplace_type,
      remote_eligibility: baseCard.remote_eligibility,
      remote_eligible_countries: baseCard.remote_eligible_countries,
      remote_eligible_regions: baseCard.remote_eligible_regions,
    }),
    role_family: typeof row.role_family === "string" ? row.role_family : null,
    description_html:
      typeof row.description_html === "string" ? row.description_html : null,
    description_text:
      typeof row.description_text === "string" ? row.description_text : null,
    last_checked_at: (row.last_checked_at as Date).toISOString(),
    canonical_url: `/jobs/${canonicalSlug}`,
    company_website_url: companyWebsiteUrl,
    company_website_domain: String(row.company_website_domain),
    company_careers_url: validateSafeApplyUrl(row.company_careers_url),
    company_description: companyDisplayDescription(
      row.company_description,
      row.company_website_domain,
    ),
    company_industry:
      typeof row.company_industry === "string" ? row.company_industry : null,
    company_size:
      typeof row.company_size === "string" ? row.company_size : null,
    company_headquarters_city:
      typeof row.company_headquarters_city === "string"
        ? row.company_headquarters_city
        : null,
    company_headquarters_country:
      typeof row.company_headquarters_country === "string"
        ? row.company_headquarters_country
        : null,
    skills: Array.isArray(row.skills) ? row.skills.map(String) : [],
    application_deadline: parseDeadline(row.application_deadline),
  };

  const moreCompanyJobs = moreCompanyRes.rows.map((item) =>
    cardWithPlaces(item, same),
  );
  // The same opening in other cities: each posting has its own page.
  const otherPostings = postings
    .filter((item) => item.id !== jobId && item.places.length)
    .map((item) => ({
      slug: buildJobSlug(item.title, item.company_name, item.id),
      places: item.places,
    }));
  const companyOpenJobCount = Number(companyCountRes.rows[0]?.total ?? 0);

  // Never waits: until a catalogue has loaded, the role link is left out.
  const catalogue = peekSeoCatalogue(pool);
  const page = catalogue ? rolePageOfJob(catalogue, jobId) : null;
  const rolePage = page
    ? { path: page.path, label: pageLabel(page), count: page.jobs.length }
    : null;

  const cachedPayload: CachedJobDetailPayload = {
    canonical_slug: canonicalSlug,
    job: detail,
    related_jobs: related,
    more_company_jobs: moreCompanyJobs,
    company_open_job_count: companyOpenJobCount,
    role_page: rolePage,
    other_postings: otherPostings,
  };
  setPublicDiscoveryCache(cacheKey, cachedPayload);

  return {
    availability: "available",
    canonical_slug: canonicalSlug,
    redirect_recommended: trimmedInput !== canonicalSlug,
    job: detail,
    related_jobs: related,
    more_company_jobs: moreCompanyJobs,
    company_open_job_count: companyOpenJobCount,
    role_page: rolePage,
    other_postings: otherPostings,
  };
}

export async function recordJobApplyClick(
  pool: Pool,
  params: {
    jobIdOrSlug: string;
    userId: string | null;
    sourceContext: ApplicationSourceContext;
    sessionKey: string | null;
  },
): Promise<{ recorded: boolean; apply_url: string }> {
  const jobId = extractUuidFromSlug(params.jobIdOrSlug);
  if (!jobId) {
    throw new CustomerError(404, "JOB_NOT_FOUND", "Job listing not found.");
  }

  const { rows } = await pool.query(
    `
    select j.id, e.data->>'apply_url' as apply_url
    from public.jobs j
    join public.companies c on c.id = j.company_id
    join public.job_effective_values e on e.job_id = j.id
    where j.id = $1 and ${CUSTOMER_ELIGIBLE_SQL}
    `,
    [jobId],
  );
  const row = rows[0];
  if (!row) {
    throw new CustomerError(
      404,
      "JOB_UNAVAILABLE",
      "This job listing is no longer accepting applications through ApplyStraight.",
    );
  }

  const applyUrl = validateSafeApplyUrl(row.apply_url);
  if (!applyUrl) {
    throw new CustomerError(
      404,
      "JOB_UNAVAILABLE",
      "A valid official employer application URL is unavailable.",
    );
  }

  try {
    await pool.query(
      `
      insert into public.job_application_clicks
        (job_id, user_id, source_context, session_key)
      values ($1, $2, $3, $4)
      `,
      [jobId, params.userId, params.sourceContext, params.sessionKey],
    );
  } catch {
    // Outbound analytics failure must never block navigating to the employer website
  }

  return { recorded: true, apply_url: applyUrl };
}

export function deriveAnonymousKey(ip: string, scope: string): string {
  const day = new Date().toISOString().slice(0, 10);
  return createHash("sha256")
    .update(`${scope}:${day}:${ip}`)
    .digest("hex")
    .slice(0, 32);
}

export async function submitCustomerJobReport(
  pool: Pool,
  params: {
    jobIdOrSlug: string;
    userId: string | null;
    reporterKey: string | null;
    reason: JobReportReason;
    description: string | null;
  },
): Promise<{ id: string; status: "pending" }> {
  const jobId = extractUuidFromSlug(params.jobIdOrSlug);
  if (!jobId) {
    throw new CustomerError(404, "JOB_NOT_FOUND", "Job listing not found.");
  }

  // Only allow reporting jobs that are publicly visible (eligible OR legitimately closed),
  // never drafts, hidden jobs, duplicate-suppressed jobs, or admin-blocked listings.
  const { rows: eligibleCheck } = await pool.query(
    `
    select j.id
    from public.jobs j
    join public.companies c on c.id = j.company_id
    join public.job_effective_values e on e.job_id = j.id
    where j.id = $1
      and c.status = 'active'
      and j.visibility_status = 'published'
      and not j.duplicate_suppressed
      and not j.admin_blocked
    `,
    [jobId],
  );
  if (!eligibleCheck.length) {
    throw new CustomerError(404, "JOB_NOT_FOUND", "Job listing not found.");
  }

  try {
    const { rows } = await pool.query(
      `
      insert into public.job_reports
        (job_id, reported_by_user_id, reporter_key, reason, description)
      values ($1, $2, $3, $4, $5)
      returning id, status
      `,
      [
        jobId,
        params.userId,
        params.userId ? null : params.reporterKey,
        params.reason,
        params.description,
      ],
    );
    return {
      id: String(rows[0].id),
      status: "pending",
    };
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "23505") {
      throw new CustomerError(
        409,
        "DUPLICATE_REPORT",
        "You already have an open report for this listing. Our team is reviewing it.",
      );
    }
    throw error;
  }
}
