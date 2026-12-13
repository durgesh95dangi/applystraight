import { publicationTimestamp } from "../../normalization/values.ts";
import { ProviderError } from "../http.ts";
import type { ExtractionAdapter, SourceObject } from "./types.ts";
import {
  baseJob,
  description,
  field,
  link,
  object,
  pushLocation,
  string,
  token,
} from "./mapping.ts";

function recordId(value: SourceObject) {
  if (token(value.shortcode)) return value.shortcode as string;
  if (token(value.id)) return value.id as string;
  if (
    typeof value.id === "number" &&
    Number.isSafeInteger(value.id) &&
    value.id > 0
  )
    return String(value.id);
  return null;
}

export const workable: ExtractionAdapter = {
  identity: (value) => (object(value) ? recordId(value) : null),
  readEnvelope(value, http) {
    if (!object(value) || !Array.isArray(value.jobs))
      throw new ProviderError("INVALID_RESPONSE", http);
    const warnings: string[] = [];
    if (value.nextPage)
      warnings.push(
        "Unexpected pagination metadata; the snapshot may be incomplete.",
      );
    // Workable splits multi-location postings into separate items sharing the same shortcode.
    const seen = new Map<string, SourceObject>(),
      records: unknown[] = [];
    for (const entry of value.jobs) {
      if (!object(entry)) {
        records.push(entry);
        continue;
      }
      const id = recordId(entry);
      if (!id) {
        records.push(entry);
        continue;
      }
      const existing = seen.get(id);
      if (!existing) {
        const locs = Array.isArray(entry.locations) ? [...entry.locations] : [];
        if (
          !locs.length &&
          (string(entry.city) || string(entry.state) || string(entry.country))
        ) {
          locs.push({
            city: entry.city,
            region: entry.state,
            country: entry.country,
          });
        }
        const copy: SourceObject = { ...entry, locations: locs };
        seen.set(id, copy);
        records.push(copy);
        continue;
      }
      const targetLocs = existing.locations as unknown[];
      if (Array.isArray(entry.locations) && entry.locations.length)
        targetLocs.push(...entry.locations);
      else if (
        string(entry.city) ||
        string(entry.state) ||
        string(entry.country)
      ) {
        targetLocs.push({
          city: entry.city,
          region: entry.state,
          country: entry.country,
        });
      }
    }
    return { records, warnings };
  },
  map(value, board, at) {
    if (
      !object(value) ||
      typeof value.title !== "string" ||
      !value.title.trim()
    )
      return null;
    const id = recordId(value);
    if (!id) return null;
    const job = baseJob(board, id, value.title, at, value);
    const code = string(value.code)?.trim() || null;
    if (code) job.requisition_id = code;

    const locations: string[] = [],
      structured: NonNullable<typeof job.structured_locations> = [];
    if (Array.isArray(value.locations)) {
      for (const entry of value.locations) {
        if (!object(entry) || entry.hidden === true) continue;
        pushLocation(locations, structured, {
          original: string(entry.location_str),
          city: string(entry.city),
          region: string(entry.region),
          country: string(entry.country),
          countryCode: string(entry.countryCode) ?? string(entry.country_code),
        });
      }
    }
    if (!structured.length) {
      pushLocation(locations, structured, {
        city: string(value.city),
        region: string(value.state),
        country: string(value.country),
      });
    }
    if (structured.length) {
      job.locations_raw = [...new Set(locations)];
      job.structured_locations = structured;
      job.location_raw = job.locations_raw[0] ?? null;
      job.source_field_presence!.locations_raw =
        job.source_field_presence!.structured_locations =
        job.source_field_presence!.location_raw =
          "present";
    }

    const department = string(value.department)?.trim();
    if (department) {
      job.source_departments = [{ name: department }];
      job.source_field_presence!.source_departments = "present";
    }

    const employment = string(value.employment_type)?.trim() || null;
    job.employment_type_raw = employment;
    job.source_field_presence!.employment_type_raw = employment
      ? "present"
      : Object.hasOwn(value, "employment_type")
        ? "removed"
        : "unavailable";

    if (value.telecommuting === true) {
      job.workplace_type_raw = "Remote";
      job.source_field_presence!.workplace_type_raw = "present";
    } else if (
      typeof value.workplace_type === "string" &&
      value.workplace_type.trim()
    ) {
      job.workplace_type_raw = value.workplace_type.trim();
      job.source_field_presence!.workplace_type_raw = "present";
    }

    link(
      job,
      "source_job_url",
      value,
      Object.hasOwn(value, "url") ? "url" : "shortlink",
    );
    if (!job.source_job_url && Object.hasOwn(value, "shortlink"))
      link(job, "source_job_url", value, "shortlink");
    if (Object.hasOwn(value, "application_url"))
      link(job, "apply_url", value, "application_url");
    if (!job.apply_url) job.apply_url = job.source_job_url;

    const isoPublished = publicationTimestamp(value.published_on);
    if (isoPublished) {
      job.source_published_at = isoPublished;
      job.source_field_presence!.source_published_at = "present";
    }
    const html = field(job, "description_html", value, "description") as
      string | null;
    description(job, html);

    job.source_metadata = [
      ...(string(value.experience)
        ? [{ name: "Seniority", value: string(value.experience) }]
        : []),
      ...(string(value.function)
        ? [{ name: "Function", value: string(value.function) }]
        : []),
      ...(string(value.industry)
        ? [{ name: "Industry", value: string(value.industry) }]
        : []),
      ...(string(value.published_on)
        ? [{ name: "Source published date", value: string(value.published_on) }]
        : []),
    ];
    return job;
  },
};
