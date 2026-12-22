import type { BoardConfig, Provider } from "../../../src/shared/ats.ts";
import type { ExtractionSummary } from "../../../src/shared/extraction.ts";

export type BoardSource = BoardConfig & { id: string; company_id: string };
export type SourceObject = Record<string, unknown>;
export type ExtractedJob = {
  locations_raw?: string[];
  structured_locations?: import("../../../src/shared/normalization.ts").NormalizationInput["structured_locations"];
  teams_raw?: string[];
  salary_ranges_raw?: import("../../../src/shared/normalization.ts").NormalizationInput["salary_ranges_raw"];
  source_field_presence?: import("../../../src/shared/normalization.ts").NormalizationInput["source_field_presence"];
  company_id: string;
  board_id: string;
  source_provider: Provider;
  external_job_id: string;
  source_internal_job_id: string | null;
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
  jobs: ExtractedJob[];
  observed_ids: string[];
  identity_complete: boolean;
};
export type DetailFetchResult =
  { ok: true; data: unknown } | { ok: false; code: string; limited?: boolean };
export type EnrichContext = {
  fetchDetail: (url: string) => Promise<DetailFetchResult>;
  remainingMs: () => number;
  warn: (message: string) => void;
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
