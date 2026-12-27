/**
 * Our own short summary of a job, shown above the company's full text. Shared
 * by the server HTML (server/customer/seo.ts) and the job page, so both say
 * the same. Every line comes from the job's fields or from what its text says;
 * when the company doesn't say, the line says that.
 */
import type { CustomerJobDetail } from "./customer-completion.ts";
import { cleanJobTitle, daysAgo } from "./seo-text.ts";

export type VisaAnswer = "yes" | "no" | "mentioned" | "unsaid";

/** Sentences about working permission, not "Visa card" or "event sponsor". */
const VISA_TOPIC = [
  /\b(visas?|immigration|h-?1b|work permits?|work authori[sz]ation|employment)\b[^.]{0,60}\bsponsor/i,
  /\bsponsor(s|ed|ing|ship)?\b[^.]{0,60}\b(visas?|immigration|h-?1b|work permits?|work authori[sz]ation|employment authori[sz]ation)\b/i,
  /\b(without|require|requires|requiring|need|needs|needing)\b[^.]{0,40}\bsponsorship\b/i,
  /\bsponsorship\b[^.]{0,40}\b(to work|for this (role|position|job))\b/i,
  /\b(provide|provides|offer|offers|support|supports)\b[^.]{0,40}\b(work permits?|visas?|sponsorship)\b/i,
  /\b(work|working|student) visas?\b/i,
  /\b(your|the) visa\b/i,
  /\bvisa (process|support|requirements?|applications?|assistance)\b/i,
];
/** Other kinds of sponsor: a licence, a project, a sports deal. */
const NOT_VISA =
  /\bexport (control|licen[cs]e|law)|\b(executive|event|brand|project|c-suite) sponsor|\bsponsorship (rights|programs?|deals?)\b/i;
const VISA_NO =
  /\b(not|unable|unavailable|cannot|can't|won't|don't|doesn't|isn't|aren't|no|without|never|neither|nor)\b/i;
/** "for some roles", "case by case": neither a yes nor a no. */
const VISA_DEPENDS =
  /\?|\b(may|might|could|case[- ]by[- ]case|depend(s|ing)?|some|certain|every|all|guarantee[ds]?|unless|except|exceptional|if|whether|(?<!not )eligible (applicants?|candidates?)|only|limited|where possible)\b/i;
const VISA_YES = [
  /\b(we|company|team)\b[^.]{0,40}\b(can|do|will|offer|offers|provide|provides|support|supports|able to|happy to)\b[^.]{0,40}\bsponsor/i,
  /\bwe sponsor\b/i,
  /\b(visa|immigration|work permit)\b[^.]{0,30}\bsponsorship\b[^.]{0,20}\b(available|offered|provided|possible|included)\b/i,
  /\b(offer|offers|offering|provide|provides|providing)\b[^.]{0,30}\b(visa|immigration|work permit)\b[^.]{0,20}\bsponsorship\b/i,
];

/**
 * What the job's text says about visa sponsorship. Careful on purpose: a yes
 * or a no only when a sentence says it plainly and no other one disagrees.
 */
export function visaAnswer(text: string | null | undefined): VisaAnswer {
  if (!text) return "unsaid";
  const sentences = text
    .replace(/[’‘]/g, "'")
    .replace(/\bU\.\s?S\.(\s?A\.)?/g, "US")
    .replace(/\bU\.\s?K\./g, "UK")
    .replace(/\be\.g\./gi, "eg")
    .split(/(?<=[.!?])\s+|[\n;•]+/);
  let yes = false;
  let no = false;
  let depends = false;
  let mentioned = false;
  for (const sentence of sentences) {
    if (
      NOT_VISA.test(sentence) ||
      !VISA_TOPIC.some((topic) => topic.test(sentence))
    )
      continue;
    mentioned = true;
    if (VISA_DEPENDS.test(sentence)) depends = true;
    else if (VISA_NO.test(sentence)) no = true;
    else if (VISA_YES.some((says) => says.test(sentence))) yes = true;
  }
  if (no && !yes) return "no";
  // "We sponsor visas, but not for every role" is not a yes.
  if (yes && !no && !depends) return "yes";
  return mentioned ? "mentioned" : "unsaid";
}

const VISA_TEXT: Record<VisaAnswer, string> = {
  yes: "Sponsorship is offered, going by the company’s text",
  no: "No sponsorship, going by the company’s text",
  mentioned:
    "The company’s text talks about it. Read that part before you apply",
  unsaid: "We found nothing about visas in the company’s text",
};

const PAY_PERIOD: Record<string, string> = {
  hourly: " an hour",
  daily: " a day",
  weekly: " a week",
  monthly: " a month",
  annual: " a year",
};

function payText(ranges: CustomerJobDetail["salary_ranges"]): string {
  const texts = ranges
    .filter((item) => item.min != null || item.max != null)
    .map((item) => {
      const amounts = [...new Set([item.min, item.max])]
        .filter((value) => value != null)
        .map((value) =>
          Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 }),
        );
      return `${item.currency ? `${item.currency} ` : ""}${amounts.join(" to ")}${PAY_PERIOD[item.period] ?? ""}${item.location ? ` (${item.location})` : ""}`;
    });
  return [...new Set(texts)].join(", ") || "The company doesn’t say";
}

const joinNames = (names: string[]) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
/** "people in the United States", but "people in Spain". */
const WITH_THE = ["AE", "CZ", "DO", "GB", "NL", "PH", "US"];
function countryName(code: string): string {
  try {
    const name = regionNames.of(code.toUpperCase()) ?? code;
    return WITH_THE.includes(code.toUpperCase()) ? `the ${name}` : name;
  } catch {
    return code;
  }
}

/** Where people work, and for remote jobs where they may live. */
function whereText(job: CustomerJobDetail): string {
  const names = [
    ...new Set(
      job.locations
        .map(
          (place) =>
            [place.city, place.country].filter(Boolean).join(", ") ||
            place.original_location,
        )
        .filter(Boolean),
    ),
  ];
  // Some jobs list 40 offices.
  const places =
    names.length > 4
      ? `${names.slice(0, 3).join("; ")} and ${names.length - 3} more places`
      : names.join("; ");
  if (job.workplace_type === "hybrid")
    return places ? `Hybrid: ${places}` : "Hybrid";
  if (job.workplace_type === "onsite")
    return places ? `On site: ${places}` : "On site";
  if (job.workplace_type !== "remote")
    return places || "The company doesn’t say";
  if (job.remote_eligibility === "worldwide") return "Remote, from any country";
  const allowed =
    job.remote_eligibility === "country_restricted"
      ? job.remote_eligible_countries.map(countryName)
      : job.remote_eligibility === "region_restricted"
        ? job.remote_eligible_regions
        : [];
  if (allowed.length)
    return `Remote, only for people in ${
      allowed.length > 6
        ? `${allowed.slice(0, 5).join(", ")} and ${allowed.length - 5} more places`
        : joinNames(allowed)
    }`;
  return places
    ? `Remote. The company lists ${places}`
    : "Remote. The company doesn’t say from which countries";
}

const LEVELS: Record<string, string> = {
  internship: "Internship",
  entry: "Entry level",
  junior: "Junior",
  mid: "Mid level",
  senior: "Senior",
  staff: "Staff",
  lead: "Lead",
  principal: "Principal",
  manager: "Manager",
  director: "Director",
  executive: "Executive",
};

const day = (date: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(date));

/** The company's own end date has passed, though the job is still listed. */
export const deadlinePassed = (
  job: Pick<CustomerJobDetail, "application_deadline">,
  now = Date.now(),
) => !!job.application_deadline && Date.parse(job.application_deadline) <= now;

export type JobSummaryRow = { term: string; value: string };

export function jobSummary(job: CustomerJobDetail): JobSummaryRow[] {
  const rows: JobSummaryRow[] = [
    { term: "Pay", value: payText(job.salary_ranges) },
    { term: "Where", value: whereText(job) },
    { term: "Visa", value: VISA_TEXT[visaAnswer(job.description_text)] },
    {
      term: "Level",
      value: LEVELS[job.seniority_level] ?? "The company doesn’t say",
    },
  ];
  if (job.source_published_at)
    rows.push({ term: "Posted", value: day(job.source_published_at) });
  rows.push({
    term: "Freshness",
    value: `We found it ${daysAgo(job.discovered_at)} and last saw it on the company’s careers page ${daysAgo(job.last_checked_at)}`,
  });
  if (job.application_deadline)
    rows.push({
      term: "Apply by",
      value: `${day(job.application_deadline)}${deadlinePassed(job) ? ". This date has passed, but the job is still on the careers page" : ""}`,
    });
  return rows;
}

const OPENINGS: Record<string, string> = {
  full_time: "a full time opening",
  part_time: "a part time opening",
  contract: "a contract opening",
  temporary: "a temporary opening",
  internship: "an internship opening",
};

/**
 * All that guests and Free accounts read about a job: about two lines, from
 * the facts that stay open to them (server/customer/premium-access.ts).
 */
export function jobTeaser(job: CustomerJobDetail): string {
  const where = whereText(job);
  return `${job.company_name} has ${OPENINGS[job.employment_type] ?? "an opening"} for ${cleanJobTitle(job.title)}. ${
    where.startsWith("The company")
      ? `We found it ${daysAgo(job.discovered_at)} on its careers page`
      : where
  }.`;
}

/**
 * The locked part of the job page. The same list on every job, so it never
 * says that this company gives its pay or a last day.
 */
export const LOCKED_TITLE = "Full job details";
export const LOCKED_INTRO = "These come with the free trial and Premium:";
export const LOCKED_DETAILS = [
  "The full job description",
  "Pay, when the company gives it",
  "Skills the company asks for",
  "What the company says about visas",
  "Posted date and last day to apply",
  "Links to the original job and the company’s site",
];
export const originalLinkText = (company: string) =>
  `See the original on ${company}’s site`;
export const FULL_DESCRIPTION_LABEL = "Read full description";
