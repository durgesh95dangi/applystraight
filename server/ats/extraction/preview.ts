import type {
  ExtractionPreview,
  PreviewJob,
} from "../../../src/shared/extraction.ts";
import type { ExtractedJob, ExtractionResult } from "./types.ts";

function project(job: ExtractedJob): PreviewJob {
  let abbreviated = false;
  function clip(text: string, max: number) {
    if (text.length <= max) return text;
    abbreviated = true;
    return text.slice(0, max) + "…";
  }
  function first<T>(rows: T[] | null) {
    if (rows && rows.length > 20) abbreviated = true;
    return rows?.slice(0, 20) ?? [];
  }
  const names = (rows: ExtractedJob["source_offices"]) =>
    first(rows).map((row) => clip(String(row.name), 200));
  const metadata = first(job.source_metadata).map((row) => {
    const values = Array.isArray(row.value) ? first(row.value) : [row.value];
    const text = values
      .map((v) =>
        v === null
          ? "—"
          : typeof v === "string"
            ? clip(v, 300)
            : typeof v === "number" || typeof v === "boolean"
              ? String(v)
              : "Structured value",
      )
      .join(", ");
    return { name: clip(String(row.name), 160), value: clip(text, 500) };
  });
  return {
    external_job_id: job.external_job_id,
    extracted_at: job.extracted_at,
    title: clip(job.title, 400),
    locations: (job.locations_raw ?? [])
      .slice(0, 30)
      .map((value) => clip(value, 400)),
    teams: (job.teams_raw ?? []).slice(0, 30).map((value) => clip(value, 200)),
    workplace_type_raw: job.workplace_type_raw
      ? clip(job.workplace_type_raw, 200)
      : null,
    employment_type_raw: job.employment_type_raw
      ? clip(job.employment_type_raw, 200)
      : null,
    salary_raw: job.salary_raw ? clip(job.salary_raw, 1000) : null,
    location_raw:
      job.location_raw === null ? null : clip(job.location_raw, 400),
    description_text:
      job.description_text === null ? null : clip(job.description_text, 8000),
    departments: names(job.source_departments),
    offices: names(job.source_offices),
    metadata,
    source_job_url: job.source_job_url,
    apply_url: job.apply_url,
    source_published_at: job.source_published_at,
    source_updated_at: job.source_updated_at,
    extraction_warnings: job.extraction_warnings,
    abbreviated,
  };
}
export function extractionPreview(
  result: ExtractionResult,
  company: string,
  board: string,
): ExtractionPreview {
  const {
    jobs,
    observed_ids: _observed,
    identity_complete: _identity,
    ...summary
  } = result;
  const preview: PreviewJob[] = [],
    encoder = new TextEncoder();
  let size = 0;
  for (const job of jobs.slice(0, 100)) {
    const row = project(job);
    size += encoder.encode(JSON.stringify(row)).byteLength + 1;
    if (size > 512 * 1024) break;
    preview.push(row);
  }
  return {
    ...summary,
    company_name: company,
    board_name: board,
    jobs: preview,
    expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
  };
}
