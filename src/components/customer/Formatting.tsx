import type { CustomerPublicJob } from "../../shared/customer";
import type { CustomerJobCardItem } from "../../shared/jobs-discovery";

export function formatEnumLabel(value: string): string | null {
  if (!value || value === "unknown") return null;
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

export function formatSingleLocation(
  loc: CustomerPublicJob["locations"][number],
): string {
  return (
    [loc.city, loc.state_or_region, loc.country].filter(Boolean).join(", ") ||
    loc.original_location
  );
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
    if (locs.length === 1) return `Remote — ${formatSingleLocation(locs[0])}`;
    if (locs.length > 1) {
      return `Remote — ${formatSingleLocation(locs[0])} (+${locs.length - 1} more)`;
    }
    return "Remote — Location restrictions unknown";
  }

  const prefix =
    job.workplace_type === "hybrid"
      ? "Hybrid — "
      : job.workplace_type === "onsite"
        ? "Onsite — "
        : "";

  if (!locs.length) return "Location not specified";
  if (locs.length === 1) return `${prefix}${formatSingleLocation(locs[0])}`;
  if (locs.length === 2) {
    return `Multiple locations — ${formatSingleLocation(locs[0])} and ${formatSingleLocation(locs[1])}`;
  }
  return `Multiple locations — ${formatSingleLocation(locs[0])} (+${locs.length - 1} more)`;
}

export function formatJobCardLocation(
  locations: CustomerPublicJob["locations"],
): string {
  if (!locations.length) return "Location not specified";
  const label = formatSingleLocation(locations[0]);
  if (locations.length === 1) return label;
  return `${label} (+${locations.length - 1} more)`;
}

/** Card location: country names only, e.g. "United States" or "India +2". */
export function formatJobCardCountry(
  locations: CustomerPublicJob["locations"],
): string | null {
  const countries = [
    ...new Set(
      locations
        .map((loc) => (loc.country ?? "").trim())
        .filter((name) => name.length > 0),
    ),
  ];
  if (!countries.length) return null;
  return countries.length === 1
    ? countries[0]
    : `${countries[0]} +${countries.length - 1}`;
}

const SALARY_PERIOD_WORDS: Record<string, string> = {
  hourly: "per hour",
  daily: "per day",
  weekly: "per week",
  monthly: "per month",
  annual: "per year",
};

export function formatSalaryRange(
  salary: CustomerPublicJob["salary_ranges"][number],
  verbosePeriod = false,
): string | null {
  if (salary.min == null && salary.max == null) return null;
  const numFmt = new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 0,
  });
  const prefix = salary.currency ? `${salary.currency} ` : "";
  const minText = salary.min != null ? numFmt.format(salary.min) : null;
  const maxText = salary.max != null ? numFmt.format(salary.max) : null;
  const range =
    minText && maxText
      ? minText === maxText
        ? `${prefix}${minText}`
        : `${prefix}${minText}–${maxText}`
      : `${prefix}${minText ?? maxText}`;
  const period =
    salary.period && salary.period !== "unknown"
      ? verbosePeriod
        ? ` ${SALARY_PERIOD_WORDS[salary.period] ?? salary.period}`
        : ` / ${salary.period}`
      : "";
  const loc = salary.location ? ` (${salary.location})` : "";
  return `${range}${period}${loc}`;
}

export function formatRelativeTime(
  isoString: string | null | undefined,
): string {
  if (!isoString) return "";
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) return "";
  const diffHours = Math.max(0, Math.floor((Date.now() - ms) / 3_600_000));
  if (diffHours < 1) return "just now";
  if (diffHours < 24) {
    return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 30) {
    return `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;
  }
  return `on ${new Date(ms).toLocaleDateString()}`;
}

export function formatRoleMeta(
  categoryName: string,
  roleFamily: string,
): string {
  const cat = categoryName.trim();
  const fam = roleFamily.trim();
  if (!fam || cat.toLowerCase() === fam.toLowerCase()) return cat;
  if (!cat) return fam;
  return `${cat} · ${fam}`;
}

export function formatLastCheckedLabel(isoString: string): string {
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) return "";
  const diffHours = Math.max(0, Math.floor((Date.now() - ms) / 3_600_000));
  if (diffHours < 24) return "Last checked today";
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Last checked yesterday";
  if (diffDays <= 30) return `Last checked ${diffDays} days ago`;
  return `Last checked on ${new Date(ms).toLocaleDateString()}`;
}
