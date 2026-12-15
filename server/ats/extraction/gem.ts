import { ProviderError } from "../http.ts";
import {
  publicationTimestamp,
  validateTimestamp,
  validateUrl,
} from "../../normalization/values.ts";
import type { ExtractionAdapter, SourceObject } from "./types.ts";
import { baseJob, description, object, string } from "./mapping.ts";

// Gem job board API (api.gem.com/job_board/v0/{board}/job_posts/). One response
// holds every posting with its HTML description, in a Greenhouse-like shape.
const idPattern = /^[A-Za-z0-9_-]{8,128}$/;
function objects(value: unknown): SourceObject[] {
  return Array.isArray(value) ? value.filter(object) : [];
}

export const gem: ExtractionAdapter = {
  identity: (value) =>
    object(value) && typeof value.id === "string" && idPattern.test(value.id)
      ? value.id
      : null,
  readEnvelope(value, http) {
    if (!Array.isArray(value))
      throw new ProviderError("INVALID_RESPONSE", http);
    return { records: value, warnings: [] };
  },
  map(value, board, at) {
    if (!object(value)) return null;
    const id = gem.identity(value, board);
    const title = string(value.title)?.trim();
    if (!id || !title) return null;
    const job = baseJob(board, id, title, at, value);
    const presence = job.source_field_presence!;
    job.source_internal_job_id = string(value.internal_job_id);
    job.requisition_id = string(value.requisition_id);
    const location = object(value.location)
      ? string(value.location.name)
      : null;
    if (location) {
      job.location_raw = location;
      presence.location_raw = "present";
    }
    const offices = objects(value.offices).filter((o) => string(o.name));
    if (offices.length) {
      job.source_offices = offices.map((o) => ({ name: string(o.name) }));
      presence.source_offices = "present";
    }
    const departments = objects(value.departments).filter((d) =>
      string(d.name),
    );
    if (departments.length) {
      job.source_departments = departments.map((d) => ({
        name: string(d.name),
      }));
      presence.source_departments = "present";
    }
    const mode = string(value.location_type);
    if (mode) {
      job.workplace_type_raw = mode.replace(/_/g, " ");
      presence.workplace_type_raw = "present";
    }
    const employment = string(value.employment_type);
    if (employment) {
      job.employment_type_raw = employment.replace(/_/g, " ");
      presence.employment_type_raw = "present";
    }
    job.source_job_url = job.apply_url = validateUrl(
      string(value.absolute_url),
    );
    if (job.source_job_url)
      presence.source_job_url = presence.apply_url = "present";
    const html = string(value.content);
    if (html) {
      description(job, html);
      presence.description_html = "present";
    }
    job.source_published_at =
      publicationTimestamp(value.first_published_at) ??
      publicationTimestamp(value.created_at);
    if (job.source_published_at) presence.source_published_at = "present";
    job.source_updated_at = validateTimestamp(value.updated_at);
    if (job.source_updated_at) presence.source_updated_at = "present";
    return job;
  },
};
