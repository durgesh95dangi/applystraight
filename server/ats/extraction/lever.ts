import { leverPageSize } from "../../../src/shared/ats.ts";
import { ProviderError } from "../http.ts";
import type { ExtractionAdapter } from "./types.ts";
import {
  baseJob,
  description,
  escape,
  field,
  link,
  object,
  salaryRange,
  string,
  token,
} from "./mapping.ts";
export const lever: ExtractionAdapter = {
  identity: (value) =>
    object(value) && token(value.id) ? (value.id as string) : null,
  pagination: { pageSize: leverPageSize },
  readEnvelope(value, http) {
    if (!Array.isArray(value))
      throw new ProviderError("INVALID_RESPONSE", http);
    return { records: value, warnings: [] };
  },
  map(value, board, at) {
    if (
      !object(value) ||
      !token(value.id) ||
      typeof value.text !== "string" ||
      !value.text.trim()
    )
      return null;
    const job = baseJob(board, value.id as string, value.text, at, value),
      categories = object(value.categories) ? value.categories : {};
    if (value.categories != null && !object(value.categories))
      job.extraction_warnings.push("Invalid categories.");
    // Lever createdAt (epoch ms) is when the posting was created. It is used only as a
    // staleness filter for new jobs, never as an edit or indexing date.
    if (
      typeof value.createdAt === "number" &&
      Number.isSafeInteger(value.createdAt) &&
      value.createdAt > Date.UTC(2000, 0, 1) &&
      value.createdAt <= Date.now() + 86_400_000
    ) {
      job.source_published_at = new Date(value.createdAt).toISOString();
      job.source_field_presence!.source_published_at = "present";
    } else if (value.createdAt != null)
      job.source_field_presence!.source_published_at = "invalid";
    job.location_raw = field(job, "location_raw", categories, "location") as
      string | null;
    const locations = field(
      job,
      "locations_raw",
      categories,
      "allLocations",
      (v) =>
        Array.isArray(v) && v.every((item) => typeof item === "string")
          ? v
          : null,
    ) as string[] | null;
    if (locations) job.locations_raw = [...new Set(locations)];
    const department = field(
      job,
      "source_departments",
      categories,
      "department",
    ) as string | null;
    job.source_departments = department
      ? [{ name: department }]
      : department === null
        ? null
        : [];
    const team = field(job, "teams_raw", categories, "team") as string | null;
    if (team !== null) job.teams_raw = team ? [team] : [];
    job.employment_type_raw = field(
      job,
      "employment_type_raw",
      categories,
      "commitment",
    ) as string | null;
    job.workplace_type_raw = field(
      job,
      "workplace_type_raw",
      value,
      "workplaceType",
    ) as string | null;
    link(job, "source_job_url", value, "hostedUrl");
    link(job, "apply_url", value, "applyUrl");
    const parts: string[] = [];
    const source = value;
    let invalid = false;
    function section(htmlKey: string, plainKey: string) {
      if (
        (source[htmlKey] != null && typeof source[htmlKey] !== "string") ||
        (source[plainKey] != null && typeof source[plainKey] !== "string")
      ) {
        job.extraction_warnings.push(
          "Invalid description section " + htmlKey + ".",
        );
        invalid = true;
      }
      return (
        string(source[htmlKey]) ||
        (typeof source[plainKey] === "string"
          ? "<p>" + escape(source[plainKey] as string) + "</p>"
          : "")
      );
    }
    const combined = section("description", "descriptionPlain");
    if (combined) parts.push(combined);
    else
      for (const part of [
        section("opening", "openingPlain"),
        section("descriptionBody", "descriptionBodyPlain"),
      ])
        if (part && !parts.includes(part)) parts.push(part);
    if (value.lists != null) {
      if (!Array.isArray(value.lists)) {
        invalid = true;
        job.extraction_warnings.push("Invalid description lists.");
      } else
        for (const item of value.lists) {
          if (
            !object(item) ||
            typeof item.content !== "string" ||
            typeof item.text !== "string"
          ) {
            invalid = true;
            job.extraction_warnings.push("Invalid description list section.");
            continue;
          }
          parts.push("<h3>" + escape(item.text) + "</h3>" + item.content);
        }
    }
    for (const part of [
      section("additional", "additionalPlain"),
      section("salaryDescription", "salaryDescriptionPlain"),
    ])
      if (part && !parts.includes(part)) parts.push(part);
    description(job, parts.length ? parts.join("\n") : null);
    const descriptionFields = [
      "description",
      "descriptionPlain",
      "opening",
      "openingPlain",
      "descriptionBody",
      "descriptionBodyPlain",
      "lists",
      "additional",
      "additionalPlain",
      "salaryDescription",
      "salaryDescriptionPlain",
    ];
    job.source_field_presence!.description_html = invalid
      ? "invalid"
      : descriptionFields.some((key) => Object.hasOwn(value, key))
        ? parts.length
          ? "present"
          : "removed"
        : "unavailable";
    job.source_field_presence!.description_text =
      job.source_field_presence!.description_html;
    if (Object.hasOwn(value, "salaryRange")) {
      if (value.salaryRange === null) {
        job.salary_ranges_raw = [];
        job.source_field_presence!.salary_ranges_raw = "removed";
      } else if (object(value.salaryRange)) {
        const range = salaryRange(job, value.salaryRange, {
          min: "min",
          max: "max",
          currency: "currency",
          period: "interval",
        });
        job.salary_ranges_raw = range ? [range] : [];
        job.salary_raw = range ? JSON.stringify(value.salaryRange) : null;
        job.source_field_presence!.salary_ranges_raw = range
          ? "present"
          : value.salaryRange.min == null && value.salaryRange.max == null
            ? "removed"
            : "invalid";
      } else {
        job.source_field_presence!.salary_ranges_raw = "invalid";
        job.extraction_warnings.push("Invalid salaryRange.");
      }
    } else job.source_field_presence!.salary_ranges_raw = "unavailable";
    job.source_field_presence!.salary_raw =
      job.source_field_presence!.salary_ranges_raw;
    if (typeof value.country === "string" && job.location_raw)
      job.structured_locations = [
        {
          original_location: job.location_raw,
          city: null,
          state_or_region: null,
          country: value.country,
        },
      ];
    if (Object.hasOwn(value, "country") && value.country === null) {
      job.structured_locations = [];
      job.source_field_presence!.structured_locations = "removed";
    }
    job.source_metadata = [
      {
        name: "Timestamp policy",
        value:
          "Public Lever posting dates are not documented; source dates remain unknown.",
      },
    ];
    return job;
  },
};
