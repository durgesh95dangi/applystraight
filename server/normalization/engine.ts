import {
  NormalizationError,
  type NormalizationInput,
  type NormalizedJob,
  type RuleSnapshot,
  type NormalizationBatch,
  type Provenance,
} from "../../src/shared/normalization.ts";
import { RuleEngine } from "./rules.ts";
import {
  normalizeTitle,
  classifyRole,
  classifySeniority,
  normalizeDepartment,
} from "./classification.ts";
import { normalizeLocations } from "./locations.ts";
import {
  normalizeWorkplaceType,
  normalizeRemoteEligibility,
  normalizeEmploymentType,
} from "./employment.ts";
import { sanitizeDescription } from "./description.ts";
import {
  normalizeSalary,
  publicationTimestamp,
  validateTimestamp,
  validateUrl,
} from "./values.ts";
import { validateNormalizedJob } from "./quality.ts";
import { ENGINE_VERSION } from "./seeds.ts";
export class Normalizer {
  readonly rules: RuleEngine;
  readonly version: string;
  readonly snapshot: RuleSnapshot;
  constructor(snapshot: RuleSnapshot) {
    if (snapshot.engine_version !== ENGINE_VERSION)
      throw new NormalizationError(
        409,
        "ENGINE_VERSION",
        "This historical configuration requires a different normalization engine version.",
      );
    this.snapshot = structuredClone(snapshot);
    this.rules = new RuleEngine(this.snapshot);
    this.version = ENGINE_VERSION + ":" + snapshot.version;
  }
  normalizeJob(
    input: NormalizationInput,
    options: { mode?: "production" | "playground"; now?: string } = {},
  ): NormalizedJob {
    const started = options.now
        ? validateTimestamp(options.now)
        : new Date().toISOString(),
      rules = this.rules;
    if (!started)
      throw new NormalizationError(
        400,
        "INVALID_CLOCK",
        "Normalization time must be a valid UTC timestamp.",
      );
    const originalDepartments = (input.source_departments ?? [])
      .map((row) => (typeof row.name === "string" ? row.name : ""))
      .filter(Boolean);
    const metadata = (name: RegExp) =>
      (input.source_metadata ?? [])
        .filter((row) => typeof row.name === "string" && name.test(row.name))
        .flatMap((row) =>
          typeof row.value === "string"
            ? [row.value]
            : Array.isArray(row.value)
              ? row.value.filter(
                  (value): value is string => typeof value === "string",
                )
              : [],
        );
    const employmentRaw =
      input.employment_type_raw ??
      metadata(/^(employment type|employment_type)$/i)[0] ??
      null;
    const teamOriginal = input.teams_raw ?? metadata(/^(team|teams)$/i);
    const salaryRaw =
      input.salary_raw ?? metadata(/^(base salary|salary)$/i)[0] ?? null;
    const departments = normalizeDepartment(originalDepartments, rules);
    const title = normalizeTitle(input.title, rules),
      classification = classifyRole(
        title.title,
        [...originalDepartments, ...departments.values],
        rules,
      );
    let seniority = classifySeniority(title.title, rules),
      seniorityEvidence = title.title,
      senioritySource = "title";
    if (!seniority.rule && !seniority.conflict) {
      seniorityEvidence = metadata(
        /^(seniority|seniority level|job level)$/i,
      ).join(" ");
      senioritySource = "job-specific metadata";
      seniority = classifySeniority(seniorityEvidence, rules);
    }
    const teams = normalizeDepartment(teamOriginal, rules, true);
    const originalLocations = [
      ...(input.structured_locations ?? []).map((row) => row.original_location),
      ...(input.locations_raw ?? []),
      ...(input.location_raw ? [input.location_raw] : []),
      ...(input.source_offices ?? [])
        .map((office) =>
          typeof office.location === "string" ? office.location : "",
        )
        .filter(Boolean),
    ];
    const geo = normalizeLocations(
        originalLocations,
        rules,
        input.structured_locations,
      ),
      description = sanitizeDescription(
        input.description_html,
        input.description_text,
      );
    const workplace = normalizeWorkplaceType(
        input,
        description.text ?? "",
        rules,
      ),
      eligibility = normalizeRemoteEligibility(
        input,
        workplace.value,
        geo.locations,
        rules,
      );
    const employment = normalizeEmploymentType(employmentRaw, rules),
      salary = normalizeSalary({ ...input, salary_raw: salaryRaw });
    const warnings = [
      ...(input.extraction_warnings ?? []),
      ...geo.warnings,
      ...salary.warnings,
    ];
    if (!classification.role)
      warnings.push(
        classification.conflict
          ? "Conflicting role rules; classification left unclassified."
          : "No reliable role rule matched; review the original title.",
      );
    if (seniority.conflict)
      warnings.push(
        "Conflicting seniority evidence; seniority remains unknown.",
      );
    if (workplace.conflict)
      warnings.push(
        "Conflicting or negative workplace evidence; workplace remains unknown.",
      );
    if (workplace.value === "remote" && eligibility.value === "unknown")
      warnings.push(
        "Remote geographic eligibility is unknown; do not assume worldwide availability.",
      );
    if (employment.conflict)
      warnings.push(
        "Conflicting employment or contract evidence; unresolved fields remain unknown.",
      );
    if (options.mode === "playground")
      warnings.push(
        "Playground sample only: source identity is not certified for storage or publication.",
      );
    const invalid: string[] = [],
      dates: Record<string, string | null> = {};
    for (const field of [
      "source_published_at",
      "source_updated_at",
      "extracted_at",
    ] as const) {
      dates[field] =
        field === "source_published_at"
          ? publicationTimestamp(input[field])
          : validateTimestamp(input[field]);
      if (input[field] && !dates[field]) {
        invalid.push(field);
        warnings.push(
          "Invalid " + field + "; preserved in private original source only.",
        );
      }
    }
    const source = validateUrl(input.source_job_url),
      apply = validateUrl(input.apply_url);
    if (input.source_job_url && !source) invalid.push("source_job_url");
    if (!apply)
      warnings.push(
        "A valid application destination is required before future publication.",
      );
    if (input.apply_url && !apply) invalid.push("apply_url");
    const provenance: Record<string, Provenance> = {};
    const record = (
      field: string,
      source: string,
      evidence: string | null,
      ids: string[] = [],
    ) => {
      provenance[field] = {
        source,
        evidence: evidence?.slice(0, 300) ?? null,
        rule_ids: ids,
      };
    };
    record("title_normalized", "title", input.title, title.ids);
    record("normalized_role", "title", title.title, classification.ids);
    record(
      "job_category",
      "role taxonomy",
      classification.role?.id ?? null,
      classification.ids,
    );
    record(
      "role_family",
      "role taxonomy",
      classification.role?.id ?? null,
      classification.ids,
    );
    record(
      "seniority_level",
      senioritySource,
      seniorityEvidence,
      seniority.rule ? [seniority.rule.id] : [],
    );
    record(
      "locations",
      "job-specific location and office fields",
      input.location_raw ?? null,
      geo.ids,
    );
    record(
      "workplace_type",
      workplace.source,
      workplace.evidence,
      workplace.ids,
    );
    record(
      "remote_eligibility",
      "explicit remote geography",
      eligibility.evidence,
      eligibility.ids,
    );
    record(
      "employment_type",
      input.employment_type_raw
        ? "employment_type_raw"
        : "job-specific metadata",
      employmentRaw,
      employment.ids,
    );
    record(
      "contract_type",
      "explicit employment evidence",
      employmentRaw,
      employment.ids,
    );
    record(
      "working_hours_type",
      "explicit employment evidence",
      employmentRaw,
      employment.ids,
    );
    record(
      "departments_normalized",
      "source_departments",
      originalDepartments.join("; "),
      departments.ids,
    );
    record(
      "teams_normalized",
      "job-specific team fields",
      teamOriginal.join("; "),
      teams.ids,
    );
    record(
      "description_html_sanitized",
      "description_html or description_text",
      "Explicit HTML tag, attribute and URL-scheme allowlist",
    );
    record(
      "description_text",
      "sanitized description",
      "Paragraph-preserving plain text",
    );
    record(
      "salary_ranges",
      "explicit compensation fields or job-specific metadata",
      salaryRaw,
    );
    for (const field of [
      "source_job_url",
      "apply_url",
      "source_published_at",
      "source_updated_at",
      "extracted_at",
    ] as const)
      record(field, "source field", input[field] ?? null);
    record("normalized_at", "normalization clock", started);
    const job: NormalizedJob = {
      company_id: input.company_id ?? null,
      board_id: input.board_id ?? null,
      source_provider: input.source_provider ?? null,
      external_job_id: input.external_job_id ?? null,
      source_internal_job_id: input.source_internal_job_id ?? null,
      requisition_id: input.requisition_id ?? null,
      title_original: input.title,
      title_normalized: title.title,
      normalized_role: classification.role?.name ?? null,
      normalized_role_id: classification.role?.id ?? null,
      role_family: classification.role?.role_family ?? null,
      job_category: classification.category?.name ?? "Unclassified",
      job_category_id: classification.category?.id ?? "unclassified",
      seniority_level: (seniority.rule?.normalized_output.value ??
        "unknown") as NormalizedJob["seniority_level"],
      departments_original: originalDepartments,
      departments_normalized: departments.values,
      teams_original: teamOriginal,
      teams_normalized: teams.values,
      location_raw: input.location_raw ?? null,
      locations: geo.locations,
      workplace_type: workplace.value,
      remote_eligibility: eligibility.value,
      remote_eligible_countries: eligibility.countries,
      remote_eligible_regions: eligibility.regions,
      employment_type_original: employmentRaw,
      employment_type: employment.employment_type,
      contract_type: employment.contract_type,
      working_hours_type: employment.working_hours_type,
      description_html_sanitized: description.html,
      description_text: description.text,
      salary_original: salaryRaw,
      salary_min: salary.min,
      salary_max: salary.max,
      salary_currency: salary.currency,
      salary_period: salary.period,
      salary_ranges: salary.ranges,
      source_job_url: source,
      apply_url: apply,
      source_published_at: dates.source_published_at,
      source_updated_at: dates.source_updated_at,
      extracted_at: dates.extracted_at,
      normalized_at: started,
      normalization_version: this.version,
      normalization_status: "needs_review",
      normalization_warnings: warnings.slice(0, 50),
      matched_rule_ids: [
        ...new Set(Object.values(provenance).flatMap((p) => p.rule_ids)),
      ],
      field_provenance: provenance,
      missing_fields: [],
      invalid_fields: invalid,
      data_quality_score: 0,
      quality_checks: {},
      validation_mode: options.mode ?? "production",
      raw_source_data: input.raw_source_data ?? null,
      source_metadata: input.source_metadata ?? null,
    };
    return Object.assign(job, validateNormalizedJob(job));
  }
  normalizeJobs(
    inputs: NormalizationInput[],
    options: {
      mode?: "production" | "playground";
      now?: string;
      maxJobs?: number;
    } = {},
  ) {
    const limit = Math.min(options.maxJobs ?? 10000, 10000);
    if (inputs.length > limit)
      throw new NormalizationError(
        413,
        "BATCH_LIMIT",
        "The batch exceeds the configured " + limit + "-job limit.",
      );
    const start = performance.now(),
      now = options.now ?? new Date().toISOString();
    const jobs = inputs.map((input) =>
      this.normalizeJob(input, { ...options, now }),
    );
    return {
      jobs,
      version: this.version,
      duration_ms: performance.now() - start,
      count: jobs.length,
      normalized: jobs.filter((j) => j.normalization_status === "normalized")
        .length,
      needs_review: jobs.filter(
        (j) => j.normalization_status === "needs_review",
      ).length,
      invalid: jobs.filter((j) => j.normalization_status === "invalid").length,
    };
  }
}
export function publicBatch(
  result: ReturnType<Normalizer["normalizeJobs"]>,
): NormalizationBatch {
  const jobs: NormalizationBatch["jobs"] = [];
  let bytes = 0;
  for (const job of result.jobs.slice(0, 100)) {
    const { raw_source_data, source_metadata, ...publicJob } = job;
    void raw_source_data;
    void source_metadata;
    let abbreviated = false;
    const clip = (value: string | null, max: number) => {
      if (value && value.length > max) {
        abbreviated = true;
        return value.slice(0, max) + "…";
      }
      return value;
    };
    publicJob.title_original = clip(publicJob.title_original, 400)!;
    publicJob.title_normalized = clip(publicJob.title_normalized, 400)!;
    publicJob.description_text = clip(publicJob.description_text, 8000);
    const html = clip(publicJob.description_html_sanitized, 12000);
    publicJob.description_html_sanitized =
      abbreviated && html ? sanitizeDescription(html).html : html;
    const row = { ...publicJob, preview_abbreviated: abbreviated };
    const size = new TextEncoder().encode(JSON.stringify(row)).byteLength;
    if (bytes + size > 768 * 1024) break;
    bytes += size;
    jobs.push(row);
  }
  return { ...result, jobs };
}
