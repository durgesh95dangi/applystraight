import english from "i18n-iso-countries/langs/en.json" with { type: "json" };
import { buildJobSlug } from "../../src/shared/customer-completion.ts";
import { companyDisplayName } from "../../src/shared/company-display.ts";
import type { CustomerJobCardItem } from "../../src/shared/jobs-discovery.ts";
import { cleanJobTitle, cleanLocations } from "../../src/shared/job-text.ts";

const ISO_COUNTRY_NAMES: Record<string, string> = Object.fromEntries(
  Object.entries(english.countries)
    .filter(([code]) => code !== "XK")
    .map(([code, names]) => [
      code,
      Array.isArray(names) ? String(names[0]) : String(names),
    ]),
);

export function countryNameFromCode(code: string): string {
  return ISO_COUNTRY_NAMES[code.toUpperCase()] ?? code.toUpperCase();
}

/**
 * Centralized customer job eligibility predicate.
 * Enforces: active company, active source job, published visibility, valid effective
 * publication state, valid HTTP(S) apply URL, zero open blocking issues,
 * not duplicate-suppressed, and not administratively blocked.
 * Dec 14 review: the job's stored role (job_role_tags) must be one of the
 * enabled roles, so jobs outside the role list (non-tech) are left out.
 */
export const CUSTOMER_ELIGIBLE_SQL = `
  j.is_customer_eligible
  and c.status = 'active'
  and e.data->>'apply_url' ~ '^https?://[^[:space:]]+$'
  and not exists (
    select 1
    from public.job_review_issues b
    where b.job_id = j.id
      and b.severity = 'blocking'
      and b.status = 'open'
  )
  and exists (
    select 1
    from public.job_role_tags rt
    join public.job_roles jr on jr.id = rt.role_id and jr.is_enabled
    where rt.job_id = j.id
  )
`.trim();

export function validateSafeApplyUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function formatRemoteLabel(params: {
  workplace_type: string;
  remote_eligibility: string;
  remote_eligible_countries: string[];
  remote_eligible_regions: string[];
}): string | null {
  if (params.workplace_type !== "remote") return null;
  switch (params.remote_eligibility) {
    case "worldwide":
      return "Remote, worldwide";
    case "country_restricted": {
      const names = params.remote_eligible_countries
        .filter(Boolean)
        .map(countryNameFromCode);
      if (!names.length) return "Remote, country restricted";
      if (names.length <= 2) return `Remote, ${names.join(", ")}`;
      return `Remote, ${names.slice(0, 2).join(", ")} (+${names.length - 2})`;
    }
    case "region_restricted": {
      const regions = params.remote_eligible_regions.filter(Boolean);
      if (!regions.length) return "Remote, region restricted";
      if (regions.length <= 2) return `Remote, ${regions.join(", ")}`;
      return `Remote, ${regions.slice(0, 2).join(", ")} (+${regions.length - 2})`;
    }
    case "location_restricted":
      return "Remote, location restricted";
    default:
      return "Remote, location limits not given";
  }
}

export function mapRowToCustomerJobCard(
  row: Record<string, any>,
): CustomerJobCardItem {
  const applyUrl = validateSafeApplyUrl(row.apply_url);
  if (!applyUrl) {
    throw new Error(`Invalid customer apply_url for job ${row.id}`);
  }
  const countries = Array.isArray(row.remote_eligible_countries)
    ? (row.remote_eligible_countries as string[])
    : [];
  const regions = Array.isArray(row.remote_eligible_regions)
    ? (row.remote_eligible_regions as string[])
    : [];
  const publishedAt =
    row.source_published_at instanceof Date
      ? row.source_published_at
      : row.source_published_at
        ? new Date(String(row.source_published_at))
        : null;
  const updatedAt =
    row.source_updated_at instanceof Date
      ? row.source_updated_at
      : row.source_updated_at
        ? new Date(String(row.source_updated_at))
        : null;
  const discoveredAt =
    row.discovered_at instanceof Date
      ? row.discovered_at
      : new Date(String(row.discovered_at));

  const recentlyUpdated =
    updatedAt !== null &&
    publishedAt !== null &&
    updatedAt.getTime() - publishedAt.getTime() > 6 * 3600 * 1000 &&
    Date.now() - updatedAt.getTime() <= 14 * 86400 * 1000;

  const locations = cleanLocations(row.locations);
  return {
    id: String(row.id),
    // From the company's own title, so a job's address never changes.
    slug: buildJobSlug(
      String(row.title),
      String(row.company_name),
      String(row.id),
    ),
    title: cleanJobTitle(String(row.title), locations),
    company_id: String(row.company_id),
    // Never a web address or page title (Dec 14 review).
    company_name: companyDisplayName(String(row.company_name), null),
    company_slug: String(row.company_slug),
    company_logo_url:
      typeof row.company_logo_url === "string" ? row.company_logo_url : null,
    normalized_role_id:
      typeof row.normalized_role_id === "string"
        ? row.normalized_role_id
        : null,
    normalized_role_name:
      typeof row.normalized_role_name === "string"
        ? row.normalized_role_name
        : null,
    job_category_id: String(row.job_category_id),
    job_category_name: String(row.job_category_name),
    departments: Array.isArray(row.departments)
      ? (row.departments as unknown[]).filter(
          (d): d is string => typeof d === "string" && d.length > 0,
        )
      : [],
    locations,
    workplace_type: row.workplace_type ?? "unknown",
    remote_eligibility: row.remote_eligibility ?? "unknown",
    remote_eligible_countries: countries,
    remote_eligible_regions: regions,
    remote_label: formatRemoteLabel({
      workplace_type: String(row.workplace_type ?? "unknown"),
      remote_eligibility: String(row.remote_eligibility ?? "unknown"),
      remote_eligible_countries: countries,
      remote_eligible_regions: regions,
    }),
    employment_type: String(row.employment_type ?? "unknown"),
    seniority_level: String(row.seniority_level ?? "unknown"),
    description_excerpt:
      typeof row.description_excerpt === "string"
        ? row.description_excerpt
        : null,
    salary_ranges: Array.isArray(row.salary_ranges) ? row.salary_ranges : [],
    source_published_at: publishedAt ? publishedAt.toISOString() : null,
    source_updated_at: updatedAt ? updatedAt.toISOString() : null,
    recently_updated: recentlyUpdated,
    discovered_at: discoveredAt.toISOString(),
    apply_url: applyUrl,
    ...(Array.isArray(row.match_reasons)
      ? { match_reasons: row.match_reasons as string[] }
      : {}),
    ...(Array.isArray(row.match_gaps)
      ? { match_gaps: row.match_gaps as string[] }
      : {}),
    ...(typeof row.location_count === "number"
      ? { location_count: row.location_count }
      : {}),
    ...(typeof row.match_score === "number"
      ? { match_score: row.match_score }
      : {}),
  };
}
