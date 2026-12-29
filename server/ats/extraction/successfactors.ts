import { DomUtils, parseDocument } from "htmlparser2";
import { baseJob, description, object, string } from "./mapping.ts";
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
    // The job's own page is where a candidate applies (its "Apply now" button),
    // as for Workday. 29 Dec 2026: these jobs were held for no apply link.
    job.source_job_url = job.apply_url = string(r.url);
    if (job.apply_url)
      job.source_field_presence!.source_job_url =
        job.source_field_presence!.apply_url = "present";
    job.location_raw = string(r.location);
    job.source_published_at = sapPublicationDate(r.date);
    if (job.source_published_at)
      job.source_field_presence!.source_published_at = "present";
    return job;
  },
  // The search page has no description; the job page has it as schema.org
  // microdata (itemprop="description") on every SAP career site we use.
  jobPage(job, page) {
    const doc = parseDocument(page);
    const posting = DomUtils.findOne(
      (el) => /(?:^|\/)JobPosting$/.test(el.attribs.itemtype ?? ""),
      doc.children,
    );
    const node = DomUtils.findOne(
      (el) => el.attribs.itemprop === "description",
      posting ? posting.children : doc.children,
    );
    const next = {
      ...job,
      source_field_presence: { ...job.source_field_presence },
    };
    description(next, node ? DomUtils.getInnerHTML(node) : null);
    return next.description_text ? next : job;
  },
};
