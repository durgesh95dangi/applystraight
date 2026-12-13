import { ProviderError } from "../http.ts";
import { publicationTimestamp } from "../../normalization/values.ts";
import type { BoardSource, ExtractionAdapter } from "./types.ts";
import {
  baseJob,
  description,
  field,
  link,
  object,
  salaryRange,
  string,
} from "./mapping.ts";
export function ashbyIdentity(value: unknown, board: BoardSource) {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    /[\s\\\u0000-\u001f]/.test(value)
  )
    return null;
  try {
    const url = new URL(value),
      parts = url.pathname
        .replace(/\/$/, "")
        .split("/")
        .slice(1)
        .map(decodeURIComponent);
    return url.protocol === "https:" &&
      url.hostname === "jobs.ashbyhq.com" &&
      !url.port &&
      !url.username &&
      !url.password &&
      parts.length === 2 &&
      parts[0].toLowerCase() === board.board_identifier.toLowerCase() &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        parts[1],
      )
      ? parts[1].toLowerCase()
      : null;
  } catch {
    return null;
  }
}
export const ashby: ExtractionAdapter = {
  identity(value, board) {
    if (
      !object(value) ||
      (value.isListed !== undefined && typeof value.isListed !== "boolean")
    )
      return null;
    const id = ashbyIdentity(value.jobUrl, board);
    return id &&
      (value.id === undefined ||
        (typeof value.id === "string" && value.id.toLowerCase() === id))
      ? id
      : null;
  },
  readEnvelope(value, http) {
    if (!object(value) || !Array.isArray(value.jobs))
      throw new ProviderError("INVALID_RESPONSE", http);
    return {
      records: value.jobs,
      warnings:
        value.next || value.cursor || value.hasMore === true
          ? ["Unexpected pagination metadata; the snapshot may be incomplete."]
          : [],
    };
  },
  exclude: (value) => object(value) && value.isListed === false,
  map(value, board, at) {
    if (
      !object(value) ||
      (value.isListed !== undefined && typeof value.isListed !== "boolean") ||
      typeof value.title !== "string" ||
      !value.title.trim()
    )
      return null;
    const id = ashbyIdentity(value.jobUrl, board);
    if (!id) return null;
    if (
      value.id !== undefined &&
      (typeof value.id !== "string" || value.id.toLowerCase() !== id)
    )
      return null;
    const job = baseJob(board, id, value.title, at, value);
    job.location_raw = field(job, "location_raw", value, "location") as
      string | null;
    const structured: NonNullable<typeof job.structured_locations> = [],
      locations: string[] = [];
    function location(name: unknown, address: unknown) {
      if (typeof name === "string" && name.trim()) locations.push(name);
      const postal =
        object(address) && object(address.postalAddress)
          ? address.postalAddress
          : address;
      if (object(postal)) {
        const city = string(postal.addressLocality),
          region = string(postal.addressRegion),
          nation = string(postal.addressCountry),
          original =
            string(name) || [city, region, nation].filter(Boolean).join(", ");
        if (original)
          structured.push({
            original_location: original,
            city,
            state_or_region: region,
            country: nation,
          });
      }
    }
    location(value.location, value.address);
    if (value.secondaryLocations != null) {
      if (!Array.isArray(value.secondaryLocations)) {
        job.extraction_warnings.push("Invalid secondaryLocations.");
        job.source_field_presence!.locations_raw = "invalid";
      } else
        for (const row of value.secondaryLocations) {
          if (!object(row) || typeof row.location !== "string") {
            job.extraction_warnings.push("Invalid secondary location.");
            continue;
          }
          location(row.location, row.address);
        }
    }
    job.locations_raw = [...new Set(locations)];
    job.structured_locations = structured;
    job.source_field_presence!.structured_locations =
      job.source_field_presence!.locations_raw = job.extraction_warnings.some(
        (w) => /location/i.test(w),
      )
        ? "invalid"
        : Object.hasOwn(value, "location") ||
            Object.hasOwn(value, "secondaryLocations") ||
            Object.hasOwn(value, "address")
          ? "present"
          : "unavailable";
    const department = field(job, "source_departments", value, "department") as
        string | null,
      team = field(job, "teams_raw", value, "team") as string | null;
    job.source_departments = department ? [{ name: department }] : null;
    if (team !== null) job.teams_raw = team ? [team] : [];
    job.employment_type_raw = field(
      job,
      "employment_type_raw",
      value,
      "employmentType",
    ) as string | null;
    job.workplace_type_raw = field(
      job,
      "workplace_type_raw",
      value,
      "workplaceType",
    ) as string | null;
    if (value.isRemote != null && typeof value.isRemote !== "boolean")
      job.extraction_warnings.push("Invalid isRemote.");
    // isRemote also means Hybrid in Ashby; it cannot prove a fully remote workplace.
    if (
      job.workplace_type_raw &&
      !["OnSite", "Remote", "Hybrid"].includes(job.workplace_type_raw)
    ) {
      job.extraction_warnings.push("Unsupported workplaceType.");
      job.workplace_type_raw = null;
      job.source_field_presence!.workplace_type_raw = "invalid";
    }
    link(job, "source_job_url", value, "jobUrl");
    link(job, "apply_url", value, "applyUrl");
    job.source_published_at = field(
      job,
      "source_published_at",
      value,
      "publishedAt",
      publicationTimestamp,
    ) as string | null;
    const html = field(job, "description_html", value, "descriptionHtml") as
        string | null,
      plain = field(job, "description_text", value, "descriptionPlain") as
        string | null;
    description(
      job,
      html ||
        (plain
          ? "<p>" +
            plain.replace(
              /[&<>]/g,
              (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!,
            ) +
            "</p>"
          : null),
    );
    if (!html && plain) job.source_field_presence!.description_html = "present";
    const ranges: NonNullable<typeof job.salary_ranges_raw> = [];
    if (value.compensation != null) {
      if (!object(value.compensation)) {
        job.extraction_warnings.push("Invalid compensation.");
        job.source_field_presence!.salary_ranges_raw = "invalid";
      } else {
        const compensation = value.compensation,
          tiers = Array.isArray(compensation.compensationTiers)
            ? compensation.compensationTiers
            : [];
        function components(values: unknown, location: string | null) {
          if (!Array.isArray(values)) return;
          for (const item of values) {
            if (!object(item) || item.compensationType !== "Salary") continue;
            const range = salaryRange(
              job,
              item,
              {
                min: "minValue",
                max: "maxValue",
                currency: "currencyCode",
                period: "interval",
              },
              location,
            );
            if (range) ranges.push(range);
          }
        }
        if (tiers.length)
          for (const tier of tiers) {
            if (!object(tier)) {
              job.extraction_warnings.push("Invalid compensation tier.");
              continue;
            }
            components(tier.components, string(tier.title));
          }
        else components(compensation.summaryComponents, null);
        job.salary_ranges_raw = ranges;
        job.salary_raw = ranges.length ? JSON.stringify(ranges) : null;
        job.source_field_presence!.salary_ranges_raw =
          job.extraction_warnings.some((w) => /salary|compensation/i.test(w))
            ? "invalid"
            : "present";
      }
    } else {
      job.source_field_presence!.salary_ranges_raw = Object.hasOwn(
        value,
        "compensation",
      )
        ? "removed"
        : "unavailable";
      if (value.compensation === null) job.salary_ranges_raw = [];
    }
    job.source_field_presence!.salary_raw =
      job.source_field_presence!.salary_ranges_raw;
    job.source_metadata = [
      {
        name: "Publication timestamp meaning",
        value: "Last published at source; not guaranteed original publication.",
      },
      {
        name: "Listing eligibility",
        value: value.isListed ?? "Not supplied by public API",
      },
      { name: "Remote indicator", value: value.isRemote ?? null },
    ];
    return job;
  },
};
