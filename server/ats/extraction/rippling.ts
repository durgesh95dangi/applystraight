import { ProviderError } from "../http.ts";
import { validateUrl } from "../../normalization/values.ts";
import type { ExtractionAdapter } from "./types.ts";
import { baseJob, object, pushLocation, string } from "./mapping.ts";

// Rippling ATS public board (ats.rippling.com/{slug}/jobs). The list API returns
// id, title, department, locations (with workplaceType) and the job URL, 100 per
// page. It has no posting date and no description, so newness comes from the id
// (first_seen) and the role filter uses the title.
const jobId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const rippling: ExtractionAdapter = {
  identity: (value) =>
    object(value) && typeof value.id === "string" && jobId.test(value.id)
      ? value.id
      : null,
  readEnvelope(value, http) {
    if (!object(value) || !Array.isArray(value.items))
      throw new ProviderError("INVALID_RESPONSE", http);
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
  map(value, board, at) {
    if (!object(value)) return null;
    const id = rippling.identity(value, board);
    const title = string(value.name)?.trim();
    if (!id || !title) return null;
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
    return job;
  },
};
