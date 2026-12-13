export const ruleCategories = [
  "title_alias",
  "role",
  "seniority",
  "department_alias",
  "team_alias",
  "city_alias",
  "country_alias",
  "region_alias",
  "employment",
  "contract",
  "workplace",
  "remote_eligibility",
] as const;
export type RuleCategory = (typeof ruleCategories)[number];
export type MatchType = "exact" | "phrase" | "word" | "regex";
export const seniorities = [
  "internship",
  "entry",
  "junior",
  "mid",
  "senior",
  "lead",
  "staff",
  "principal",
  "manager",
  "director",
  "executive",
  "unknown",
] as const;
export const employmentTypes = [
  "full_time",
  "part_time",
  "contract",
  "temporary",
  "internship",
  "apprenticeship",
  "freelance",
  "volunteer",
  "unknown",
] as const;
export type Workplace = "remote" | "hybrid" | "onsite" | "unknown";
export type Eligibility =
  | "worldwide"
  | "country_restricted"
  | "region_restricted"
  | "location_restricted"
  | "unknown";
export type TaxonomyCategory = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  is_enabled: boolean;
};
export type TaxonomyRole = TaxonomyCategory & {
  category_id: string;
  role_family: string;
};
export type NormalizationRule = {
  id: string;
  category: RuleCategory;
  name: string;
  match_type: MatchType;
  input_pattern: string;
  normalized_output: Record<string, unknown>;
  priority: number;
  is_enabled: boolean;
  description: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type RuleSnapshot = {
  version: number;
  engine_version: string;
  categories: TaxonomyCategory[];
  roles: TaxonomyRole[];
  rules: NormalizationRule[];
};
export type NormalizationInput = {
  source_field_presence?: Partial<
    Record<
      keyof NormalizationInput,
      "present" | "removed" | "unavailable" | "invalid"
    >
  >;
  company_id?: string | null;
  board_id?: string | null;
  source_provider?: string | null;
  external_job_id?: string | null;
  source_internal_job_id?: string | null;
  requisition_id?: string | null;
  title: string;
  location_raw?: string | null;
  locations_raw?: string[];
  structured_locations?: {
    original_location: string;
    city: string | null;
    state_or_region: string | null;
    country: string | null;
  }[];
  teams_raw?: string[];
  source_departments?: Record<string, unknown>[] | null;
  source_offices?: Record<string, unknown>[] | null;
  source_metadata?: Record<string, unknown>[] | null;
  description_html?: string | null;
  description_text?: string | null;
  employment_type_raw?: string | null;
  workplace_type_raw?: string | null;
  salary_raw?: string | null;
  salary_ranges_raw?: {
    min: number | null;
    max: number | null;
    currency: string;
    period: string;
    location?: string | null;
  }[];
  source_job_url?: string | null;
  apply_url?: string | null;
  source_published_at?: string | null;
  source_updated_at?: string | null;
  extracted_at?: string | null;
  raw_source_data?: Record<string, unknown> | null;
  extraction_warnings?: string[];
};
export type NormalizedLocation = {
  original_location: string;
  city: string | null;
  state_or_region: string | null;
  country: string | null;
  country_code: string | null;
  location_type: "city" | "country" | "region" | "remote" | "unknown";
  normalization_status: "normalized" | "needs_review";
};
export type SalaryRange = {
  min: number | null;
  max: number | null;
  currency: string | null;
  period: "hourly" | "daily" | "weekly" | "monthly" | "annual" | "unknown";
  location: string | null;
};
export type Provenance = {
  source: string;
  evidence: string | null;
  rule_ids: string[];
};
export type NormalizedJob = {
  company_id: string | null;
  board_id: string | null;
  source_provider: string | null;
  external_job_id: string | null;
  source_internal_job_id: string | null;
  requisition_id: string | null;
  title_original: string;
  title_normalized: string;
  normalized_role: string | null;
  normalized_role_id: string | null;
  role_family: string | null;
  job_category: string;
  job_category_id: string;
  seniority_level: (typeof seniorities)[number];
  departments_original: string[];
  departments_normalized: string[];
  teams_original: string[];
  teams_normalized: string[];
  location_raw: string | null;
  locations: NormalizedLocation[];
  workplace_type: Workplace;
  remote_eligibility: Eligibility;
  remote_eligible_countries: string[];
  remote_eligible_regions: string[];
  employment_type_original: string | null;
  employment_type: (typeof employmentTypes)[number];
  contract_type: "permanent" | "fixed_term" | "independent" | "unknown";
  working_hours_type: "full_time" | "part_time" | "unknown";
  description_html_sanitized: string | null;
  description_text: string | null;
  salary_original: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_period: SalaryRange["period"];
  salary_ranges: SalaryRange[];
  source_job_url: string | null;
  apply_url: string | null;
  source_published_at: string | null;
  source_updated_at: string | null;
  extracted_at: string | null;
  normalized_at: string;
  normalization_version: string;
  normalization_status: "normalized" | "needs_review" | "invalid";
  normalization_warnings: string[];
  matched_rule_ids: string[];
  field_provenance: Record<string, Provenance>;
  missing_fields: string[];
  invalid_fields: string[];
  data_quality_score: number;
  quality_checks: Record<string, number>;
  validation_mode: "production" | "playground";
  raw_source_data: Record<string, unknown> | null;
  source_metadata: Record<string, unknown>[] | null;
};
export type NormalizedPreviewJob = Omit<
  NormalizedJob,
  "raw_source_data" | "source_metadata"
> & { preview_abbreviated?: boolean };
export type NormalizationBatch = {
  version: string;
  duration_ms: number;
  count: number;
  normalized: number;
  needs_review: number;
  invalid: number;
  jobs: NormalizedPreviewJob[];
  expires_at?: string;
  extraction_status?: string;
  snapshot_complete?: boolean;
  source_extracted?: number;
  preview_count?: number;
};
export type NormalizationConfiguration = {
  snapshot: RuleSnapshot;
  versions: { version: number; created_at: string }[];
  statistics: {
    total_rules: number;
    active_rules: number;
    disabled_rules: number;
    categories: number;
    roles: number;
    location_aliases: number;
  };
};
export class NormalizationError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
