import { CustomerError, type CustomerPublicJob } from "./customer.ts";
import { employmentTypes, seniorities } from "./normalization.ts";

export const discoveryWorkplaceValues = [
  "remote",
  "hybrid",
  "onsite",
  "unknown",
] as const;
export type DiscoveryWorkplaceFilter =
  (typeof discoveryWorkplaceValues)[number];

export const discoveryEmploymentValues = employmentTypes.filter(
  (t) => t !== "unknown",
);
export const discoveryEmploymentFilterValues = [...employmentTypes] as const;

export const discoverySeniorityValues = seniorities.filter(
  (s) => s !== "unknown",
);
export const discoverySeniorityFilterValues = [...seniorities] as const;

/** Onboarding experience answers (Durga, 21 Dec 2026). */
export const customerExperienceBands = ["fresher", "1-3", "3-5", "5+"] as const;
export type CustomerExperienceBand = (typeof customerExperienceBands)[number];

export const EXPERIENCE_BAND_LABELS: Record<CustomerExperienceBand, string> = {
  fresher: "Fresher",
  "1-3": "1 to 3 years",
  "3-5": "3 to 5 years",
  "5+": "5+ years",
};

/**
 * Job levels kept for each answer. "unknown" is always kept: about half of
 * the jobs carry no level, and dropping them would hide most matches. "mid"
 * is kept wherever it could fit (few jobs are tagged mid today). Senior jobs
 * are only for "5+" (Durga, 2 Jan 2027); server/customer/search.ts also
 * leaves out jobs without a level whose title says senior or lead.
 */
export const EXPERIENCE_BAND_LEVELS: Record<
  CustomerExperienceBand,
  readonly (typeof seniorities)[number][]
> = {
  fresher: ["internship", "entry", "junior", "unknown"],
  "1-3": ["entry", "junior", "mid", "unknown"],
  "3-5": ["mid", "unknown"],
  "5+": [
    "mid",
    "senior",
    "lead",
    "staff",
    "principal",
    "manager",
    "director",
    "executive",
    "unknown",
  ],
};

export const discoveredWindowValues = [
  "24h",
  "3d",
  "7d",
  "14d",
  "30d",
  "any",
] as const;
export type DiscoveredWindow = (typeof discoveredWindowValues)[number];

/**
 * Explore's date window when the address names none. Any date since 2 Jan 2027
 * (it was this week): the number on the sign-up screens is then the number
 * the list shows, and the newest jobs still come first.
 */
export const EXPLORE_DEFAULT_WINDOW: DiscoveredWindow = "any";

export const DAILY_JOB_CUTOFF_HOUR = 9;
/**
 * New-job admission is based on job identity, not on a posting-date window.
 * An unseen job ID is new. Its posting date only excludes stale listings:
 * older than NEW_JOB_MAX_AGE_DAYS on a board that has synced before, or older
 * than BASELINE_MAX_AGE_DAYS on a board's first sync (so adding a company does
 * not flood "new" with its back catalogue). Unknown dates are admitted.
 */
export const NEW_JOB_MAX_AGE_DAYS = 2;
export const BASELINE_MAX_AGE_DAYS = 7;
/** "New" feeds and counters look back this many hours on first_seen_at. */
export const NEW_JOB_LOOKBACK_HOURS = 24;
export const DAILY_JOB_TIMEZONE = "Asia/Kolkata";

function tzWallParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: string) =>
    Number(parts.find((entry) => entry.type === type)?.value ?? 0);
  return {
    year: part("year"),
    month: part("month"),
    day: part("day"),
    hour: part("hour"),
    minute: part("minute"),
    second: part("second"),
  };
}

function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  timeZone: string,
): Date {
  const guessMs = Date.UTC(year, month - 1, day, hour, 0, 0, 0);
  const first = tzWallParts(new Date(guessMs), timeZone);
  const firstRepMs = Date.UTC(
    first.year,
    first.month - 1,
    first.day,
    first.hour,
    first.minute,
    first.second,
    0,
  );
  const candidate = new Date(guessMs + (guessMs - firstRepMs));
  const second = tzWallParts(candidate, timeZone);
  const secondRepMs = Date.UTC(
    second.year,
    second.month - 1,
    second.day,
    second.hour,
    second.minute,
    second.second,
    0,
  );
  return new Date(candidate.getTime() + (guessMs - secondRepMs));
}

/**
 * Returns the fixed 24-hour daily job cycle [start, end) anchored at `cutoffHour`
 * (default 09:00 AM Asia/Kolkata) so jobs remain fixed until the next cutoff.
 */
export function getFixedDailyWindow(
  now: Date = new Date(),
  cutoffHour = DAILY_JOB_CUTOFF_HOUR,
  timeZone = DAILY_JOB_TIMEZONE,
): { start: Date; end: Date; cutoffHour: number; timeZone: string } {
  const safeHour = Math.max(0, Math.min(23, Math.floor(cutoffHour)));
  const local = tzWallParts(now, timeZone);
  const anchor = new Date(Date.UTC(local.year, local.month - 1, local.day));
  if (local.hour < safeHour) {
    anchor.setUTCDate(anchor.getUTCDate() - 1);
  }
  const start = zonedWallTimeToUtc(
    anchor.getUTCFullYear(),
    anchor.getUTCMonth() + 1,
    anchor.getUTCDate(),
    safeHour,
    timeZone,
  );
  const next = new Date(anchor.getTime());
  next.setUTCDate(next.getUTCDate() + 1);
  const end = zonedWallTimeToUtc(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate(),
    safeHour,
    timeZone,
  );
  return { start, end, cutoffHour: safeHour, timeZone };
}

export const sortOptionValues = [
  "relevance",
  /** Best fit for the person's filters first, then newest. */
  "match",
  "discovered",
  "company",
  "salary_desc",
  "salary_asc",
] as const;
export type CustomerSortOption = (typeof sortOptionValues)[number];

export const salaryPeriodValues = [
  "hourly",
  "daily",
  "weekly",
  "monthly",
  "annual",
] as const;
export type SalaryPeriodFilter = (typeof salaryPeriodValues)[number];

export type CustomerJobCardItem = CustomerPublicJob & {
  slug: string;
  company_slug: string;
  departments: string[];
  remote_eligibility:
    | "worldwide"
    | "country_restricted"
    | "region_restricted"
    | "location_restricted"
    | "unknown";
  remote_eligible_countries: string[];
  remote_eligible_regions: string[];
  remote_label: string | null;
  source_updated_at: string | null;
  recently_updated: boolean;
  /** Why this job is in the list: "Frontend Developer", "Remote from India". */
  match_reasons?: string[];
  /** What was asked for but the company does not say. */
  match_gaps?: string[];
  match_score?: number;
  /** One job posted for several places is one card; 1 when it is one place. */
  location_count?: number;
  saved?: boolean;
};

export type CustomerMatchingWeights = {
  role_weight: number;
  location_weight: number;
  workplace_weight: number;
  employment_weight: number;
  /** Not used: customer matching ignores experience level. */
  experience_weight: number;
  freshness_weight: number;
  freshness_24h: number;
  freshness_3d: number;
  freshness_7d: number;
  freshness_14d: number;
  freshness_30d: number;
  related_role_factor: number;
  family_role_factor: number;
  category_role_factor: number;
  custom_title_factor: number;
  min_recommendation_score: number;
};

export const defaultCustomerMatchingWeights: CustomerMatchingWeights = {
  role_weight: 40,
  location_weight: 25,
  workplace_weight: 15,
  employment_weight: 10,
  experience_weight: 5,
  freshness_weight: 5,
  freshness_24h: 5,
  freshness_3d: 4,
  freshness_7d: 3,
  freshness_14d: 2,
  freshness_30d: 1,
  related_role_factor: 0.7,
  family_role_factor: 0.55,
  category_role_factor: 0.35,
  custom_title_factor: 0.85,
  min_recommendation_score: 25,
};

export type CustomerSearchFilters = {
  q: string;
  roles: string[];
  /** Also show the roles' opt-in adjacent roles (URL adjacent=1). */
  adjacent?: boolean;
  categories: string[];
  countries: string[];
  regions: string[];
  cities: string[];
  workplaces: DiscoveryWorkplaceFilter[];
  employments: string[];
  /**
   * Experience levels a job may carry (job_effective_values.seniority_level).
   * Filled only from ?experience= (the onboarding answer); always includes
   * "unknown", because most jobs carry no level.
   */
  seniorities: string[];
  /** The onboarding experience answer, when given (?experience=). */
  experience?: CustomerExperienceBand | null;
  companies: string[];
  discovered: DiscoveredWindow;
  salaryMin: number | null;
  salaryCurrency: string | null;
  salaryPeriod: SalaryPeriodFilter | null;
  sort: CustomerSortOption;
  hasExplicitSort: boolean;
  limit: number;
  cursor: string | null;
};

export type CustomerFacetOption = {
  value: string;
  label: string;
  count: number;
  meta?: string | null;
};

export type CustomerFilterFacets = {
  total_eligible_jobs: number;
  roles: CustomerFacetOption[];
  categories: CustomerFacetOption[];
  countries: CustomerFacetOption[];
  cities: (CustomerFacetOption & { country_code: string })[];
  workplaces: CustomerFacetOption[];
  employments: CustomerFacetOption[];
  seniorities: CustomerFacetOption[];
  companies: (CustomerFacetOption & { slug: string })[];
  salary_currencies: CustomerFacetOption[];
  salary_periods: CustomerFacetOption[];
  generated_at: string;
};

export type CustomerSuggestion = {
  type: "role" | "alias" | "company" | "location";
  value: string;
  label: string;
  meta: string | null;
  job_count: number;
  filter_key: "role" | "q" | "company" | "country" | "city";
  country_code?: string;
};

/** Roles a role filter covered, and the opt-in adjacent roles it can add. */
export type CustomerRoleScope = {
  roles: string[];
  /** The roles named in the filter, with names (for the role chip). */
  chosen?: { id: string; name: string }[];
  adjacent: { id: string; name: string }[];
  adjacent_included: boolean;
};

export type CustomerFeedResponse = {
  role_scope?: CustomerRoleScope;
  items: CustomerJobCardItem[];
  total: number;
  limit: number;
  next_cursor: string | null;
  has_more: boolean;
  sort: CustomerSortOption;
  filters_applied: number;
};

export type CustomerRecommendationsResponse = {
  mode: "personalized" | "general";
  exact_matches: CustomerJobCardItem[];
  /**
   * The chosen role with a weaker fit (for example experience level), plus
   * adjacent roles only when the customer turned them on.
   */
  broader_matches: CustomerJobCardItem[];
  role_scope?: CustomerRoleScope;
  /** The chosen role outside the chosen places; filled when exact matches are few. */
  elsewhere_matches: CustomerJobCardItem[];
  /** Newest jobs of any role; general mode only (no role chosen). */
  recent_fallback: CustomerJobCardItem[];
  total_exact: number;
  limit: number;
  next_cursor: string | null;
  has_more: boolean;
  applied_actions: { label: string; to: string }[];
  weights_version: number;
};

const MAX_FILTER_ITEMS = 20;
const ISO_COUNTRY_RE = /^[A-Z]{2}$/;
const ID_SLUG_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,119}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURRENCY_RE = /^[A-Z]{3}$/;

function splitMultiParam(params: URLSearchParams, name: string): string[] {
  const raw = params.getAll(name);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    for (const part of entry.split(",")) {
      const trimmed = part.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      if (trimmed.length > 120 || /\u0000/.test(trimmed)) {
        throw new CustomerError(
          400,
          "INVALID_FILTER",
          `Invalid parameter value for ${name}.`,
        );
      }
      seen.add(trimmed);
      out.push(trimmed);
      if (out.length > MAX_FILTER_ITEMS) {
        throw new CustomerError(
          400,
          "TOO_MANY_FILTERS",
          `Select at most ${MAX_FILTER_ITEMS} values for ${name}.`,
        );
      }
    }
  }
  return out;
}

export function parseCustomerSearchParams(
  params: URLSearchParams,
  defaults?: { sort?: CustomerSortOption; defaultLimit?: number },
): CustomerSearchFilters {
  const rawQ = params.get("q") ?? "";
  if (rawQ.length > 120 || /\u0000/.test(rawQ)) {
    throw new CustomerError(
      400,
      "INVALID_QUERY",
      "Search queries must be 120 characters or fewer.",
    );
  }
  const q = rawQ.replace(/\s+/g, " ").trim();

  const roles = splitMultiParam(params, "role").map((r) => {
    if (!ID_SLUG_RE.test(r)) {
      throw new CustomerError(400, "INVALID_ROLE", "Invalid role filter.");
    }
    return r;
  });

  const categories = splitMultiParam(params, "category").map((c) => {
    if (!ID_SLUG_RE.test(c)) {
      throw new CustomerError(
        400,
        "INVALID_CATEGORY",
        "Invalid category filter.",
      );
    }
    return c;
  });

  const countries = splitMultiParam(params, "country").map((c) => {
    const upper = c.toUpperCase();
    if (!ISO_COUNTRY_RE.test(upper)) {
      throw new CustomerError(
        400,
        "INVALID_COUNTRY",
        "Country filters must be 2-letter ISO codes.",
      );
    }
    return upper;
  });

  const regions = splitMultiParam(params, "region");
  const cities = splitMultiParam(params, "city");

  const workplaces = splitMultiParam(params, "workplace").map((w) => {
    const lower = w.toLowerCase();
    if (!discoveryWorkplaceValues.includes(lower as DiscoveryWorkplaceFilter)) {
      throw new CustomerError(
        400,
        "INVALID_WORKPLACE",
        "Invalid workplace filter.",
      );
    }
    return lower as DiscoveryWorkplaceFilter;
  });

  const employments = splitMultiParam(params, "employment").map((e) => {
    const lower = e.toLowerCase();
    if (
      !discoveryEmploymentFilterValues.includes(
        lower as (typeof discoveryEmploymentFilterValues)[number],
      )
    ) {
      throw new CustomerError(
        400,
        "INVALID_EMPLOYMENT",
        "Invalid employment type filter.",
      );
    }
    return lower;
  });

  // Explore has no experience filter; old links with ?seniority= are accepted
  // and ignored. The onboarding answer (?experience=) leaves out jobs whose
  // level clearly does not fit and keeps the many that carry no level.
  const rawExperience = params.get("experience")?.trim() || null;
  if (
    rawExperience &&
    !customerExperienceBands.includes(rawExperience as CustomerExperienceBand)
  ) {
    throw new CustomerError(
      400,
      "INVALID_EXPERIENCE",
      "Invalid experience filter.",
    );
  }
  const experience = rawExperience as CustomerExperienceBand | null;
  const senioritiesList: string[] = experience
    ? [...EXPERIENCE_BAND_LEVELS[experience]]
    : [];

  const companies = splitMultiParam(params, "company").map((comp) => {
    if (!UUID_RE.test(comp) && !ID_SLUG_RE.test(comp)) {
      throw new CustomerError(
        400,
        "INVALID_COMPANY",
        "Invalid company filter.",
      );
    }
    return comp;
  });

  const rawDiscovered = params.get("discovered")?.trim() || "any";
  if (!discoveredWindowValues.includes(rawDiscovered as DiscoveredWindow)) {
    throw new CustomerError(
      400,
      "INVALID_DISCOVERED_WINDOW",
      "Invalid discovery time window.",
    );
  }
  const discovered = rawDiscovered as DiscoveredWindow;

  const rawSalaryMin = params.get("salary_min")?.trim();
  let salaryMin: number | null = null;
  if (rawSalaryMin) {
    const parsed = Number(rawSalaryMin);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 10_000_000) {
      throw new CustomerError(
        400,
        "INVALID_SALARY",
        "Minimum salary must be a positive number.",
      );
    }
    salaryMin = Math.floor(parsed);
  }

  const rawCurrency =
    params.get("salary_currency")?.trim().toUpperCase() || null;
  if (rawCurrency && !CURRENCY_RE.test(rawCurrency)) {
    throw new CustomerError(
      400,
      "INVALID_CURRENCY",
      "Salary currency must be a 3-letter code such as USD or EUR.",
    );
  }

  const rawPeriod = params.get("salary_period")?.trim().toLowerCase() || null;
  if (
    rawPeriod &&
    !salaryPeriodValues.includes(rawPeriod as SalaryPeriodFilter)
  ) {
    throw new CustomerError(
      400,
      "INVALID_SALARY_PERIOD",
      "Invalid salary period.",
    );
  }

  if (salaryMin !== null && (!rawCurrency || !rawPeriod)) {
    throw new CustomerError(
      400,
      "SALARY_UNIT_REQUIRED",
      "Specify both salary currency and salary period when filtering by minimum salary.",
    );
  }

  const rawSort = params.get("sort")?.trim();
  const hasExplicitSort = Boolean(rawSort) && rawSort !== "published";
  // Latest found jobs first by default, including searches; relevance and the
  // other orders stay available when chosen explicitly. The old "published"
  // (company posted date) sort was removed for customers on 16 Dec 2026, so old
  // links that still carry it fall back to the default.
  let sort: CustomerSortOption = defaults?.sort ?? "discovered";
  if (rawSort && rawSort !== "published") {
    if (!sortOptionValues.includes(rawSort as CustomerSortOption)) {
      throw new CustomerError(400, "INVALID_SORT", "Invalid sort option.");
    }
    sort = rawSort as CustomerSortOption;
  }

  const rawLimit = params.get("limit")?.trim();
  let limit = defaults?.defaultLimit ?? 20;
  if (rawLimit) {
    const parsed = Number(rawLimit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) {
      throw new CustomerError(
        400,
        "INVALID_LIMIT",
        "Page size must be an integer between 1 and 50.",
      );
    }
    limit = parsed;
  }

  const cursor = params.get("cursor")?.trim() || null;
  if (cursor && (cursor.length > 512 || !/^[A-Za-z0-9_-]+$/.test(cursor))) {
    throw new CustomerError(
      400,
      "INVALID_CURSOR",
      "Pagination cursor is invalid.",
    );
  }

  const rawAdjacent = params.get("adjacent");
  const adjacent = rawAdjacent === "1" || rawAdjacent === "true";

  return {
    q,
    roles,
    adjacent,
    categories,
    countries,
    regions,
    cities,
    workplaces,
    employments,
    seniorities: senioritiesList,
    experience,
    companies,
    discovered,
    salaryMin,
    salaryCurrency: rawCurrency,
    salaryPeriod: rawPeriod as SalaryPeriodFilter | null,
    sort,
    hasExplicitSort,
    limit,
    cursor,
  };
}

export function buildSearchQueryString(
  filters: Partial<CustomerSearchFilters>,
): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.roles?.length) params.set("role", filters.roles.join(","));
  if (filters.adjacent) params.set("adjacent", "1");
  if (filters.categories?.length)
    params.set("category", filters.categories.join(","));
  if (filters.countries?.length)
    params.set("country", filters.countries.join(","));
  if (filters.regions?.length) params.set("region", filters.regions.join(","));
  if (filters.cities?.length) params.set("city", filters.cities.join(","));
  if (filters.workplaces?.length)
    params.set("workplace", filters.workplaces.join(","));
  if (filters.employments?.length)
    params.set("employment", filters.employments.join(","));
  if (filters.companies?.length)
    params.set("company", filters.companies.join(","));
  if (filters.experience) params.set("experience", filters.experience);
  if (filters.discovered && filters.discovered !== "any")
    params.set("discovered", filters.discovered);
  if (filters.salaryMin != null)
    params.set("salary_min", String(filters.salaryMin));
  if (filters.salaryCurrency)
    params.set("salary_currency", filters.salaryCurrency);
  if (filters.salaryPeriod) params.set("salary_period", filters.salaryPeriod);
  if (filters.sort) params.set("sort", filters.sort);
  if (filters.limit && filters.limit !== 20)
    params.set("limit", String(filters.limit));
  return params.toString();
}
