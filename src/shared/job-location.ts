/**
 * The line under a job's title that says where it is. Shared by the server's
 * HTML (server/customer/seo.ts) and the job page, so both say the same.
 */
import type { CustomerPublicJob } from "./customer.ts";
import type { CustomerJobCardItem } from "./jobs-discovery.ts";
import { remoteText } from "./job-text.ts";

export function formatSingleLocation(
  loc: CustomerPublicJob["locations"][number],
): string {
  // "Singapore, Singapore" is one place, and some companies send "-" as region.
  const parts = [loc.city, loc.state_or_region, loc.country].filter(
    (part) => part && part.trim() !== "-",
  );
  return [...new Set(parts)].join(", ") || loc.original_location;
}

export function formatJobLocationHeadline(
  job: Pick<
    CustomerJobCardItem,
    | "locations"
    | "workplace_type"
    | "remote_eligibility"
    | "remote_eligible_countries"
    | "remote_eligible_regions"
  >,
): string {
  const locs = job.locations ?? [];
  if (job.workplace_type === "remote") {
    // The same words as on the job's card.
    return remoteText(job) ?? "Remote";
  }

  const prefix =
    job.workplace_type === "hybrid"
      ? "Hybrid, "
      : job.workplace_type === "onsite"
        ? "Onsite, "
        : "";

  if (!locs.length) return "Location not specified";
  if (locs.length === 1) return `${prefix}${formatSingleLocation(locs[0])}`;
  if (locs.length === 2) {
    return `Multiple locations: ${formatSingleLocation(locs[0])} and ${formatSingleLocation(locs[1])}`;
  }
  return `Multiple locations: ${formatSingleLocation(locs[0])} (+${locs.length - 1} more)`;
}
