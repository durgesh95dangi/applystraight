/**
 * A person's answers (sign-up questions or Profile) as job list filters. The
 * only place that does this: the number shown during sign-up, the jobs page
 * all use it, so they always agree (Durga, 2 Jan 2027).
 */
import type {
  CustomerEmploymentType,
  CustomerExperienceLevel,
  CustomerWorkplaceType,
  PreferredLocationInput,
} from "./customer.ts";
import type {
  CustomerExperienceBand,
  CustomerSearchFilters,
  DiscoveryWorkplaceFilter,
} from "./jobs-discovery.ts";

/** The saved level back to an answer; null for "open" or nothing saved. */
export function experienceBandFromLevel(
  level: CustomerExperienceLevel | null | undefined,
): CustomerExperienceBand | null {
  switch (level) {
    case "internship":
    case "entry":
      return "fresher";
    case "junior":
      return "1-3";
    case "mid":
      return "3-5";
    case "senior":
    case "lead":
    case "staff":
    case "principal":
    case "manager":
    case "director":
    case "executive":
      return "5+";
    default:
      return null;
  }
}

export type JobAnswers = {
  roles: {
    normalized_role_id?: string | null;
    custom_role_text?: string | null;
  }[];
  workplace_types: CustomerWorkplaceType[];
  locations: PreferredLocationInput[];
  experience_level?: CustomerExperienceLevel | null;
  employment_types?: CustomerEmploymentType[];
};

/** Work types as filters; empty means any, which also covers "unknown". */
function workplaces(
  types: CustomerWorkplaceType[],
): DiscoveryWorkplaceFilter[] {
  const wanted = (["remote", "hybrid", "onsite"] as const).filter((type) =>
    types.includes(type),
  );
  if (types.includes("flexible") || wanted.length === 3) return [];
  // Hybrid and office are both fine: so is a job in the same city whose
  // company does not say which of the two it is.
  if (wanted.length === 2 && !wanted.includes("remote"))
    return [...wanted, "unknown"];
  return [...wanted];
}

export function filtersFromAnswers(
  answers: JobAnswers,
): Partial<CustomerSearchFilters> {
  const roles = answers.roles
    .map((role) => role.normalized_role_id)
    .filter((id): id is string => Boolean(id));
  // A role typed in free text has no id: search its words instead.
  const typed = answers.roles.find((role) => role.custom_role_text);
  const types = workplaces(answers.workplace_types);
  const remoteOnly = types.length === 1 && types[0] === "remote";
  // Remote jobs go by country; a city only matters for hybrid and office.
  const offices = remoteOnly ? [] : answers.locations;
  const unique = (values: (string | null | undefined)[]) => [
    ...new Set(values.filter((value): value is string => Boolean(value))),
  ];
  return {
    q: roles.length ? "" : (typed?.custom_role_text ?? ""),
    roles,
    workplaces: types,
    countries: unique(answers.locations.map((place) => place.country_code)),
    cities: unique(
      offices
        .filter((place) => place.location_type === "city")
        .map((place) => place.city),
    ),
    regions: unique(
      offices
        .filter((place) => place.location_type === "region")
        .map((place) => place.state_or_region),
    ),
    experience: experienceBandFromLevel(answers.experience_level),
    employments: (answers.employment_types ?? []).includes("no_preference")
      ? []
      : [...(answers.employment_types ?? [])],
    discovered: "any",
    sort: "match",
  };
}

/** Best fit first when the list is made for someone; else newest first. */
export const listSort = (filters: Partial<CustomerSearchFilters>) =>
  filters.roles?.length ||
  filters.experience ||
  filters.countries?.length ||
  filters.cities?.length
    ? ("match" as const)
    : ("discovered" as const);
