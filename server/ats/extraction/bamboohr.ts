import { providers } from "../../../src/shared/ats.ts";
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

const detailMap = new WeakMap<SourceObject, SourceObject>();

function recordId(value: SourceObject) {
  if (
    typeof value.id === "number" &&
    Number.isSafeInteger(value.id) &&
    value.id > 0
  )
    return String(value.id);
  return typeof value.id === "string" && /^[a-z0-9_-]{1,128}$/i.test(value.id)
    ? value.id
    : null;
}

export const bamboohr: ExtractionAdapter = {
  identity: (value) => (object(value) ? recordId(value) : null),
  readEnvelope(value, http) {
    if (!object(value) || !Array.isArray(value.result))
      throw new ProviderError("INVALID_RESPONSE", http);
    return { records: value.result, warnings: [] };
  },
  async enrich(records, board, context) {
    const host = providers.bamboohr.boardHost(
      board.api_region,
      board.board_identifier,
    );
    let warnedLimit = false,
      warnedFailure = false;
    // Scheduled runs: a job page only for a new job that matches a role, or a
    // stored job still missing its description (30 Dec 2026).
    const wanted: unknown[] = [];
    for (const record of records) {
      if (context.needsDetail) {
        const listed = bamboohr.map(
          record,
          board,
          context.at ?? new Date().toISOString(),
        );
        if (listed && !(await context.needsDetail(listed))) continue;
      }
      wanted.push(record);
    }
    await enrichConcurrently(wanted, 8, context, async (record) => {
      if (!object(record)) return;
      const id = recordId(record);
      if (!id) return;
      const res = await context.fetchDetail(
        `https://${host}/careers/${encodeURIComponent(id)}/detail`,
      );
      if (
        res.ok &&
        object(res.data) &&
        object(res.data.result) &&
        object(res.data.result.jobOpening)
      ) {
        detailMap.set(record, res.data.result.jobOpening);
      } else if (!res.ok) {
        if (res.limited) {
          if (!warnedLimit) {
            warnedLimit = true;
            context.warn(
              "Detail fetching reached the extraction budget; some descriptions may be incomplete.",
            );
          }
        } else if (!warnedFailure) {
          warnedFailure = true;
          context.warn(
            "One or more posting detail requests failed; partial fields retained.",
          );
        }
      }
    });
  },
  map(value, board, at) {
    if (!object(value)) return null;
    const id = recordId(value);
    if (!id) return null;
    const detail = detailMap.get(value) ?? null;
    const status = string(detail?.jobOpeningStatus);
    if (status && !/^(?:open|published)$/i.test(status.trim())) return null;
    const title =
      string(detail?.jobOpeningName) ?? string(value.jobOpeningName);
    if (!title || !title.trim()) return null;
    const raw = detail ? { ...value, ...detail } : value;
    const job = baseJob(board, id, title, at, raw);

    const locPrimary = object(detail?.location)
        ? detail.location
        : object(value.location)
          ? value.location
          : null,
      locAts = object(detail?.atsLocation)
        ? detail.atsLocation
        : object(value.atsLocation)
          ? value.atsLocation
          : null;
    const locations: string[] = [],
      structured: NonNullable<typeof job.structured_locations> = [];
    if (locPrimary) {
      pushLocation(locations, structured, {
        city: string(locPrimary.city),
        region: string(locPrimary.state),
        country: string(locPrimary.addressCountry),
      });
    }
    if (!structured.length && locAts) {
      pushLocation(locations, structured, {
        city: string(locAts.city),
        region: string(locAts.state) ?? string(locAts.province),
        country: string(locAts.country),
      });
    }
    if (structured.length) {
      job.locations_raw = locations;
      job.structured_locations = structured;
      job.location_raw = locations[0] ?? null;
      job.source_field_presence!.locations_raw =
        job.source_field_presence!.structured_locations =
        job.source_field_presence!.location_raw =
          "present";
    }

    const locationType =
        string(detail?.locationType) ?? string(value.locationType),
      isRemote = detail?.isRemote ?? value.isRemote;
    if (locationType === "1" || isRemote === true)
      job.workplace_type_raw = "Remote";
    else if (locationType === "2") job.workplace_type_raw = "Hybrid";
    else if (locationType === "0") job.workplace_type_raw = "Onsite";
    if (job.workplace_type_raw)
      job.source_field_presence!.workplace_type_raw = "present";

    const dept =
      string(detail?.departmentLabel) ?? string(value.departmentLabel);
    if (dept?.trim()) {
      job.source_departments = [{ name: dept.trim() }];
      job.source_field_presence!.source_departments = "present";
    }

    const emp =
      string(detail?.employmentType) ??
      string(detail?.employmentStatusLabel) ??
      string(value.employmentType) ??
      string(value.employmentStatusLabel);
    if (emp?.trim()) {
      job.employment_type_raw = emp.trim();
      job.source_field_presence!.employment_type_raw = "present";
    }

    const host = providers.bamboohr.boardHost(
        board.api_region,
        board.board_identifier,
      ),
      fallbackUrl = `https://${host}/careers/${encodeURIComponent(id)}`;
    job.source_job_url = validateUrl(
      string(detail?.jobOpeningShareUrl) ?? fallbackUrl,
    );
    job.apply_url = job.source_job_url;
    if (job.source_job_url) {
      job.source_field_presence!.source_job_url =
        job.source_field_presence!.apply_url = "present";
    }

    const html = string(detail?.description);
    description(job, html);
    if (html) job.source_field_presence!.description_html = "present";

    const isoPosted = publicationTimestamp(detail?.datePosted);
    if (isoPosted) {
      job.source_published_at = isoPosted;
      job.source_field_presence!.source_published_at = "present";
    }

    const comp = string(detail?.compensation)?.trim() || null;
    if (comp && /\d/.test(comp)) {
      job.salary_raw = comp;
      job.source_field_presence!.salary_raw = "present";
    }

    const minExp = string(detail?.minimumExperience)?.trim() || null,
      datePosted = string(detail?.datePosted)?.trim() || null;
    // Only the job page has these; without it the stored ones are kept.
    if (!detail) return job;
    job.source_metadata = [
      ...(minExp ? [{ name: "Seniority", value: minExp }] : []),
      ...(datePosted
        ? [{ name: "Source published date", value: datePosted }]
        : []),
    ];
    return job;
  },
};
