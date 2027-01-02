import {
  EXPERIENCE_BAND_LABELS,
  type CustomerJobCardItem,
  type CustomerSearchFilters,
} from "../../src/shared/jobs-discovery.ts";
import { countryFromCode, shownCity } from "../../src/shared/job-text.ts";
import { regionsOfCountries } from "./regions.ts";

const WORK: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "Office",
};

/**
 * Why a job is in this list, from the filters it passed: "Frontend Developer",
 * "3 to 5 years", "Remote from India". Only what the company says counts as a
 * reason; what it leaves out goes in `gaps`.
 */
export function matchReasons(
  job: CustomerJobCardItem,
  roleName: string | null,
  filters: CustomerSearchFilters,
): { reasons: string[]; gaps: string[] } {
  const reasons: string[] = [];
  const gaps: string[] = [];
  if (filters.roles.length && roleName) reasons.push(roleName);
  if (filters.q) reasons.push(`your search “${filters.q}”`);
  if (filters.experience) {
    if (job.seniority_level !== "unknown")
      reasons.push(EXPERIENCE_BAND_LABELS[filters.experience]);
    else gaps.push("experience level");
  }
  const home = filters.countries;
  const inHome = job.locations.find((place) =>
    home.includes(place.country_code ?? ""),
  );
  if (home.length && job.workplace_type === "remote") {
    const stated = job.remote_eligible_countries.find((code) =>
      home.includes(code),
    );
    const open =
      job.remote_eligibility === "worldwide" ||
      job.remote_eligible_regions.some((region) =>
        regionsOfCountries(home).includes(region.toLowerCase().trim()),
      );
    if (stated || open)
      reasons.push(`Remote from ${countryFromCode(stated ?? home[0])}`);
    else if (inHome?.country_code)
      reasons.push(`Remote, listed in ${countryFromCode(inHome.country_code)}`);
    else {
      reasons.push("Remote");
      gaps.push("which countries");
    }
  } else if (home.length || filters.cities.length || filters.regions.length) {
    const cities = filters.cities.map((city) => shownCity(city).toLowerCase());
    const place =
      job.locations.find((item) =>
        cities.includes((item.city ?? "").toLowerCase()),
      ) ?? inHome;
    const where =
      place?.city ??
      (place?.country_code ? countryFromCode(place.country_code) : null);
    const work = WORK[job.workplace_type];
    if (where) reasons.push(work ? `${work} in ${where}` : `In ${where}`);
    if (!work) gaps.push("office or hybrid");
  } else if (filters.workplaces.length && WORK[job.workplace_type])
    reasons.push(WORK[job.workplace_type]);
  return { reasons, gaps };
}
