import { apiEndpoint } from "../../../src/shared/ats.ts";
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
  escape,
  object,
  pushLocation,
  string,
  token,
} from "./mapping.ts";

const detailMap = new WeakMap<SourceObject, SourceObject>();

function sectionHtml(sections: SourceObject) {
  const ordered = [
    "companyDescription",
    "jobDescription",
    "qualifications",
    "additionalInformation",
  ];
  const parts: string[] = [];
  for (const key of ordered) {
    const sec = object(sections[key]) ? sections[key] : null;
    if (!sec) continue;
    const title = string(sec.title)?.trim(),
      text = string(sec.text)?.trim();
    if (!text) continue;
    parts.push(title ? `<h3>${escape(title)}</h3>\n${text}` : text);
  }
  return parts.length ? parts.join("\n") : null;
}

export const smartrecruiters: ExtractionAdapter = {
  identity: (value) => (object(value) ? token(value.id) : null),
  pagination: { pageSize: 100, offsetParam: "offset", limitParam: "limit" },
  readEnvelope(value, http) {
    if (!object(value) || !Array.isArray(value.content))
      throw new ProviderError("INVALID_RESPONSE", http);
    return { records: value.content, warnings: [] };
  },
  async enrich(records, board, context) {
    const base = apiEndpoint(board);
    let warnedLimit = false,
      warnedFailure = false;
    // Scheduled runs: a detail only for a new job that matches a role, or a
    // stored job still missing its description (29 Dec 2026). Large boards
    // (Domino's, 2,000+ jobs) used to spend the whole budget on known jobs.
    // A job skipped here keeps its stored description (mergeSource).
    const wanted: unknown[] = [];
    for (const record of records) {
      if (context.needsDetail) {
        const listed = smartrecruiters.map(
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
      const id = token(record.id);
      if (!id) return;
      const res = await context.fetchDetail(
        `${base}/${encodeURIComponent(id)}`,
      );
      if (res.ok && object(res.data)) {
        detailMap.set(record, res.data);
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
    const id = token(value.id);
    if (!id) return null;
    const detail = detailMap.get(value) ?? null;
    if (detail && detail.active === false) return null;
    const title = string(detail?.name) ?? string(value.name);
    if (!title || !title.trim()) return null;
    const raw = detail ? { ...value, ...detail } : value;
    const job = baseJob(board, id, title, at, raw);

    const ref = string(detail?.refNumber) ?? string(value.refNumber);
    if (ref?.trim()) job.requisition_id = ref.trim();

    const published = publicationTimestamp(
      detail?.releasedDate ?? value.releasedDate,
    );
    if (published) {
      job.source_published_at = published;
      job.source_field_presence!.source_published_at = "present";
    }

    const loc = object(detail?.location)
      ? detail.location
      : object(value.location)
        ? value.location
        : null;
    if (loc) {
      const locations: string[] = [],
        structured: NonNullable<typeof job.structured_locations> = [];
      pushLocation(locations, structured, {
        original: string(loc.fullLocation),
        city: string(loc.city),
        region: string(loc.region),
        countryCode: string(loc.country),
      });
      if (structured.length) {
        job.locations_raw = locations;
        job.structured_locations = structured;
        job.location_raw = string(loc.fullLocation) ?? locations[0] ?? null;
        job.source_field_presence!.locations_raw =
          job.source_field_presence!.structured_locations =
          job.source_field_presence!.location_raw =
            "present";
      }
      if (loc.hybrid === true) job.workplace_type_raw = "Hybrid";
      else if (loc.remote === true) job.workplace_type_raw = "Remote";
      else if (
        loc.remote === false &&
        loc.hybrid === false &&
        structured.length
      )
        job.workplace_type_raw = "Onsite";
      if (job.workplace_type_raw)
        job.source_field_presence!.workplace_type_raw = "present";
    }

    const dept = object(detail?.department)
      ? string(detail.department.label)
      : object(value.department)
        ? string(value.department.label)
        : null;
    if (dept?.trim()) {
      job.source_departments = [{ name: dept.trim() }];
      job.source_field_presence!.source_departments = "present";
    }

    const emp = object(detail?.typeOfEmployment)
      ? string(detail.typeOfEmployment.label)
      : object(value.typeOfEmployment)
        ? string(value.typeOfEmployment.label)
        : null;
    if (emp?.trim()) {
      job.employment_type_raw = emp.trim();
      job.source_field_presence!.employment_type_raw = "present";
    }

    const lang = object(detail?.language)
      ? string(detail.language.code)
      : object(value.language)
        ? string(value.language.code)
        : null;
    if (lang?.trim()) job.source_language = lang.trim();

    const fallbackPosting = `https://jobs.smartrecruiters.com/${encodeURIComponent(board.board_identifier)}/${encodeURIComponent(id)}`;
    job.source_job_url = validateUrl(
      string(detail?.postingUrl) ?? fallbackPosting,
    );
    job.apply_url = validateUrl(string(detail?.applyUrl)) ?? job.source_job_url;
    if (job.source_job_url)
      job.source_field_presence!.source_job_url = "present";
    if (job.apply_url) job.source_field_presence!.apply_url = "present";

    const sections =
      object(detail?.jobAd) && object(detail.jobAd.sections)
        ? detail.jobAd.sections
        : null;
    if (sections) {
      const html = sectionHtml(sections);
      description(job, html);
      if (html) job.source_field_presence!.description_html = "present";
    }

    const exp = object(detail?.experienceLevel)
      ? string(detail.experienceLevel.label)
      : object(value.experienceLevel)
        ? string(value.experienceLevel.label)
        : null;
    job.source_metadata = [
      ...(exp?.trim() ? [{ name: "Seniority", value: exp.trim() }] : []),
    ];
    return job;
  },
};
