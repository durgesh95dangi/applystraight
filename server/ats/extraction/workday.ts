import { workdayParts, workdayPageSize } from "../../../src/shared/ats.ts";
import { ProviderError } from "../http.ts";
import {
  publicationTimestamp,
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

// Workday career sites (myworkdayjobs.com). The list is a POST of 20 jobs per page
// (see workdayRequest in ../http.ts); each job's description, start date and
// remote type come from one GET per job. Only jobs the list shows as posted in the
// last 30 days get that detail request: older jobs are observed (so they never
// close by mistake) but cannot be admitted anyway.

const detailMap = new WeakMap<SourceObject, SourceObject>();
const POLITE_DELAY_MS = 200;
const politePause = () =>
  new Promise((resolve) => setTimeout(resolve, POLITE_DELAY_MS));
const DETAIL_MAX_AGE_DAYS = 30;

// "Posted Today", "Posted Yesterday", "Posted 3 Days Ago", "Posted 30+ Days Ago".
export function workdayPostedAgeDays(value: unknown): number | null {
  const text = string(value)?.trim().toLowerCase();
  if (!text) return null;
  if (/\btoday\b/.test(text)) return 0;
  if (/\byesterday\b/.test(text)) return 1;
  const days = /(\d{1,3})(\+)?\s+days?\s+ago/.exec(text);
  if (!days) return null;
  return Number(days[1]) + (days[2] ? 1 : 0);
}

function approximateDate(ageDays: number) {
  const day = new Date(Date.now() - ageDays * 86400000)
    .toISOString()
    .slice(0, 10);
  return publicationTimestamp(day);
}

// The job's requisition id: the text after the last "_" in its path
// (/job/Boston/Software-Engineer_R-061086), else the first bullet field.
function recordId(value: SourceObject) {
  const path = string(value.externalPath);
  const tail = path?.split("/").pop() ?? "";
  const fromPath = tail.includes("_")
    ? tail.slice(tail.lastIndexOf("_") + 1)
    : "";
  if (/^[A-Za-z0-9][A-Za-z0-9.-]{0,63}$/.test(fromPath)) return fromPath;
  const bullet = Array.isArray(value.bulletFields)
    ? string(value.bulletFields[0])
    : null;
  if (bullet && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(bullet)) return bullet;
  return path && path.length <= 300 && path.startsWith("/job/") ? path : null;
}

export const workday: ExtractionAdapter = {
  identity: (value) => (object(value) ? recordId(value) : null),
  pagination: {
    pageSize: workdayPageSize,
    offsetParam: "offset",
    limitParam: "limit",
  },
  readEnvelope(value, http) {
    if (!object(value) || !Array.isArray(value.jobPostings))
      throw new ProviderError("INVALID_RESPONSE", http);
    return { records: value.jobPostings, warnings: [] };
  },
  async enrich(records, board, context) {
    const parts = workdayParts(board.board_identifier);
    if (!parts) return;
    const recent: unknown[] = [];
    for (const record of records) {
      if (!object(record) || !string(record.externalPath)) continue;
      const age = workdayPostedAgeDays(record.postedOn);
      if (age !== null && age > DETAIL_MAX_AGE_DAYS) continue;
      // Scheduled runs skip the detail of a job already stored or matching
      // no role: its list fields are enough to observe it.
      if (context.needsDetail) {
        const listed = workday.map(
          record,
          board,
          context.at ?? new Date().toISOString(),
        );
        if (listed && !(await context.needsDetail(listed))) continue;
      }
      recent.push(record);
    }
    let warned = false;
    await enrichConcurrently(recent, 4, context, async (record) => {
      if (!object(record)) return;
      const path = string(record.externalPath)!;
      if (!/^\/job\/[^?#]{1,300}$/.test(path)) return;
      const res = await context.fetchDetail(
        `https://${parts.host}/wday/cxs/${parts.tenant}/${parts.site}${path}`,
      );
      // Polite pause between detail requests (per worker, 4 workers).
      await politePause();
      if (res.ok && object(res.data) && object(res.data.jobPostingInfo))
        detailMap.set(record, res.data.jobPostingInfo);
      else if (!warned) {
        warned = true;
        context.warn(
          res.ok || !res.limited
            ? "One or more Workday job details failed; list fields retained."
            : "Workday detail requests reached the run budget; some descriptions are missing.",
        );
      }
    });
  },
  map(value, board, at) {
    if (!object(value)) return null;
    const id = recordId(value);
    const detail = detailMap.get(value) ?? null;
    const title = string(detail?.title) ?? string(value.title);
    if (!id || !title?.trim()) return null;
    const parts = workdayParts(board.board_identifier);
    if (!parts) return null;
    const job = baseJob(
      board,
      id,
      title.trim(),
      at,
      detail ? { ...value, jobPostingInfo: detail } : value,
    );
    const presence = job.source_field_presence!;
    job.requisition_id = string(detail?.jobReqId) ?? id;

    const locations: string[] = [],
      structured: NonNullable<typeof job.structured_locations> = [];
    const primary = string(detail?.location) ?? string(value.locationsText);
    const country = object(detail?.country)
      ? string(detail.country.descriptor)
      : null;
    if (primary)
      pushLocation(locations, structured, {
        original: primary,
        country: primary === string(detail?.location) ? country : null,
      });
    if (Array.isArray(detail?.additionalLocations))
      for (const extra of detail.additionalLocations)
        if (string(extra))
          pushLocation(locations, structured, { original: string(extra) });
    if (locations.length) {
      job.location_raw = locations[0];
      job.locations_raw = locations;
      job.structured_locations = structured;
      presence.location_raw =
        presence.locations_raw =
        presence.structured_locations =
          "present";
    }

    const remote = string(detail?.remoteType) ?? string(value.remoteType);
    if (remote?.trim()) {
      job.workplace_type_raw = remote.trim();
      presence.workplace_type_raw = "present";
    }
    const time = string(detail?.timeType)?.trim();
    if (time) {
      job.employment_type_raw = time;
      presence.employment_type_raw = "present";
    }

    const url = validateUrl(
      string(detail?.externalUrl) ??
        `https://${parts.host}/${parts.site}${string(value.externalPath)}`,
    );
    job.source_job_url = job.apply_url = url;
    if (url) presence.source_job_url = presence.apply_url = "present";

    const html = string(detail?.jobDescription);
    if (html) {
      description(job, html);
      presence.description_html = "present";
    }

    const started = publicationTimestamp(string(detail?.startDate));
    const age = workdayPostedAgeDays(value.postedOn);
    const metadata: SourceObject[] = [];
    if (started) job.source_published_at = started;
    else if (age !== null) {
      // "30+ Days Ago" is stored as 31 days, so it stays outside the 30-day window.
      job.source_published_at = approximateDate(age);
      metadata.push({
        name: "Posting date source",
        value: 'Approximated from "' + string(value.postedOn) + '"',
      });
    }
    if (job.source_published_at) presence.source_published_at = "present";
    if (string(value.postedOn))
      metadata.push({ name: "Posted", value: string(value.postedOn) });
    job.source_metadata = metadata;
    return job;
  },
};
