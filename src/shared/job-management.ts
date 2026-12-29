import type {
  NormalizedJob,
  NormalizedLocation,
  SalaryRange,
  NormalizationInput,
} from "./normalization";
import type {
  IngestionRun,
  StoredJob,
  StoredJobsList,
  JobStatistics,
} from "./jobs";
export const overrideFields = [
  "title_normalized",
  "normalized_role_id",
  "job_category_id",
  "seniority_level",
  "departments_normalized",
  "locations",
  "workplace_type",
  "remote_eligibility",
  "remote_eligible_countries",
  "remote_eligible_regions",
  "employment_type",
  "salary_ranges",
  "description_html_sanitized",
  "apply_url",
] as const;
export type OverrideField = (typeof overrideFields)[number];
export type EffectiveData = Pick<
  NormalizedJob,
  | "title_normalized"
  | "normalized_role_id"
  | "job_category_id"
  | "role_family"
  | "seniority_level"
  | "departments_normalized"
  | "locations"
  | "workplace_type"
  | "remote_eligibility"
  | "remote_eligible_countries"
  | "remote_eligible_regions"
  | "employment_type"
  | "salary_ranges"
  | "description_html_sanitized"
  | "description_text"
  | "apply_url"
  | "source_job_url"
> & { normalized_role: string | null; job_category: string | null };
export type JobOverride = {
  id: string;
  job_id: string;
  field_name: OverrideField;
  override_value: unknown;
  source_value_at_creation: unknown;
  reason: string;
  is_active: boolean;
  needs_review: boolean;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  removed_at: string | null;
};
export type ReviewIssue = {
  id: string;
  job_id: string;
  issue_key: string;
  severity: "blocking" | "warning";
  message: string;
  status: "open" | "resolved" | "dismissed";
  reason: string | null;
  created_at: string;
  updated_at: string;
};
export type JobActivity = {
  id: string;
  job_id: string;
  actor_id: string | null;
  actor_name: string;
  actor_type: string;
  action: string;
  changed_fields: string[];
  previous_values: Record<string, unknown>;
  new_values: Record<string, unknown>;
  reason: string | null;
  created_at: string;
};
export type ManagedJob = StoredJob & {
  normalization_version: string;
  version: number;
  company_logo_url: string | null;
  company_status: string;
  job_category: string | null;
  data_quality_score: number;
  normalization_status: string;
  needs_review: boolean;
  has_overrides: boolean;
  override_conflicts: number;
  duplicate_suppressed: boolean;
  canonical_job_id: string | null;
  is_customer_eligible: boolean;
  admin_blocked: boolean;
  publication_errors: string[];
  review_issues?: Pick<
    ReviewIssue,
    "issue_key" | "severity" | "message" | "status"
  >[];
  requisition_id: string | null;
};
export type JobDetail = {
  job: ManagedJob & {
    internal_notes: string;
    manual_source_reference: string | null;
    last_admin_modified_at: string | null;
    closed_at: string | null;
    published_at: string | null;
    hidden_at: string | null;
    source_content_hash: string;
    normalized_content_hash: string;
    normalization_version: string;
    normalization_warnings: string[];
    field_provenance: Record<string, unknown>;
    matched_rule_ids: string[];
    missing_fields: string[];
    invalid_fields: string[];
  };
  source: EffectiveData;
  effective: EffectiveData;
  overrides: JobOverride[];
  issues: ReviewIssue[];
  activity: JobActivity[];
  activity_total: number;
  last_ingestion: IngestionRun | null;
  manual_input: NormalizationInput | null;
  original: Record<string, unknown>;
};
export type JobCounts = JobStatistics & {
  published: number;
  hidden: number;
  closed: number;
  needs_review: number;
  potential_duplicates: number;
  manual: number;
  customer_eligible: number;
  recently_published: { id: string; title: string; published_at: string }[];
  recent_activity: JobActivity[];
  /** The period the counts cover (src/shared/period.ts); all time by default. */
  period?: {
    key: import("./period").Period;
    basis: "found" | "posted";
    start: string | null;
    /** Posted basis: jobs found in the period that have no posted date (left out). */
    missing_posted_date: number;
  };
};
export type ManagedJobsList = Omit<StoredJobsList, "items" | "summary"> & {
  items: ManagedJob[];
  summary: JobCounts;
};
export type ManualJobInput = {
  company_id: string;
  input: NormalizationInput;
  selections: Partial<Record<OverrideField, unknown>>;
  internal_notes?: string;
  manual_source_reference?: string | null;
  source_status?: "active" | "closed" | "unknown";
  visibility_status?: "draft" | "published" | "hidden";
  duplicate_reason?: string;
  expected_version?: number;
};
export type DuplicateCandidate = {
  id: string;
  job_id: string;
  candidate_job_id: string;
  company_id: string;
  company_name: string;
  job_title: string;
  candidate_title: string;
  source_provider: string;
  candidate_provider: string;
  match_score: number;
  matched_signals: string[];
  review_status: "pending" | "confirmed" | "dismissed";
  detected_at: string;
  version: number;
  canonical_job_id: string | null;
};
export type BulkResult = {
  requested: number;
  succeeded: number;
  failed: number;
  results: { id: string; success: boolean; error?: string; code?: string }[];
};
export type { NormalizedLocation, SalaryRange };
