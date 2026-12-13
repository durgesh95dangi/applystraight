import { ProviderError } from "../http.ts";
import {
  publicationTimestamp,
  validateTimestamp,
} from "../../normalization/values.ts";
import type { ExtractionAdapter, SourceObject } from "./types.ts";
import {
  baseJob,
  description,
  link,
  object,
  pushLocation,
  salaryRange,
  string,
} from "./mapping.ts";

const EMPLOYMENT_MAP: Record<string, string> = {
  fulltime_permanent: "Full-time",
  parttime_permanent: "Part-time",
  fulltime_fixed_term: "Contract",
  parttime_fixed_term: "Part-time",
  freelance: "Freelance",
  internship: "Internship",
  temporary: "Temporary",
  traineeship: "Apprenticeship",
  apprenticeship: "Apprenticeship",
  volunteer: "Volunteer",
};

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

function utcTimestamp(value: unknown) {
  if (typeof value !== "string") return null;
  const normalized = value
    .trim()
    .replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) UTC$/, "$1T$2Z");
  return validateTimestamp(normalized);
}

export const recruitee: ExtractionAdapter = {
  identity: (value) => (object(value) ? recordId(value) : null),
  exclude: (value) =>
    object(value) &&
    typeof value.status === "string" &&
    value.status !== "published",
  readEnvelope(value, http) {
    if (!object(value) || !Array.isArray(value.offers))
      throw new ProviderError("INVALID_RESPONSE", http);
    return { records: value.offers, warnings: [] };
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

    const locations: string[] = [],
      structured: NonNullable<typeof job.structured_locations> = [];
    if (Array.isArray(value.locations)) {
      for (const entry of value.locations) {
        if (!object(entry)) continue;
        pushLocation(locations, structured, {
          original: string(entry.name),
          city: string(entry.city),
          region: string(entry.state),
          country: string(entry.country),
          countryCode: string(entry.country_code),
        });
      }
    }
    if (!structured.length) {
      pushLocation(locations, structured, {
        original: string(value.location),
        city: string(value.city),
        region: string(value.state_name),
        country: string(value.country),
        countryCode: string(value.country_code),
      });
    }
    if (structured.length) {
      job.locations_raw = [...new Set(locations)];
      job.structured_locations = structured;
      job.location_raw = string(value.location) ?? job.locations_raw[0] ?? null;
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

    const code = string(value.employment_type_code)?.toLowerCase() ?? "";
    const mappedEmp = EMPLOYMENT_MAP[code] ?? (code || null);
    if (mappedEmp) {
      job.employment_type_raw = mappedEmp;
      job.source_field_presence!.employment_type_raw = "present";
    }

    if (value.hybrid === true) job.workplace_type_raw = "Hybrid";
    else if (value.remote === true && value.on_site !== true)
      job.workplace_type_raw = "Remote";
    else if (value.on_site === true && value.remote !== true)
      job.workplace_type_raw = "Onsite";
    if (job.workplace_type_raw)
      job.source_field_presence!.workplace_type_raw = "present";

    link(job, "source_job_url", value, "careers_url");
    link(job, "apply_url", value, "careers_apply_url");
    if (!job.apply_url) job.apply_url = job.source_job_url;

    const published =
        publicationTimestamp(value.published_at) ??
        utcTimestamp(value.published_at),
      updated = utcTimestamp(value.updated_at);
    if (published) {
      job.source_published_at = published;
      job.source_field_presence!.source_published_at = "present";
    }
    if (updated) {
      job.source_updated_at = updated;
      job.source_field_presence!.source_updated_at = "present";
    }

    const bodyParts = [
      string(value.description),
      string(value.requirements),
    ].filter((part): part is string => Boolean(part && part.trim()));
    description(job, bodyParts.length ? bodyParts.join("\n") : null);
    if (bodyParts.length)
      job.source_field_presence!.description_html = "present";

    if (object(value.salary)) {
      const range = salaryRange(job, value.salary, {
        min: "min",
        max: "max",
        currency: "currency",
        period: "period",
      });
      if (range) {
        job.salary_ranges_raw = [range];
        job.salary_raw = JSON.stringify([range]);
        job.source_field_presence!.salary_ranges_raw =
          job.source_field_presence!.salary_raw = "present";
      }
    }

    job.source_metadata = [
      ...(string(value.experience_code)
        ? [{ name: "Seniority", value: string(value.experience_code) }]
        : []),
      ...(code === "fulltime_fixed_term"
        ? [{ name: "Contract detail", value: "Full-time fixed-term" }]
        : []),
    ];
    return job;
  },
};
