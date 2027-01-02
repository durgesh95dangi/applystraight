/**
 * Titles and descriptions for public pages, shared by the server HTML
 * (server/customer/seo.ts) and the app screens, so both always say the same.
 */
import { longDate } from "./page-dates.ts";
import { FREE_TRIAL_ON, TRIAL_OFFER } from "./paywall.ts";
import { PREMIUM_OFFER_TEXT } from "./premium-plans.ts";

type JobText = {
  title: string;
  company_name: string;
  workplace_type: string;
  remote_label: string | null;
  locations: Array<{
    city: string | null;
    state_or_region?: string | null;
    country: string | null;
    original_location?: string | null;
  }>;
  discovered_at: string;
};

export const PRICING_DESCRIPTION = FREE_TRIAL_ON
  ? `See every job with its full details. ${TRIAL_OFFER}. After that, Premium gives you the apply links, for ${PREMIUM_OFFER_TEXT}.`
  : `Looking through jobs is free. Premium gives you the full details and apply link of every job, for ${PREMIUM_OFFER_TEXT}.`;

/**
 * The guides, comparisons and blog posts, by their own headings. Linked from
 * the footer of every public page; marketing-site/index.html has the same ones
 * and tests/seo-pages.spec.ts fails when they differ.
 */
export const GUIDE_LINKS: ReadonlyArray<readonly [string, string]> = [
  [
    "/blog/remote-design-jobs-open-to-india",
    "Remote design jobs you can get from India",
  ],
  [
    "/guides/companies-hiring-remotely-from-india",
    "Companies hiring remotely from India",
  ],
  ["/guides/design-jobs-today", "How many design jobs were posted today?"],
  ["/guides/remote-jobs-with-salary", "Remote jobs that show the pay"],
  ["/guides/designer-salary", "What designer jobs pay in 2027"],
  [
    "/guides/why-am-i-not-seeing-enough-jobs",
    "Why you’re not seeing enough jobs",
  ],
  [
    "/guides/best-job-sites-for-designers",
    "Best job sites for designers in 2027",
  ],
  [
    "/guides/find-jobs-before-linkedin",
    "How to find jobs before they hit LinkedIn",
  ],
  ["/alternatives/hiring-cafe", "ApplyStraight vs Hiring Cafe"],
  ["/alternatives/wellfound", "ApplyStraight vs Wellfound"],
  ["/alternatives/remjobs", "ApplyStraight vs RemJobs"],
];

/**
 * Role pages linked from the footer of every public page. Only pages that had
 * plenty of jobs when added: design jobs in Bengaluru or open to India were
 * nearly empty (Dec 23 test), tech jobs there are not (2 Jan 2027).
 */
export const POPULAR_SEARCHES: ReadonlyArray<readonly [string, string]> = [
  ["/jobs/tech/remote", "Remote tech jobs"],
  ["/jobs/tech/india", "Tech jobs in India"],
  ["/jobs/tech/bengaluru", "Tech jobs in Bengaluru"],
  ["/jobs/tech/remote-india", "Remote tech jobs open to India"],
  ["/jobs/software-engineer/remote", "Remote software engineer jobs"],
  ["/jobs/software-engineer/india", "Software engineer jobs in India"],
  ["/jobs/design", "Design jobs"],
  ["/jobs/product-designer", "Product designer jobs"],
  ["/jobs/product-designer/remote", "Remote product designer jobs"],
  ["/jobs/product-designer/remote-us", "Product designer jobs, remote US"],
  [
    "/jobs/product-designer/remote-europe",
    "Product designer jobs, remote Europe",
  ],
  ["/jobs/product-designer/london", "Product designer jobs in London"],
  ["/jobs/product-designer/new-york", "Product designer jobs in New York"],
  [
    "/jobs/product-designer/san-francisco",
    "Product designer jobs in San Francisco",
  ],
  [
    "/jobs/senior-product-designer/remote",
    "Senior product designer jobs, remote",
  ],
  ["/jobs/ux-designer", "UX designer jobs"],
  ["/jobs/ui-designer", "UI designer jobs"],
  ["/jobs/ux-researcher", "UX researcher jobs"],
  ["/jobs/design-lead", "Design lead jobs"],
  ["/jobs/software-engineer", "Software engineer jobs"],
  ["/jobs/frontend-developer", "Frontend developer jobs"],
  ["/jobs/backend-developer", "Backend developer jobs"],
  ["/jobs/full-stack-developer", "Full stack developer jobs"],
  ["/jobs/product-manager", "Product manager jobs"],
  ["/jobs/data-engineer", "Data engineer jobs"],
  ["/jobs/data-scientist", "Data scientist jobs"],
  ["/jobs/ai-engineer", "AI engineer jobs"],
  ["/jobs/data-analyst", "Data analyst jobs"],
  ["/jobs/security-engineer", "Security engineer jobs"],
  ["/jobs/engineering-manager", "Engineering manager jobs"],
];

/** "Product Designer (REQ-1234)" -> "Product Designer". */
export function cleanJobTitle(title: string): string {
  const code = String.raw`(?:job\s*)?(?:req(?:uisition)?|jr|ref|id|r)?[\s#:_-]*\d[\d_-]{2,}`;
  const cleaned = title
    .replace(new RegExp(String.raw`\s*[([]\s*${code}\s*[)\]]`, "gi"), "")
    .replace(new RegExp(String.raw`\s+[-–|]\s*${code}\s*$`, "i"), "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || title.trim();
}

/** "today", "1 day ago", "12 days ago". */
export function daysAgo(date: string | Date, now = Date.now()): string {
  const days = Math.max(
    0,
    Math.floor((now - new Date(date).getTime()) / 86_400_000),
  );
  if (days === 0) return "today";
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

/** "Remote, United States", "London, United Kingdom", or "". */
export function jobPlaceText(
  job: Pick<JobText, "workplace_type" | "remote_label" | "locations">,
): string {
  if (job.workplace_type === "remote") {
    const label = job.remote_label ?? "Remote";
    return /not given|restricted$/i.test(label) ? "Remote" : label;
  }
  const first = job.locations[0];
  if (!first) return "";
  return (
    [...new Set([first.city, first.country])].filter(Boolean).join(", ") ||
    first.original_location ||
    ""
  );
}

export function cutText(text: string, max = 155): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean
    .slice(0, max - 1)
    .replace(/\s+\S*$/, "")
    .replace(/[\s,.;:]+$/, "")}…`;
}

export function jobPageTitle(title: string, company: string): string {
  const clean = cleanJobTitle(title);
  return company ? `${clean} at ${company}` : clean;
}

/** "Barcelona (hybrid)" -> "Barcelona"; "" for an address or a long list. */
function placeName(raw: string | null | undefined): string {
  const parts = (raw ?? "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(remote|hybrid|on-?site)\b/gi, " ")
    .split(",")
    .map((part) =>
      part
        .replace(/\s+/g, " ")
        .replace(/^[\s\-–—|/:;]+|[\s\-–—|/:;]+$/g, "")
        .replace(/^United States of America$/, "United States"),
    )
    .filter(Boolean);
  const name = [...new Set(parts)].join(", ");
  return name.length > 30 || /\d{3}|\d-\d|\d.*,|,.*\d/.test(name) ? "" : name;
}

const words = (text: string) =>
  ` ${text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

type JobPlaces = Pick<
  JobText,
  "title" | "company_name" | "workplace_type" | "remote_label" | "locations"
>;

/**
 * Where the job is, short enough for a page title: "London", "London and
 * Paris", "London and 3 more places", "Remote, United States". Companies post
 * one opening per city with the same text, so without it those pages look the
 * same. Says nothing that the title already says.
 */
export function jobTitlePlace(job: JobPlaces): string {
  const title = words(job.title);
  const company = words(job.company_name);
  const said = (name: string) =>
    title.includes(words(name)) || company.endsWith(words(name));
  // "Region" is no city, and "Poland - Cracow" is Cracow.
  const cityOf = (place: JobText["locations"][number]) =>
    /\bregion\b/i.test(place.city ?? "")
      ? ""
      : placeName(
          place.country && place.city?.startsWith(`${place.country} - `)
            ? place.city.slice(place.country.length + 3)
            : place.city,
        );
  const withCity = new Set(
    job.locations.filter(cityOf).map((place) => place.country),
  );
  const names = new Map<string, string>();
  for (const place of job.locations) {
    const city = cityOf(place);
    // "United Kingdom and London" is London.
    if (!city && place.country && withCity.has(place.country)) continue;
    const name =
      city || placeName(place.country) || placeName(place.original_location);
    if (name && !names.has(words(name))) names.set(words(name), name);
  }
  // A place the title doesn't have yet goes first.
  const places = [...names.values()].sort(
    (a, b) => Number(said(a)) - Number(said(b)),
  );
  if (job.workplace_type === "remote") {
    const label = jobPlaceText(job)
      .replace(/^Remote,?\s*/i, "")
      .replaceAll("United States of America", "United States")
      .replace(/ \(\+(\d+)\)$/, " and $1 more");
    const text = [said("Remote") ? "" : "Remote", said(label) ? "" : label]
      .filter(Boolean)
      .join(", ");
    // Some companies post a remote job once per city: "Remote, India (Pune)".
    const [only] = job.locations;
    if (job.locations.length !== 1) return text;
    const raw = only.original_location ?? "";
    const listed =
      cityOf(only) ||
      (/remote| - /i.test(raw) ? "" : placeName(raw.split(",")[0]));
    if (
      listed.length < 4 ||
      said(listed) ||
      words(label).includes(words(listed))
    )
      return text;
    return text ? `${text} (${listed})` : listed;
  }
  if (!places.length) return "";
  if (places.length === 1) return said(places[0]) ? "" : places[0];
  if (places.length === 2)
    return places.every(said) ? "" : places.join(" and ");
  return `${places[0]} and ${places.length - 1} more places`;
}

/** The title of a job's own page. Lists and links use jobPageTitle. */
export function jobDocumentTitle(job: JobPlaces): string {
  const place = jobTitlePlace(job);
  return `${jobPageTitle(job.title, job.company_name)}${place ? `, ${place}` : ""}`;
}

export const EXPLORE_DESCRIPTION =
  "Search and filter tech and design jobs from company careers pages, newest first.";
export const COMPANIES_DESCRIPTION = "Companies with jobs on ApplyStraight.";

/**
 * Company pages ("AcuityMD jobs"). With fewer open jobs than this the page
 * works, but search engines are asked to leave it out. One is enough (Durga,
 * 28 Dec 2026: every public page in search engines; it was 3).
 */
export const MIN_INDEXED_COMPANY_JOBS = 1;

export const companyPageTitle = (company: string) => `${company} jobs`;
export const companyJobsHref = (slug: string) => `/companies/${slug}`;

const openJobs = (jobs: number) =>
  `${jobs.toLocaleString("en-US")} open ${jobs === 1 ? "job" : "jobs"}`;

/** The browser tab and search result of a company page. */
export const companyDocumentTitle = (company: string, jobs: number) =>
  jobs
    ? `${company} careers: ${openJobs(jobs)}`
    : `${companyPageTitle(company)}`;

/** The first line of a company page. */
export function companyLead(
  company: string,
  jobs: number,
  newestFoundAt?: string | null,
): string {
  if (!jobs)
    return `We found no open tech or design jobs on ${company}’s careers page today. New ones show up here as soon as we find them.`;
  return `As of ${longDate(new Date().toISOString().slice(0, 10))}, ${company} has ${openJobs(jobs)} in tech and design, read straight from its careers page.${newestFoundAt ? ` The newest was found ${daysAgo(newestFoundAt)}.` : ""}`;
}

export const companyPageDescription = (company: string, jobs: number) =>
  cutText(
    jobs
      ? `${openJobs(jobs)} at ${company}, straight from its careers page. Newest first, updated every day. You apply on the company’s site.`
      : companyLead(company, 0),
  );

export function jobPageDescription(job: JobText): string {
  return cutText(
    `${jobDocumentTitle(job)}. Found ${daysAgo(job.discovered_at)} on ${job.company_name}’s careers page. Apply on their site.`,
  );
}
