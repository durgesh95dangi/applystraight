/**
 * The line under a job's title that says where it is. Shared by the server's
 * HTML (server/customer/seo.ts) and the job page, so both say the same.
 */
import type { CustomerPublicJob } from "./customer.ts";
import type { CustomerJobCardItem } from "./jobs-discovery.ts";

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
    "locations" | "workplace_type" | "remote_label"
  >,
): string {
  const locs = job.locations ?? [];
  if (job.workplace_type === "remote") {
    if (job.remote_label) return job.remote_label;
    if (locs.length === 1) return `Remote, ${formatSingleLocation(locs[0])}`;
    if (locs.length > 1) {
      return `Remote, ${formatSingleLocation(locs[0])} (+${locs.length - 1} more)`;
    }
    return "Remote, location limits not given";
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
