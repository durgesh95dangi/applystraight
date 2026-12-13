export type IngestionStatus =
  "pending" | "running" | "completed" | "partial" | "failed";
export const importDecisions = {
  admit: "New job matches an enabled role",
  existing: "Existing job checked for updates",
  review: "Ambiguous role or review required",
  roleMismatch: "No enabled role match",
  unknownDate: "Missing or invalid posting time (admitted since 11 Dec 2026)",
  outsideWindow: "Posted too long ago (stale listing)",
} as const;
export type ImportDecision = keyof typeof importDecisions;
export type ImportForecast = {
  enabledRoles: number;
  complete: boolean;
  counts: Record<ImportDecision, number>;
  examples: Partial<Record<ImportDecision, string[]>>;
};
export type IngestionRun = {
  id: string;
  company_id: string | null;
  board_id: string | null;
  source_provider: string | null;
  triggered_by: string | null;
  triggered_by_name?: string;
  company_name?: string;
  board_name?: string;
  trigger_type: "manual" | "scheduled" | "manual_sync";
  status: IngestionStatus;
  started_at: string;
  completed_at: string | null;
  duration_ms: number | null;
  source_records_received: number | null;
  role_review_exclusions?: number;
  excluded_records?: number;
  eligible_records?: number | null;
  extracted_records: number;
  normalized_records: number;
  new_jobs: number;
  updated_jobs: number;
  normalization_only_updates: number;
  unchanged_jobs: number;
  skipped_jobs: number;
  failed_jobs: number;
  duplicate_source_records: number;
  potential_duplicate_candidates: number;
  normalization_version: string | null;
  snapshot_complete: boolean;
  error_code: string | null;
  error_message: string | null;
  warnings: string[];
};
export type StoredJob = {
  id: string;
  company_id: string;
  company_name: string;
  board_id: string | null;
  board_name: string | null;
  source_provider: string;
  external_job_id: string | null;
  title_original: string;
  title_normalized: string;
  normalized_role_id: string | null;
  normalized_role: string | null;
  job_category_id: string;
  role_family: string | null;
  seniority_level: string;
  workplace_type: string;
  employment_type: string;
  source_status: "active" | "closed" | "unknown";
  visibility_status: "draft" | "published" | "hidden";
  first_seen_at: string;
  last_seen_at: string;
  source_updated_at: string | null;
  source_published_at: string | null;
  locations: {
    city: string | null;
    country: string | null;
    original_location: string;
  }[];
};
export type StoredJobsList = {
  items: StoredJob[];
  total: number;
  page: number;
  pages: number;
  page_size: number;
  summary: { total: number; active: number; draft: number };
  last_ingestion: IngestionRun | null;
};
export type JobStatistics = {
  total: number;
  active: number;
  draft: number;
  discovered_today: number;
  discovered_24h: number;
  today_timezone: string;
  recent_ingestions: IngestionRun[];
};
export class IngestionError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
