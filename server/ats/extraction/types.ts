import type { BoardConfig, Provider } from "../../../src/shared/ats.ts";
import type { ExtractionSummary } from "../../../src/shared/extraction.ts";

export type BoardSource = BoardConfig & { id: string; company_id: string };
export type SourceObject = Record<string, unknown>;
export type ExtractedJob = {
  locations_raw?: string[];
  structured_locations?: import("../../../src/shared/normalization.ts").NormalizationInput["structured_locations"];
  salary_ranges_raw?: import("../../../src/shared/normalization.ts").NormalizationInput["salary_ranges_raw"];
  source_field_presence?: import("../../../src/shared/normalization.ts").NormalizationInput["source_field_presence"];
  company_id: string;
  board_id: string;
  source_provider: Provider;
  external_job_id: string;
  requisition_id: string | null;
  title: string;
  location_raw: string | null;
  description_html: string | null;
  description_text: string | null;
  source_departments: SourceObject[] | null;
  source_offices: SourceObject[] | null;
  source_metadata: SourceObject[] | null;
  source_language: string | null;
  source_job_url: string | null;
  apply_url: string | null;
  employment_type_raw: string | null;
  workplace_type_raw: string | null;
  salary_raw: string | null;
  source_published_at: string | null;
  source_updated_at: string | null;
  extracted_at: string;
  raw_source_data: SourceObject;
  extraction_warnings: string[];
};
export type ExtractionResult = ExtractionSummary & {
  /** SAP Career Site: job pages read this run, stored so they aren't read again. */
  site?: {
    stats: import("../../../src/shared/career-site.ts").CareerSiteStats;
    checks: import("./successfactors-site.ts").SiteCheck[];
    listed_ids: string[];
  };
  jobs: ExtractedJob[];
  observed_ids: string[];
  /** The provider answered "304 Not Modified": the list is as we last read it. */
  unchanged?: boolean;
  /** A clean read of only the newest jobs (early stop or date filter): it
   * can't tell which jobs are gone. */
  newest_only?: boolean;
  /** ETag of a list read whole in one request. */
  list_etag?: string | null;
  /** Resumable listing: where the next run carries on (budget ran out). */
  cursor?: {
    next_offset: number;
    observed_ids: string[];
    warning_count: number;
  };
  /** Resumable listing: the offset this run started from. */
  resumed_from?: number;
  identity_complete: boolean;
};
export type DetailFetchResult =
  { ok: true; data: unknown } | { ok: false; code: string; limited?: boolean };
export type EnrichContext = {
  fetchDetail: (url: string) => Promise<DetailFetchResult>;
  remainingMs: () => number;
  warn: (message: string) => void;
  /** Scheduled runs: false for a job already stored or matching no role. */
  needsDetail?: (job: ExtractedJob) => Promise<boolean>;
  /** The run's extraction time, for mapping a record before its detail. */
  at?: string;
};
export interface ExtractionAdapter {
  identity(record: unknown, board: BoardSource): string | null;
  pagination?: {
    pageSize: number;
    offsetParam?: string;
    limitParam?: string;
  };
  // `board` is passed so per-board methods (JSON API) can read their settings.
  nextPage?: (
    value: unknown,
    currentUrl: URL,
    board: BoardSource,
  ) => string | null;
  exclude?: (value: unknown, board: BoardSource) => boolean;
  /** html: list pages are read as HTML from any public host (HTML page method). */
  format?: "json" | "html";
  /**
   * True when this board's list is newest first: a run may stop paging once a
   * whole page holds only known or stale jobs (early stop, incomplete snapshot).
   */
  newestFirst?: (board: BoardSource) => boolean;
  /** Total pages the list reports, to count the pages an early stop skipped. */
  totalPages?: (value: unknown, board: BoardSource) => number | null;
  /**
   * Job pages read after mapping, only for unseen, role-matching jobs inside
   * the staleness window (the same rule as Greenhouse details).
   */
  detail?: {
    url(job: ExtractedJob, board: BoardSource): string | null;
    apply(job: ExtractedJob, page: string, board: BoardSource): ExtractedJob;
  };
  /**
   * The job's own page on the board's host, read one at a time for a new job
   * that matches a role or a stored job missing its description (needsDetail).
   * SAP SuccessFactors: the search page has no description.
   */
  jobPage?: (job: ExtractedJob, page: string) => ExtractedJob;
  readEnvelope(
    value: unknown,
    http: number,
    board: BoardSource,
    pageUrl?: URL,
  ): { records: unknown[]; warnings: string[] };
  enrich?: (
    records: unknown[],
    board: BoardSource,
    context: EnrichContext,
  ) => Promise<void>;
  map(
    record: unknown,
    board: BoardSource,
    extractedAt: string,
  ): ExtractedJob | null;
}
