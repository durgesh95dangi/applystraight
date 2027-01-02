import { ProviderError } from "../http.ts";
import {
  publicationTimestamp,
  validateTimestamp,
  validateUrl,
} from "../../normalization/values.ts";
import type { ExtractionAdapter, SourceObject } from "./types.ts";
import {
  baseJob,
  description,
  enrichConcurrently,
  object,
  pushLocation,
  string,
} from "./mapping.ts";

// Rippling ATS public board (ats.rippling.com/{slug}/jobs), read from the public
// API at api.rippling.com/platform/api/ats. The same paths on ats.rippling.com
// sit behind a Cloudflare challenge (403 for servers), so never call that host.
// The list returns id, title, department, locations (with workplaceType) and the
// job URL, 100 per page. groupJobsByLocation=true gives one row per job with all
// its locations; without it a job repeats once per location. Each job's
// description, creation date and employment type come from
// GET /v1/board/{slug}/jobs/{id}.
// Details are read only for boards of up to DETAIL_MAX_JOBS jobs, so every run
// reads all of them within the run budget and descriptions never flip between
// runs. Bigger boards (Rippling's own, 425 jobs) keep list fields only, and
// newness comes from the id (first_seen).
const jobId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DETAIL_MAX_JOBS = 150;
const POLITE_DELAY_MS = 200;
const boardTotal = new WeakMap<SourceObject, number>();
const detailMap = new WeakMap<SourceObject, SourceObject>();

export const rippling: ExtractionAdapter = {
  identity: (value) =>
    object(value) && typeof value.id === "string" && jobId.test(value.id)
      ? value.id
      : null,
  readEnvelope(value, http) {
    if (!object(value) || !Array.isArray(value.items))
      throw new ProviderError("INVALID_RESPONSE", http);
    const total = Number(value.totalItems);
    if (Number.isSafeInteger(total))
      for (const item of value.items)
        if (object(item)) boardTotal.set(item, total);
    return { records: value.items, warnings: [] };
  },
  nextPage(value, current) {
    if (!object(value)) return null;
    const page = Number(value.page),
      pages = Number(value.totalPages);
    if (
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger(pages) ||
      page + 1 >= pages
    )
      return null;
    const next = new URL(current);
    next.searchParams.set("page", String(page + 1));
    return next.href;
  },
  async enrich(records, board, context) {
    const first = records.find(object);
    const total = first ? boardTotal.get(first) : undefined;
    if (total === undefined || total > DETAIL_MAX_JOBS) return;
    const slug = encodeURIComponent(board.board_identifier);
    let warned = false;
    await enrichConcurrently(records, 4, context, async (record) => {
      if (!object(record)) return;
      const id = rippling.identity(record, board);
      if (!id) return;
      const res = await context.fetchDetail(
        `https://api.rippling.com/platform/api/ats/v1/board/${slug}/jobs/${id}`,
      );
      await new Promise((resolve) => setTimeout(resolve, POLITE_DELAY_MS));
      if (res.ok && object(res.data) && res.data.uuid === id)
        detailMap.set(record, res.data);
      else if (!warned) {
        warned = true;
        context.warn(
          res.ok || !res.limited
            ? "One or more Rippling job details failed; list fields retained."
            : "Rippling detail requests reached the run budget; some descriptions are missing.",
        );
      }
    });
  },
  map(value, board, at) {
    if (!object(value)) return null;
    const id = rippling.identity(value, board);
    const title = string(value.name)?.trim();
    if (!id || !title) return null;
    const detail = detailMap.get(value) ?? null;
    const job = baseJob(board, id, title, at, value);
    const presence = job.source_field_presence!;
    const locations: string[] = [],
      structured: NonNullable<typeof job.structured_locations> = [];
    const modes = new Set<string>();
    if (Array.isArray(value.locations))
      for (const loc of value.locations) {
        if (!object(loc)) continue;
        pushLocation(locations, structured, {
          original: string(loc.name),
          city: string(loc.city),
          region: string(loc.state),
          country: string(loc.country),
          countryCode: string(loc.countryCode),
        });
        const mode = string(loc.workplaceType);
        if (mode) modes.add(mode);
      }
    if (locations.length) {
      job.location_raw = locations[0];
      job.locations_raw = locations;
      job.structured_locations = structured;
      presence.location_raw =
        presence.locations_raw =
        presence.structured_locations =
          "present";
    }
    if (modes.size) {
      // REMOTE / HYBRID / ON_SITE; several values mean mixed locations.
      job.workplace_type_raw = [...modes]
        .map((m) => m.replace(/_/g, " ").toLowerCase())
        .join(", ");
      presence.workplace_type_raw = "present";
    }
    if (object(value.department) && string(value.department.name)) {
      job.source_departments = [{ name: string(value.department.name) }];
      presence.source_departments = "present";
    }
    job.source_language = string(value.language);
    job.source_job_url = job.apply_url = validateUrl(string(value.url));
    if (job.source_job_url)
      presence.source_job_url = presence.apply_url = "present";
    presence.description_html = "unavailable";
    if (!detail) return job;

    // Detail: description is { company, role } HTML; the role part comes first.
    const parts = object(detail.description) ? detail.description : null;
    const html = [string(parts?.role), string(parts?.company)]
      .filter((part): part is string => !!part?.trim())
      .join("\n");
    if (html) {
      description(job, html);
      presence.description_html = "present";
    }
    const created = validateTimestamp(detail.createdOn)
      ? publicationTimestamp(detail.createdOn)
      : null;
    if (created) {
      job.source_published_at = created;
      presence.source_published_at = "present";
    }
    const employment = object(detail.employmentType)
      ? string(detail.employmentType.id)
      : null;
    if (employment?.trim()) {
      job.employment_type_raw = employment.trim();
      presence.employment_type_raw = "present";
    }
    const pay: SourceObject[] = Array.isArray(detail.payRangeDetails)
      ? detail.payRangeDetails.filter(object)
      : [];
    if (pay.length)
      job.source_metadata = [
        { name: "Pay range", value: JSON.stringify(pay).slice(0, 500) },
      ];
    job.raw_source_data = { ...value, detail };
    return job;
  },
};
