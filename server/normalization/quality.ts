import type { NormalizedJob } from "../../src/shared/normalization.ts";
export function validateNormalizedJob(job: NormalizedJob) {
  const identity =
    job.source_provider === "manual"
      ? !!job.company_id && !job.board_id && !job.external_job_id
      : [
          job.company_id,
          job.board_id,
          job.source_provider,
          job.external_job_id,
        ].every((value) => typeof value === "string" && !!value.trim());
  const usableTitle = /[\p{L}\p{N}]/u.test(job.title_normalized);
  const checks = {
    source_identity: identity ? 20 : 0,
    title: usableTitle ? 15 : 0,
    application_url: job.apply_url ? 15 : 0,
    description: job.description_text ? 10 : 0,
    location: job.locations.some((l) => l.normalization_status === "normalized")
      ? 10
      : 0,
    role: job.normalized_role_id ? 10 : 0,
    employment: job.employment_type !== "unknown" ? 5 : 0,
    workplace: job.workplace_type !== "unknown" ? 5 : 0,
    source_timestamps:
      (job.source_published_at ? 5 : 0) + (job.source_updated_at ? 5 : 0),
  };
  const invalid = [...job.invalid_fields];
  if (!identity && job.validation_mode === "production")
    invalid.push("source_identity");
  if (!usableTitle) invalid.push("title");
  const missing = Object.entries(checks)
    .filter(([, score]) => score === 0)
    .map(([field]) => field);
  const status: NormalizedJob["normalization_status"] =
    invalid.includes("source_identity") || invalid.includes("title")
      ? "invalid"
      : !job.apply_url ||
          !job.normalized_role_id ||
          job.normalization_warnings.length > 0 ||
          job.validation_mode === "playground"
        ? "needs_review"
        : "normalized";
  return {
    quality_checks: checks,
    data_quality_score: Object.values(checks).reduce((sum, n) => sum + n, 0),
    missing_fields: missing,
    invalid_fields: [...new Set(invalid)],
    normalization_status: status,
  };
}
