import type { Provider } from "./ats";

// How a scheduled run avoided re-extracting jobs it already holds.
export type IncrementalStats = {
  /** listing_index: a newest-first list checked against public.job_listings. */
  strategy: "greenhouse_light_list" | "listing_index";
  /** The run stopped paging at a page whose jobs were all known or stale. */
  early_stopped?: boolean;
  /** Pages not read because of the early stop (from the total, else the page cap). */
  pages_skipped?: number;
  indexed_no_role_skipped: number;
  tracked_unchanged_skipped: number;
  tracked_refreshed: number;
  new_in_window: number;
  outside_window: number;
  unknown_date: number;
  detail_requests: number;
};
export type ExtractionSummary = {
  incremental?: IncrementalStats;
  excluded_records?: number;
  eligible_records?: number;
  request_count?: number;
  response_bytes?: number;
  retrieval_ms?: number;
  validation_ms?: number;
  mapping_ms?: number;
  duplicate_source_records?: number;
  extraction_id: string;
  board_id: string;
  company_id: string;
  source_provider: Provider;
  started_at: string;
  completed_at: string;
  duration_ms: number;
  http_status: number | null;
  status: "success" | "partial" | "failed";
  snapshot_complete: boolean;
  received: number | null;
  extracted: number;
  skipped: number;
  warning_count: number;
  warnings: string[];
  error: {
    code: string;
    message: string;
    retry_after_ms: number | null;
  } | null;
};
export type PreviewJob = {
  locations?: string[];
  teams?: string[];
  workplace_type_raw?: string | null;
  employment_type_raw?: string | null;
  salary_raw?: string | null;
  external_job_id: string;
  extracted_at: string;
  title: string;
  location_raw: string | null;
  departments: string[];
  offices: string[];
  metadata: { name: string; value: string }[];
  description_text: string | null;
  source_job_url: string | null;
  apply_url: string | null;
  source_published_at: string | null;
  source_updated_at: string | null;
  extraction_warnings: string[];
  abbreviated: boolean;
};
export type ExtractionPreview = ExtractionSummary & {
  normalization_preview_id?: string;
  normalization_available?: number;
  normalization_expires_at?: string;
  company_name: string;
  board_name: string;
  expires_at: string;
  jobs: PreviewJob[];
};
