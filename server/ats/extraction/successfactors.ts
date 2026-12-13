import { baseJob, object, string } from "./mapping.ts";
import type { ExtractionAdapter } from "./types.ts";
import { ProviderError } from "../http.ts";
import { publicationTimestamp } from "../../normalization/values.ts";
// Registered career pages also display English dates such as "Dec 10, 2026".
const monthNames = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
function sapPublicationDate(value: unknown) {
  const iso = publicationTimestamp(value);
  if (iso || typeof value !== "string") return iso;
  const printed = value.trim();
  const monthFirst = /^([a-z]+) (\d{1,2}), (\d{4})$/i.exec(printed);
  const dayFirst = /^(\d{1,2})[ -]([a-z]+)[ -](\d{4})$/i.exec(printed);
  const parts = monthFirst ?? dayFirst;
  if (!parts) return null;
  const name = parts[monthFirst ? 1 : 2].toLowerCase();
  const month =
    monthNames.findIndex((m) => m === name || m.slice(0, 3) === name) + 1;
  if (!month) return null;
  const day = parts[monthFirst ? 2 : 1];
  return publicationTimestamp(
    parts[3] +
      "-" +
      String(month).padStart(2, "0") +
      "-" +
      day.padStart(2, "0"),
  );
}

export const successfactors: ExtractionAdapter = {
  identity: (r) => (object(r) ? string(r.id) : null),
  readEnvelope(data, http) {
    if (!object(data) || !Array.isArray(data.rows))
      throw new ProviderError("INVALID_RESPONSE", http);
    return { records: data.rows, warnings: [] };
  },
  nextPage(data, current) {
    if (!object(data) || typeof data.next !== "number") return null;
    const u = new URL(current);
    u.searchParams.set(
      u.pathname === "/search/" ? "startrow" : "pageNumber",
      String(data.next),
    );
    return u.href;
  },
  map(r, board, at) {
    if (
      !object(r) ||
      typeof r.id !== "string" ||
      typeof r.title !== "string" ||
      !r.title.trim()
    )
      return null;
    const job = baseJob(board, r.id, r.title, at, r);
    job.source_job_url = string(r.url);
    job.location_raw = string(r.location);
    job.source_published_at = sapPublicationDate(r.date);
    if (job.source_published_at)
      job.source_field_presence!.source_published_at = "present";
    return job;
  },
};
