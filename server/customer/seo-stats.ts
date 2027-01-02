import { buildJobSlug } from "../../src/shared/customer-completion.ts";
import { newJobMsLeft } from "../../src/shared/new-job.ts";
import { cleanJobTitle, daysAgo } from "../../src/shared/seo-text.ts";
import {
  cataloguePlaceText,
  SEO_PLACES,
  type CatalogueJob,
} from "./seo-catalogue.ts";
import { esc } from "./seo-html.ts";

/**
 * Counts, dates and small pieces of HTML shared by the public pages made from
 * the catalogue (seo-pages.ts, seo-data-pages.ts, company-about.ts). Every
 * number is counted from the jobs; nothing here fills in a missing one.
 */

const DAY = 86_400_000;

export const n = (value: number) => value.toLocaleString("en-US");

export const foundWithin = (jobs: CatalogueJob[], days: number) => {
  const since = Date.now() - days * DAY;
  return jobs.filter((job) => job.first_seen_at.getTime() >= since).length;
};

const dateFormat = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    ...options,
  });
  return () => format.format(new Date()).replace("Sept ", "Sep ");
};
/** "Jan 2027" */
export const monthYear = dateFormat({ month: "short", year: "numeric" });
/** "2 Jan 2027" */
export const shortToday = dateFormat({
  day: "numeric",
  month: "short",
  year: "numeric",
});
/** "2 January 2027" */
export const today = dateFormat({
  day: "numeric",
  month: "long",
  year: "numeric",
});

const indiaRemote = SEO_PLACES.find((place) => place.slug === "remote-india")!;

/** Remote, and the company names India, says worldwide or lists it in India. */
export const openToIndia = (job: CatalogueJob) => indiaRemote.matches(job);
export const inIndia = (job: CatalogueJob) =>
  job.places.some(([code]) => code === "IN");

export const jobPath = (
  job: Pick<CatalogueJob, "id" | "title" | "company_name">,
) => `/jobs/${buildJobSlug(job.title, job.company_name, job.id)}`;

/** One row of a job list: title, company and place, and when it was found. */
export const jobItem = (job: CatalogueJob) =>
  `<li><a href="${esc(jobPath(job))}"><strong>${esc(cleanJobTitle(job.title))}${newJobMsLeft(job.first_seen_at) ? " <b>New</b>" : ""}</strong><span>${esc(`${job.company_name} · ${cataloguePlaceText(job)}`)}</span><time datetime="${job.first_seen_at.toISOString()}">Found ${daysAgo(job.first_seen_at)}</time></a></li>`;

export type CompanyCount = {
  name: string;
  slug: string;
  count: number;
  jobs: CatalogueJob[];
};

/** Companies by how many of these jobs they have, most first. */
export function companiesOf(jobs: CatalogueJob[]): CompanyCount[] {
  const found = new Map<string, CompanyCount>();
  for (const job of jobs) {
    const known = found.get(job.company_slug);
    if (known) {
      known.count += 1;
      known.jobs.push(job);
    } else
      found.set(job.company_slug, {
        name: job.company_name,
        slug: job.company_slug,
        count: 1,
        jobs: [job],
      });
  }
  return [...found.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );
}

export const listNames = (names: string[]) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** "Acme (4), Example (2) and Sample (1)" */
export const companyCounts = (jobs: CatalogueJob[], limit = 5) =>
  listNames(
    companiesOf(jobs)
      .slice(0, limit)
      .map((company) => `${company.name} (${n(company.count)})`),
  );

export type Pay = {
  currency: string;
  count: number;
  low: number;
  middle: number;
  high: number;
};

/** Fewer posts with pay than this say nothing about a role. */
const MIN_PAY_JOBS = 3;

/** Yearly pay per currency, where at least 3 jobs give it; most jobs first. */
export function payOf(jobs: CatalogueJob[]): Pay[] {
  const byCurrency = new Map<string, Array<[number, number]>>();
  for (const job of jobs) {
    const pay = job.salary_ranges.find(
      (item) =>
        item.period === "annual" && item.currency && (item.min ?? item.max),
    );
    if (!pay) continue;
    const low = pay.min ?? pay.max!;
    const high = pay.max ?? pay.min!;
    // Skips typing mistakes such as 120 for 120,000.
    if (low < 5000 || high < low) continue;
    const list = byCurrency.get(pay.currency!) ?? [];
    list.push([low, high]);
    byCurrency.set(pay.currency!, list);
  }
  return [...byCurrency]
    .filter(([, ranges]) => ranges.length >= MIN_PAY_JOBS)
    .map(([currency, ranges]) => {
      const middles = ranges
        .map(([low, high]) => (low + high) / 2)
        .sort((a, b) => a - b);
      const half = middles.length >> 1;
      return {
        currency,
        count: ranges.length,
        low: Math.min(...ranges.map(([low]) => low)),
        middle:
          middles.length % 2
            ? middles[half]
            : (middles[half - 1] + middles[half]) / 2,
        high: Math.max(...ranges.map(([, high]) => high)),
      };
    })
    .sort((a, b) => b.count - a.count);
}

const PERIODS: Record<string, string> = {
  hourly: "an hour",
  daily: "a day",
  weekly: "a week",
  monthly: "a month",
  annual: "a year",
};

/** "USD 120,000 to 150,000 a year" as the company wrote it, or null. */
export function jobPay(job: CatalogueJob): string | null {
  const pay = job.salary_ranges.find(
    (item) =>
      item.currency && PERIODS[item.period ?? ""] && (item.min ?? item.max),
  );
  if (!pay) return null;
  const low = pay.min ?? pay.max!;
  const high = pay.max ?? pay.min!;
  if (high < low || (pay.period === "annual" && low < 5000)) return null;
  const amount = (value: number) =>
    value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return `${pay.currency} ${amount(low)}${high > low ? ` to ${amount(high)}` : ""} ${PERIODS[pay.period!]}`;
}

export const money = (currency: string, value: number) =>
  `${currency} ${n(Math.round(value))}`;

/** A table. Cells are trusted HTML: escape every value first. */
export const tableHtml = (head: string[], rows: string[][]) =>
  `<div class="pg-table"><table><thead><tr>${head.map((cell) => `<th scope="col">${cell}</th>`).join("")}</tr></thead><tbody>${rows
    .map(
      ([first, ...rest]) =>
        `<tr><th scope="row">${first}</th>${rest.map((cell) => `<td>${cell}</td>`).join("")}</tr>`,
    )
    .join("")}</tbody></table></div>`;

/** Four number boxes in a row. */
export const numberBoxes = (items: Array<[string, number]>) =>
  `<dl class="pg-facts pg-row">${items.map(([term, value]) => `<div><dt>${esc(term)}</dt><dd>${n(value)}</dd></div>`).join("")}</dl>`;
