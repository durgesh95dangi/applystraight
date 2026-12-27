import type {
  CustomerSearchFilters,
  DiscoveryWorkplaceFilter,
} from "../../shared/jobs-discovery";
import type {
  CustomerExperienceLevel,
  CustomerWorkplaceType,
  PreferredLocationInput,
} from "../../shared/customer";
import { customerRequest } from "./api";
import { fetchPublicJobs } from "./discovery";
import { experienceBandFromLevel } from "./experience";
import type { CustomerJobCardItem } from "../../shared/jobs-discovery";

/**
 * "N jobs found for your 3 roles": the onboarding answers turned into numbers
 * for the matches screen and /welcome. N is every job we ever found for the
 * roles, open or closed, whatever the other answers (Durga, 27 Dec 2026). The
 * job cards under it are open jobs that fit all the answers.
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

const WORKPLACES: DiscoveryWorkplaceFilter[] = ["remote", "hybrid", "onsite"];

function openJobsFilters(
  answers: WeeklyJobsAnswers,
  limit: number,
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
    discovered: "any",
    sort: "discovered",
    limit,
  };
}

export type MatchCounts = {
  /** Every job ever found for the roles. */
  total: number;
  /**
   * The number also covers roles close to the picked ones: Product Designer
   * counts UX, UI and interaction designer jobs (server/roles/scope.ts). The
   * headline says so.
   */
  similar: boolean;
  /** Open jobs that fit all the answers. */
  open: number;
  /** The newest few of the open ones. */
  latest: CustomerJobCardItem[];
};

export async function fetchMatchCounts(
  answers: WeeklyJobsAnswers,
  latest: number,
  signal?: AbortSignal,
): Promise<MatchCounts> {
  const roles = new URLSearchParams();
  for (const role of answers.roles)
    if (role.normalized_role_id) roles.append("role", role.normalized_role_id);
    else if (role.custom_role_text)
      roles.append("title", role.custom_role_text);
  const [found, open] = await Promise.all([
    customerRequest<{ total: number; similar: boolean }>(
      `/api/jobs/found?${roles}`,
      { signal },
    ),
    fetchPublicJobs(openJobsFilters(answers, latest), signal),
  ]);
  return {
    ...found,
    open: open.total,
    latest: open.items.slice(0, latest),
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
 * The words after the big number: "Product Designer jobs", "Product Designer
 * and similar jobs" when close roles are counted, or with `found` "jobs found
 * for your 3 roles".
 */
export function roleJobsPhrase(
  answers: WeeklyJobsAnswers,
  { total, similar }: { total: number; similar: boolean },
  found = false,
): string {
  const roles = rolesPhrase(answers);
  const noun = `${total === 1 ? "job" : "jobs"}${found ? " found" : ""}`;
  if (!roles) return noun;
  if (answers.roles.length > 2) return `${noun} for your ${roles}`;
  return similar
    ? `${roles.replace(" and ", ", ")} and similar ${noun}`
    : `${roles} ${noun}`;
}
