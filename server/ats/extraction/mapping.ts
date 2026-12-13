import { sanitizeDescription } from "../../normalization/description.ts";
import { validateUrl } from "../../normalization/values.ts";
import type {
  BoardSource,
  EnrichContext,
  ExtractedJob,
  SourceObject,
} from "./types.ts";
export const object = (v: unknown): v is SourceObject =>
  !!v && typeof v === "object" && !Array.isArray(v);
export const string = (v: unknown) => (typeof v === "string" ? v : null);
export function token(v: unknown) {
  return typeof v === "string" && /^[a-z0-9][a-z0-9_-]{0,199}$/i.test(v)
    ? v
    : null;
}
export const escape = (v: string) =>
  v.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
export function baseJob(
  board: BoardSource,
  id: string,
  title: string,
  at: string,
  raw: SourceObject,
): ExtractedJob {
  return {
    company_id: board.company_id,
    board_id: board.id,
    source_provider: board.provider,
    external_job_id: id,
    title,
    source_internal_job_id: null,
    requisition_id: null,
    location_raw: null,
    description_html: null,
    description_text: null,
    source_departments: null,
    source_offices: null,
    source_metadata: null,
    source_language: null,
    source_job_url: null,
    apply_url: null,
    employment_type_raw: null,
    workplace_type_raw: null,
    salary_raw: null,
    source_published_at: null,
    source_updated_at: null,
    extracted_at: at,
    raw_source_data: raw,
    extraction_warnings: [],
    source_field_presence: {
      source_published_at: "unavailable",
      source_updated_at: "unavailable",
    },
  };
}
export function field(
  job: ExtractedJob,
  target: keyof ExtractedJob,
  source: SourceObject,
  key: string,
  parse: (v: unknown) => unknown = string,
) {
  const presence = job.source_field_presence!;
  if (!Object.hasOwn(source, key)) {
    presence[target as keyof typeof presence] = "unavailable";
    return null;
  }
  if (source[key] === null) {
    presence[target as keyof typeof presence] = "removed";
    return null;
  }
  const parsed = parse(source[key]);
  presence[target as keyof typeof presence] =
    parsed === null ? "invalid" : "present";
  if (parsed === null) job.extraction_warnings.push("Invalid " + key + ".");
  return parsed;
}
export function link(
  job: ExtractedJob,
  target: "source_job_url" | "apply_url",
  source: SourceObject,
  key: string,
) {
  job[target] = field(job, target, source, key, validateUrl) as string | null;
}
export function description(job: ExtractedJob, html: string | null) {
  const clean = sanitizeDescription(html);
  job.description_html = clean.html;
  job.description_text = clean.text;
}
const intervals: Record<string, string> = {
  "per-year-salary": "annual",
  "per-hour-wage": "hourly",
  "per-month": "monthly",
  "per-day": "daily",
  "per-week": "weekly",
  "1 YEAR": "annual",
  "1 MONTH": "monthly",
  "1 WEEK": "weekly",
  "1 DAY": "daily",
  "1 HOUR": "hourly",
  year: "annual",
  annual: "annual",
  hour: "hourly",
  hourly: "hourly",
  month: "monthly",
  monthly: "monthly",
  week: "weekly",
  weekly: "weekly",
  day: "daily",
  daily: "daily",
};
export function salaryRange(
  job: ExtractedJob,
  value: SourceObject,
  keys: { min: string; max: string; currency: string; period: string },
  location: string | null = null,
) {
  const min = value[keys.min] ?? null,
    max = value[keys.max] ?? null,
    currency = string(value[keys.currency]),
    period = string(value[keys.period]);
  if (min === null && max === null) return null;
  const amount = (v: unknown) =>
    v === null ||
    (typeof v === "number" &&
      Number.isFinite(v) &&
      v >= 0 &&
      v <= 1e12 &&
      /^\d+(?:\.\d{1,4})?$/.test(String(v)));
  if (
    !amount(min) ||
    !amount(max) ||
    (min === null && max === null) ||
    (typeof min === "number" && typeof max === "number" && min > max) ||
    !currency ||
    !/^[A-Z]{3}$/.test(currency) ||
    !period ||
    !intervals[period]
  ) {
    job.extraction_warnings.push(
      "Unsupported or invalid base salary range; retained privately.",
    );
    return null;
  }
  return {
    min: min as number | null,
    max: max as number | null,
    currency,
    period: intervals[period],
    location,
  };
}
export function pushLocation(
  locations: string[],
  structured: NonNullable<ExtractedJob["structured_locations"]>,
  input: {
    original?: string | null;
    city?: string | null;
    region?: string | null;
    country?: string | null;
    countryCode?: string | null;
  },
) {
  const city = input.city?.trim() || null,
    region = input.region?.trim() || null,
    country = input.country?.trim() || null,
    countryCode = input.countryCode?.trim()?.toUpperCase() || null,
    original =
      input.original?.trim() ||
      [city, region, country ?? countryCode].filter(Boolean).join(", ");
  if (!original) return;
  locations.push(original);
  structured.push({
    original_location: original,
    city,
    state_or_region: region,
    country: country ?? countryCode,
    ...(countryCode && /^[A-Z]{2}$/.test(countryCode)
      ? { country_code: countryCode }
      : {}),
  });
}
export async function enrichConcurrently<T>(
  items: T[],
  concurrency: number,
  context: EnrichContext,
  worker: (item: T) => Promise<void>,
) {
  let index = 0;
  async function run() {
    while (index < items.length && context.remainingMs() > 0) {
      const current = items[index++];
      await worker(current);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => run()),
  );
}
