import { ProviderError } from "../http.ts";
import { publicationTimestamp } from "../../normalization/values.ts";
import type { ExtractionAdapter, SourceObject } from "./types.ts";
import {
  baseJob,
  description,
  link,
  object,
  pushLocation,
  string,
  token,
} from "./mapping.ts";

const EMPLOYMENT_MAP: Record<string, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACTOR: "Contract",
  TEMPORARY: "Temporary",
  INTERN: "Internship",
  VOLUNTEER: "Volunteer",
  PER_DIEM: "Contract",
  OTHER: "Other",
};

function recordId(value: SourceObject) {
  if (token(value.id)) return value.id as string;
  const jp = object(value._jobposting) ? value._jobposting : null,
    ident = jp && object(jp.identifier) ? jp.identifier.value : null;
  if (token(ident)) return ident as string;
  if (typeof ident === "number" && Number.isSafeInteger(ident) && ident > 0)
    return String(ident);
  return null;
}

function mapEmployment(value: unknown) {
  const entries = Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string")
    : typeof value === "string"
      ? [value]
      : [];
  for (const raw of entries) {
    const mapped = EMPLOYMENT_MAP[raw.trim().toUpperCase()];
    if (mapped) return mapped;
  }
  return entries[0]?.trim() || null;
}

export const teamtailor: ExtractionAdapter = {
  identity: (value) => (object(value) ? recordId(value) : null),
  nextPage(value, currentUrl) {
    if (!object(value) || typeof value.next_url !== "string") return null;
    try {
      const next = new URL(value.next_url);
      return next.origin === currentUrl.origin ? next.href : null;
    } catch {
      return null;
    }
  },
  readEnvelope(value, http) {
    if (!object(value) || !Array.isArray(value.items))
      throw new ProviderError("INVALID_RESPONSE", http);
    return { records: value.items, warnings: [] };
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
    const jp = object(value._jobposting) ? value._jobposting : null;

    link(job, "source_job_url", value, "url");
    job.apply_url = job.source_job_url;

    const html = string(value.content_html) ?? string(jp?.description);
    description(job, html);
    if (html) job.source_field_presence!.description_html = "present";

    const published =
      publicationTimestamp(value.date_published) ??
      publicationTimestamp(jp?.datePosted);
    if (published) {
      job.source_published_at = published;
      job.source_field_presence!.source_published_at = "present";
    }

    const isRemote =
      string(jp?.jobLocationType)?.toUpperCase() === "TELECOMMUTE";
    if (isRemote) {
      job.workplace_type_raw = "Remote";
      job.source_field_presence!.workplace_type_raw = "present";
    }

    const locations: string[] = [],
      structured: NonNullable<typeof job.structured_locations> = [];
    // For TELECOMMUTE roles, applicantLocationRequirements is the legal remote footprint, while jobLocation can just be HQ.
    const reqs = jp?.applicantLocationRequirements
      ? Array.isArray(jp.applicantLocationRequirements)
        ? jp.applicantLocationRequirements
        : [jp.applicantLocationRequirements]
      : [];
    if (isRemote && reqs.length) {
      for (const req of reqs) {
        if (!object(req)) continue;
        const type = string(req["@type"]),
          name = string(req.name);
        if (!name) continue;
        pushLocation(locations, structured, {
          original: name,
          country: type === "Country" ? name : null,
          region: type && type !== "Country" ? name : null,
        });
      }
    }
    if (!structured.length && jp?.jobLocation) {
      const places = Array.isArray(jp.jobLocation)
        ? jp.jobLocation
        : [jp.jobLocation];
      for (const place of places) {
        if (!object(place) || !object(place.address)) continue;
        const addr = place.address;
        pushLocation(locations, structured, {
          city: string(addr.addressLocality),
          region: string(addr.addressRegion),
          country: string(addr.addressCountry),
        });
      }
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

    const employment = mapEmployment(jp?.employmentType);
    if (employment) {
      job.employment_type_raw = employment;
      job.source_field_presence!.employment_type_raw = "present";
    }

    return job;
  },
};
