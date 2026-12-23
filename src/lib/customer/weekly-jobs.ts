import type {
  CustomerSearchFilters,
  DiscoveredWindow,
  DiscoveryWorkplaceFilter,
} from "../../shared/jobs-discovery";
import type {
  CustomerExperienceLevel,
  CustomerWorkplaceType,
  PreferredLocationInput,
} from "../../shared/customer";
import { fetchPublicJobs } from "./discovery";
import { experienceBandFromLevel } from "./experience";
import type { CustomerJobCardItem } from "../../shared/jobs-discovery";

/**
 * "We found N <role> jobs this week": the onboarding answers turned into the
 * public job search (/api/jobs) with discovered=7d, so N is the number of
 * customer-visible jobs we first found in the last 7 days (jobs.first_seen_at)
 * for those roles, work style and places. Used by the sign-up screen (from
 * the answers kept in the browser) and by /welcome (from saved preferences).
 */

export type WeeklyJobsAnswers = {
  roles: {
    normalized_role_id: string | null;
    custom_role_text: string | null;
    label: string;
  }[];
  workplace_types: CustomerWorkplaceType[];
  locations: PreferredLocationInput[];
  /** The saved experience level; leaves out jobs that clearly don't fit. */
  experience_level?: CustomerExperienceLevel | null;
};

export type WeeklyJobs = {
  total: number;
  /** The number also covers roles close to the picked ones (see below). */
  similar: boolean;
  latest: CustomerJobCardItem[];
};

const WORKPLACES: DiscoveryWorkplaceFilter[] = ["remote", "hybrid", "onsite"];

export function weeklyJobsFilters(
  answers: WeeklyJobsAnswers,
  limit: number,
  window: DiscoveredWindow = "7d",
): Partial<CustomerSearchFilters> {
  const roles = answers.roles
    .map((r) => r.normalized_role_id)
    .filter((id): id is string => Boolean(id));
  // A role typed in free text has no id: search its words instead.
  const custom = answers.roles.find((r) => !r.normalized_role_id);
  const remoteOnly =
    answers.workplace_types.length > 0 &&
    answers.workplace_types.every((w) => w === "remote");
  const places = remoteOnly ? [] : answers.locations;
  return {
    roles,
    q: roles.length ? "" : (custom?.custom_role_text ?? ""),
    workplaces: WORKPLACES.filter((w) =>
      (answers.workplace_types as string[]).includes(w),
    ),
    cities: places
      .filter((p) => p.location_type === "city" && p.city)
      .map((p) => p.city as string),
    regions: places
      .filter((p) => p.location_type === "region" && p.state_or_region)
      .map((p) => p.state_or_region as string),
    countries: places
      .filter((p) => p.location_type === "country")
      .map((p) => p.country_code),
    experience: experienceBandFromLevel(answers.experience_level),
    discovered: window,
    sort: "discovered",
    limit,
  };
}

/**
 * Picking Product Designer also shows UX, UI and interaction designer jobs
 * (role groups, server/roles/scope.ts). The headline has to say so, or its
 * number disagrees with the Product Designer page (43 and 39, Dec 23 test).
 */
function coversSimilarRoles(
  answers: WeeklyJobsAnswers,
  feed: { role_scope?: { roles: string[] } },
): boolean {
  const picked = new Set(answers.roles.map((r) => r.normalized_role_id));
  return Boolean(feed.role_scope?.roles.some((id) => !picked.has(id)));
}

export async function fetchWeeklyJobs(
  answers: WeeklyJobsAnswers,
  limit: number,
  signal?: AbortSignal,
): Promise<WeeklyJobs> {
  const feed = await fetchPublicJobs(weeklyJobsFilters(answers, limit), signal);
  return {
    total: feed.total,
    similar: coversSimilarRoles(answers, feed),
    latest: feed.items.slice(0, limit),
  };
}

export type MatchCounts = {
  /** Open jobs that match the answers, found at any time. */
  total: number;
  similar: boolean;
  /** Of those, first found in the last 7 days. */
  thisWeek: number;
  /** The newest few matches (this week's when there are any). */
  latest: CustomerJobCardItem[];
};

/**
 * The aha screen's numbers: every open match, and the ones posted this
 * week, both from the public job search with the same answers.
 */
export async function fetchMatchCounts(
  answers: WeeklyJobsAnswers,
  latest: number,
  signal?: AbortSignal,
): Promise<MatchCounts> {
  const [all, week] = await Promise.all([
    fetchPublicJobs(weeklyJobsFilters(answers, latest, "any"), signal),
    fetchPublicJobs(weeklyJobsFilters(answers, latest, "7d"), signal),
  ]);
  return {
    total: all.total,
    similar: coversSimilarRoles(answers, all),
    thisWeek: week.total,
    latest: (week.items.length ? week.items : all.items).slice(0, latest),
  };
}

/** "Product Designer", "Product Designer and UX Designer", "3 roles". */
export function rolesPhrase(answers: WeeklyJobsAnswers): string {
  const labels = answers.roles.map((r) => r.label).filter(Boolean);
  if (labels.length === 0) return "";
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.length} roles`;
}

/**
 * The sentence under the big number, such as "remote Product Designer jobs",
 * or "remote Product Designer and similar jobs" when close roles are counted.
 */
export function weeklyJobsHeadline(
  answers: WeeklyJobsAnswers,
  { total, similar }: { total: number; similar: boolean },
): string {
  const remoteOnly =
    answers.workplace_types.length > 0 &&
    answers.workplace_types.every((w) => w === "remote");
  const roles = rolesPhrase(answers);
  const manyRoles = answers.roles.length > 2;
  const noun = total === 1 ? "job" : "jobs";
  const named =
    similar && roles ? `${roles.replace(" and ", ", ")} and similar` : roles;
  const what = manyRoles
    ? `${remoteOnly ? "remote " : ""}${noun} for your ${roles}`
    : `${remoteOnly ? "remote " : ""}${named} ${noun}`;
  const places = remoteOnly ? [] : answers.locations;
  const where =
    places.length === 1
      ? ` in ${places[0].city ?? places[0].state_or_region ?? places[0].country_name}`
      : places.length > 1
        ? ` in your ${places.length} places`
        : "";
  return `${what}${where}`;
}
