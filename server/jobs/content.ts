import { createHash } from "node:crypto";
import { IngestionError } from "../../src/shared/jobs.ts";
import type {
  NormalizationInput,
  NormalizedJob,
} from "../../src/shared/normalization.ts";
import { validateTimestamp } from "../normalization/values.ts";
import { dedupeKey } from "./dedupe.ts";
const sourceFields = [
  "requisition_id",
  "title",
  "location_raw",
  "locations_raw",
  "structured_locations",
  "description_html",
  "description_text",
  "source_departments",
  "source_offices",
  "source_metadata",
  "employment_type_raw",
  "workplace_type_raw",
  "salary_raw",
  "salary_ranges_raw",
  "source_job_url",
  "apply_url",
  "source_published_at",
] as const;
export function canonical(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value))
    return "[" + value.map(canonical).sort().join(",") + "]";
  return (
    "{" +
    Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
      .join(",") +
    "}"
  );
}
export const digest = (value: unknown) =>
  createHash("sha256").update(canonical(value)).digest("hex");
export function mergeSource(
  previous: NormalizationInput | undefined,
  incoming: NormalizationInput,
): NormalizationInput {
  if (!previous) return incoming;
  const accepted = { ...incoming };
  for (const field of sourceFields) {
    const state = incoming.source_field_presence?.[field];
    const unavailable =
      state === "unavailable" ||
      state === "invalid" ||
      (state === undefined && incoming[field] == null);
    if (unavailable && previous[field] != null)
      Object.assign(accepted, { [field]: previous[field] });
  }
  // Provider content and text are one source-managed description, not independent removals.
  if (incoming.source_field_presence?.description_html === "removed")
    accepted.description_text = null;
  if (!incoming.source_published_at && previous.source_published_at)
    accepted.source_published_at = previous.source_published_at;
  if (!incoming.source_updated_at && previous.source_updated_at)
    accepted.source_updated_at = previous.source_updated_at;
  return accepted;
}
// Fields we stopped collecting (29 Dec 2026). They stay in the hashes as fixed
// empty values, so a job that never had them keeps its hash.
const removedSourceFields = { source_internal_job_id: null, teams_raw: null };
export function sourceHash(source: NormalizationInput) {
  return digest({
    ...removedSourceFields,
    ...Object.fromEntries(
      sourceFields.map((key) => [key, source[key] ?? null]),
    ),
  });
}
/**
 * A stored job whose hash still counts a removed field is not a changed job.
 * Compares what we kept of it with the new record, and keeps the stored hash
 * when they match, so removing a field never marks thousands of jobs updated.
 */
export function unchangedSourceHash(
  stored: { hash?: string | null; input?: NormalizationInput | null },
  current: string,
) {
  return stored.hash &&
    stored.hash !== current &&
    stored.input &&
    sourceHash(stored.input) === current
    ? stored.hash
    : current;
}
/**
 * The one part of a provider's own record that a page shows: the last day to
 * apply (server/customer/job-detail.ts). The rest is never stored.
 */
const deadlineFields: Record<string, string> = {
  greenhouse: "application_deadline",
  recruitee: "close_at",
};
export function storedSourceData(source: NormalizationInput) {
  const field = deadlineFields[source.source_provider ?? ""],
    value = field ? source.raw_source_data?.[field] : null;
  return typeof value === "string" && value ? { [field]: value } : null;
}
export function hashes(source: NormalizationInput, job: NormalizedJob) {
  const business = {
    title: job.title_normalized,
    role: job.normalized_role_id,
    category: job.job_category_id,
    role_family: job.role_family,
    seniority: job.seniority_level,
    description_html: job.description_html_sanitized,
    description_text: job.description_text,
    locations: job.locations,
    departments: job.departments_normalized,
    departments_original: job.departments_original,
    teams: [],
    teams_original: [],
    workplace: job.workplace_type,
    eligibility: job.remote_eligibility,
    countries: job.remote_eligible_countries,
    regions: job.remote_eligible_regions,
    employment: job.employment_type,
    contract: "unknown",
    hours: "unknown",
    salary: job.salary_ranges,
    apply_url: job.apply_url,
    source_job_url: job.source_job_url,
  };
  return {
    source_content_hash: sourceHash(source),
    normalized_content_hash: digest(business),
    locations_hash: digest(job.locations),
    // Same opening under another source id (see server/jobs/dedupe.ts).
    dedupe_key: dedupeKey(job),
    departments_hash: digest({
      departments_original: job.departments_original,
      departments_normalized: job.departments_normalized,
      teams_original: [],
      teams_normalized: [],
    }),
    salary_hash: digest([job.salary_original, job.salary_ranges]),
    payload_hash: digest([
      storedSourceData(source),
      source.source_metadata ?? null,
    ]),
  };
}
export function validateJobForStorage(
  job: NormalizedJob,
  source: NormalizationInput,
  company: string,
  board: string,
  provider: string,
) {
  if (
    job.validation_mode !== "production" ||
    job.normalization_status === "invalid" ||
    job.company_id !== company ||
    job.board_id !== board ||
    job.source_provider !== provider ||
    source.company_id !== company ||
    source.board_id !== board ||
    source.source_provider !== provider ||
    !job.external_job_id?.trim() ||
    job.external_job_id.length > 200 ||
    !job.title_normalized.trim() ||
    job.title_normalized.length > 2000 ||
    job.title_original.length > 2000 ||
    !validateTimestamp(source.extracted_at)
  )
    throw new IngestionError(
      400,
      "INVALID_JOB",
      "The record lacks valid source identity, title or observation time.",
    );
  const amounts = [
    job.salary_min,
    job.salary_max,
    ...job.salary_ranges.flatMap((r) => [r.min, r.max]),
  ];
  if (
    amounts.some(
      (value) =>
        value !== null &&
        (!Number.isFinite(value) ||
          value < 0 ||
          value > 1e12 ||
          !/^\d+(?:\.\d{1,4})?$/.test(String(value))),
    )
  )
    throw new IngestionError(
      400,
      "INVALID_SALARY",
      "Salary values exceed the supported precision or range.",
    );
  if (Buffer.byteLength(JSON.stringify(source)) > 1024 * 1024)
    throw new IngestionError(
      413,
      "PAYLOAD_LIMIT",
      "The source record exceeds the 1 MiB storage input limit.",
    );
}
export function acceptedInput(source: NormalizationInput) {
  const { raw_source_data, source_metadata, ...input } = source;
  void raw_source_data;
  // Records saved before 29 Dec 2026 can still carry the removed fields.
  const kept: Record<string, unknown> = { ...input };
  for (const field of Object.keys(removedSourceFields)) delete kept[field];
  return { ...kept, source_metadata: source_metadata ?? null };
}
