// JSON API (custom): one adapter for any open JSON jobs API. Everything
// employer-specific (list URL, paging, field paths, skip rules) is the board's
// source_config, validated in src/shared/json-api.ts.
import { boardConfig, requireJsonApiConfig } from "../../../src/shared/ats.ts";
import {
  jsonApiAbsoluteUrl,
  jsonApiExcluded,
  jsonApiPageIndex,
  jsonApiPageUrl,
  readPath,
  type JsonApiConfig,
  type JsonApiField,
} from "../../../src/shared/json-api.ts";
import { ProviderError } from "../http.ts";
import {
  publicationTimestamp,
  validateTimestamp,
  validateUrl,
} from "../../normalization/values.ts";
import { baseJob, description, escape, object } from "./mapping.ts";
import type { BoardSource, ExtractedJob, ExtractionAdapter } from "./types.ts";

// Validated once per board object, not once per record.
const validated = new WeakMap<BoardSource, JsonApiConfig>();
function settings(board: BoardSource): JsonApiConfig {
  let config = validated.get(board);
  if (!config) {
    config = requireJsonApiConfig(boardConfig(board));
    validated.set(board, config);
  }
  return config;
}

function records(value: unknown, config: JsonApiConfig) {
  const list = readPath(value, config.records_path);
  return Array.isArray(list) ? list : null;
}

function total(value: unknown, config: JsonApiConfig) {
  if (!config.total_path) return null;
  const count = readPath(value, config.total_path);
  return typeof count === "number" && Number.isSafeInteger(count) && count >= 0
    ? count
    : undefined;
}

function identity(record: unknown, config: JsonApiConfig) {
  const id = readPath(record, config.fields.id);
  if (typeof id === "string" && id.trim() && id.length <= 200) return id;
  if (typeof id === "number" && Number.isSafeInteger(id)) return String(id);
  return null;
}

function text(record: unknown, config: JsonApiConfig, key: JsonApiField) {
  const path = config.fields[key];
  if (!path) return null;
  const value = readPath(record, path);
  return typeof value === "string" ? value : null;
}

// Record whether a configured field was there; unconfigured fields are unavailable.
function presence(
  job: ExtractedJob,
  target:
    | "source_job_url"
    | "apply_url"
    | "source_published_at"
    | "source_updated_at",
  record: unknown,
  path: string | undefined,
  parse: (value: unknown) => string | null,
  link?: JsonApiConfig,
) {
  const marks = job.source_field_presence!;
  if (!path) {
    marks[target] = "unavailable";
    return null;
  }
  const read = readPath(record, path);
  const value = link ? jsonApiAbsoluteUrl(link, read) : read;
  if (value === undefined) {
    marks[target] = "unavailable";
    return null;
  }
  if (value === null) {
    marks[target] = "removed";
    return null;
  }
  const parsed = parse(value);
  marks[target] = parsed === null ? "invalid" : "present";
  if (parsed === null) job.extraction_warnings.push("Invalid " + path + ".");
  return parsed;
}

/**
 * Fill a job from its detail response (JsonApiConfig.detail): the
 * description, and the job page link when the list had none.
 */
export function applyJsonApiDetail(
  job: ExtractedJob,
  data: unknown,
  board: BoardSource,
): ExtractedJob {
  const config = settings(board),
    detail = config.detail;
  if (!detail) return job;
  const next = {
    ...job,
    source_field_presence: { ...job.source_field_presence },
  };
  const value = readPath(data, detail.description_path);
  if (typeof value === "string" && value.trim())
    description(
      next,
      detail.description_is_text
        ? value
            .split(/\n{2,}/)
            .map((part) => "<p>" + escape(part).replace(/\n/g, "<br>") + "</p>")
            .join("")
        : value,
    );
  if (detail.url_path && !next.source_job_url) {
    const link = validateUrl(
      jsonApiAbsoluteUrl(config, readPath(data, detail.url_path)),
    );
    if (link) {
      next.source_job_url = link;
      next.source_field_presence!.source_job_url = "present";
      if (!next.apply_url) {
        next.apply_url = link;
        next.source_field_presence!.apply_url = "present";
      }
    }
  }
  return next;
}

export const jsonApi: ExtractionAdapter = {
  identity: (record, board) => identity(record, settings(board)),
  readEnvelope(value, http, board) {
    const config = settings(board),
      list = records(value, config),
      count = total(value, config);
    if (
      !list ||
      count === undefined ||
      (config.pagination.type !== "none" &&
        list.length > config.pagination.page_size) ||
      (count === 0 && list.length > 0)
    )
      throw new ProviderError("INVALID_RESPONSE", http);
    return { records: list, warnings: [] };
  },
  nextPage(value, current, board) {
    const config = settings(board),
      p = config.pagination;
    if (p.type === "none") return null;
    const list = records(value, config),
      index = jsonApiPageIndex(config, current);
    if (!list || index === null || list.length < p.page_size) return null;
    const count = total(value, config);
    if (typeof count === "number" && (index + 1) * p.page_size >= count)
      return null;
    // The engine caps the number of pages at max_pages and reports an
    // unfinished list as partial, so a longer list is never mistaken for complete.
    return jsonApiPageUrl(config, index + 1);
  },
  exclude: (record, board) => jsonApiExcluded(settings(board), record),
  newestFirst: (board) => settings(board).sort === "newest_first",
  totalPages(value, board) {
    const config = settings(board),
      count = total(value, config);
    return typeof count === "number"
      ? Math.min(
          config.pagination.max_pages,
          Math.ceil(count / config.pagination.page_size),
        )
      : null;
  },
  map(record, board, extractedAt) {
    const config = settings(board);
    if (!object(record)) return null;
    const id = identity(record, config),
      title = readPath(record, config.fields.title);
    if (!id || typeof title !== "string" || !title.trim()) return null;
    const job = baseJob(board, id, title, extractedAt, record);
    job.location_raw = text(record, config, "location");
    const html = text(record, config, "description_html"),
      plain = text(record, config, "description_text");
    // Both are untrusted; sanitizeDescription keeps only safe markup.
    if (html !== null) description(job, html);
    else if (plain !== null)
      description(
        job,
        plain
          .split(/\n{2,}/)
          .map((part) => "<p>" + escape(part).replace(/\n/g, "<br>") + "</p>")
          .join(""),
      );
    else description(job, null);
    job.source_job_url = presence(
      job,
      "source_job_url",
      record,
      config.fields.url,
      validateUrl,
      config,
    );
    job.apply_url = presence(
      job,
      "apply_url",
      record,
      config.fields.apply_url,
      validateUrl,
      config,
    );
    // Each link falls back to the other, as most feeds carry only one.
    if (!job.source_job_url && job.apply_url) {
      job.source_job_url = job.apply_url;
      job.source_field_presence!.source_job_url = "present";
    } else if (!job.apply_url && job.source_job_url) {
      job.apply_url = job.source_job_url;
      job.source_field_presence!.apply_url = "present";
    }
    job.employment_type_raw = text(record, config, "employment_type");
    const department = text(record, config, "department");
    if (department) job.source_departments = [{ name: department }];
    job.source_published_at = presence(
      job,
      "source_published_at",
      record,
      config.fields.posted_at,
      publicationTimestamp,
    );
    job.source_updated_at = presence(
      job,
      "source_updated_at",
      record,
      config.fields.updated_at,
      validateTimestamp,
    );
    return job;
  },
};
