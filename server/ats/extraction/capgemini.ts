import type { ExtractionAdapter } from "./types.ts";
import { baseJob, description, link, object, string } from "./mapping.ts";
import { ProviderError } from "../http.ts";

const pageSize = 100;

export const capgemini: ExtractionAdapter = {
  identity: (record) =>
    object(record) && typeof record.id === "string" ? record.id : null,
  nextPage(value, current) {
    if (!object(value) || !Array.isArray(value.data)) return null;
    const total = typeof value.count === "number" ? value.count : value.total;
    if (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0)
      return null;
    const page = Number(current.searchParams.get("page") ?? 1);
    const size = Number(current.searchParams.get("size") ?? pageSize);
    if (!Number.isSafeInteger(page) || !Number.isSafeInteger(size) || size < 1)
      return null;
    if (page * size >= total || value.data.length < size) return null;
    const next = new URL(current);
    next.searchParams.set("page", String(page + 1));
    return next.href;
  },
  readEnvelope(value, http) {
    if (
      !object(value) ||
      !Array.isArray(value.data) ||
      typeof value.count !== "number" ||
      !Number.isSafeInteger(value.count) ||
      value.count < 0 ||
      value.data.length > pageSize ||
      (value.data.length > 0 && value.count === 0)
    )
      throw new ProviderError("INVALID_RESPONSE", http);
    return { records: value.data, warnings: [] };
  },
  exclude(record) {
    return (
      object(record) &&
      (Boolean(string(record.deleted_at)) ||
        Boolean(string(record.wp_deleted_at)) ||
        (record.status !== undefined &&
          record.status !== "1" &&
          record.status !== 1))
    );
  },
  map(record, board, extractedAt) {
    if (
      !object(record) ||
      typeof record.id !== "string" ||
      typeof record.title !== "string" ||
      !record.title.trim()
    )
      return null;
    const job = baseJob(board, record.id, record.title, extractedAt, record);
    job.location_raw = string(record.location);
    description(job, string(record.description));
    link(job, "source_job_url", record, "wp_url");
    link(job, "apply_url", record, "apply_job_url");
    if (!job.source_job_url) {
      job.source_job_url = job.apply_url;
      if (job.apply_url) job.source_field_presence!.source_job_url = "present";
    }
    job.employment_type_raw = string(record.contract_type);
    // The feed's timestamps reflect indexing, not a verified source post/update date.
    job.source_field_presence!.source_published_at = "unavailable";
    job.source_field_presence!.source_updated_at = "unavailable";
    return job;
  },
};
