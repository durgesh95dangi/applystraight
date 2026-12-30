import type { NormalizedJob } from "../../src/shared/normalization.ts";

/**
 * Where a new job may be stored (Durga, 30 Dec 2026: "only store jobs which
 * are remote us or india based ... i dont want to scrape jobs from other
 * country which is in office or hybrid").
 *
 * Kept: a remote job (anywhere), or a job with at least one place in the
 * United States or India, whatever its workplace. Also kept when no place has
 * a known country, so a job is never lost because its location could not be
 * read. Skipped: every known country is outside the US and India and the job
 * is not remote (on-site, hybrid or not stated).
 */
export const ALLOWED_COUNTRIES = new Set(["US", "IN"]);

export type PlaceDecision = "keep" | "keepUnknown" | "skip";

export function placeDecision(
  job: Pick<
    NormalizedJob,
    "workplace_type" | "locations" | "remote_eligible_countries"
  >,
): PlaceDecision {
  if (job.workplace_type === "remote") return "keep";
  const locations = job.locations ?? [];
  if (locations.some((place) => place.location_type === "remote"))
    return "keep";
  if (
    (job.remote_eligible_countries ?? []).some((code) =>
      ALLOWED_COUNTRIES.has(code.toUpperCase()),
    )
  )
    return "keep";
  const countries = locations
    .map((place) => place.country_code?.toUpperCase())
    .filter((code): code is string => !!code);
  if (!countries.length) return "keepUnknown";
  return countries.some((code) => ALLOWED_COUNTRIES.has(code))
    ? "keep"
    : "skip";
}
