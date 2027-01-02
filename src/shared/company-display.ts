import { decodeHTML } from "entities";
import { detectBoard } from "./ats.ts";

/**
 * Company text shown to customers (Dec 14 site review). Some company rows were
 * filled from scraped page titles and meta descriptions, so they can hold HTML
 * codes ("23,000&#x2B; people"), a page title instead of a name
 * ("careers.scalearmy.com", "Redirecting to www.airbnb.co.in") or a website
 * matched by name only (ALTEN -> altenew.com). These helpers clean that up at
 * import and again when a page is built, so old rows display correctly too.
 */

/** Decode HTML codes and fold line breaks and repeated spaces. */
export function cleanCompanyText(value: string | null | undefined): string {
  if (typeof value !== "string") return "";
  return decodeHTML(decodeHTML(value))
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const HOST_LIKE = /^(?:https?:\/\/)?(?:[a-z0-9-]+\.){2,}[a-z]{2,}(?:\/\S*)?$/i;
const PAGE_TITLE =
  /^(?:redirecting\b|just a moment|access denied|attention required|404\b|page not found|careers? (?:at|with|page|team)\b|jobs? (?:at|with)\b|home\s*[•|·\-–])/i;
// "Careers at KKR", "Jobs with Acme", "Home • Juul Labs" -> the name inside.
const TITLE_WRAPPER =
  /^(?:(?:careers?|jobs?)\s+(?:at|with|@)\s+|home\s*[•|·\-–]\s*)(.+)$/i;

/** A name that is really a web address or a page title, not a company name. */
export function isNotACompanyName(name: string): boolean {
  const clean = cleanCompanyText(name);
  if (!clean) return true;
  if (PAGE_TITLE.test(clean)) return true;
  if (/^https?:\/\//i.test(clean)) return true;
  // careers.scalearmy.com, jobs.example.co.uk. Brand names such as
  // "Alarm.com" or "bunny.net" have one dot and stay as they are.
  return HOST_LIKE.test(clean) && !/\s/.test(clean);
}

function titleCaseLabel(label: string): string {
  return label
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** The first label of a domain: "scalearmy.com" -> "scalearmy". */
export function domainLabel(domain: string | null | undefined): string {
  const host = (domain ?? "")
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/:?#].*$/, "")
    .replace(/^(?:www|careers|jobs|apply|boards)\./, "");
  return host.split(".")[0] ?? "";
}

// "Elastic: The search database for AI" -> "Elastic". A short name, then a
// slogan of three words or more; "MAGIC: THE GATHERING" stays.
const SLOGAN = /^((?:[^\s:]+\s){0,2}[^\s:]+): \S+(?:\s\S+){2,}$/;

/** Always a company name, never a web address. */
export function companyDisplayName(
  name: string | null | undefined,
  websiteDomain: string | null | undefined,
): string {
  const clean = cleanCompanyText(name);
  if (clean && !isNotACompanyName(clean))
    return SLOGAN.exec(clean)?.[1] ?? clean;
  const inner = clean.match(TITLE_WRAPPER)?.[1]?.trim();
  if (inner && !isNotACompanyName(inner)) return inner;
  const fromHost = clean.match(/(?:[a-z0-9-]+\.)+[a-z]{2,}/i)?.[0];
  const label = domainLabel(fromHost ?? websiteDomain);
  return label ? titleCaseLabel(label) : clean || "Company";
}

/** Description text, or null when it is empty or only a web address. */
export function companyDisplayDescription(
  description: string | null | undefined,
  websiteDomain?: string | null,
): string | null {
  const clean = cleanCompanyText(description);
  if (!clean) return null;
  const bare = clean
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/$/, "");
  if (websiteDomain && bare === websiteDomain.toLowerCase()) return null;
  if (/^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?$/i.test(bare)) return null;
  return clean;
}

// Hosts that serve other companies' job pages (ATS and job boards). A careers
// page here says nothing about the company's own website.
const JOB_BOARD_HOSTS = [
  "greenhouse.io",
  "lever.co",
  "ashbyhq.com",
  "smartrecruiters.com",
  "workable.com",
  "myworkdayjobs.com",
  "myworkdaysite.com",
  "workday.com",
  "teamtailor.com",
  "recruitee.com",
  "bamboohr.com",
  "rippling.com",
  "ripplingats.com",
  "gem.com",
  "successfactors.com",
  "successfactors.eu",
  "sapsf.com",
  "sapsf.eu",
  "oraclecloud.com",
  "taleo.net",
  "icims.com",
  "jobvite.com",
  "personio.de",
  "personio.com",
  "breezy.hr",
  "pinpointhq.com",
  "applytojob.com",
  "jazzhr.com",
  "adp.com",
  "ultipro.com",
  "ukg.com",
  "paylocity.com",
  "dayforcehcm.com",
  "csod.com",
  "avature.net",
  "eightfold.ai",
  "phenompeople.com",
  "comeet.com",
  "comeet.co",
  "hibob.com",
  "dover.com",
  "welcometothejungle.com",
  "join.com",
  "factorialhr.com",
  "homerun.co",
  "polymer.co",
  "wellfound.com",
  "linkedin.com",
  "indeed.com",
  "workatastartup.com",
  "ycombinator.com",
  "freshteam.com",
  "zohorecruit.com",
  "zohorecruit.in",
  "zohorecruit.eu",
  "manatal.com",
  "keka.com",
  "darwinbox.in",
  "darwinbox.com",
  "trakstar.com",
  "notion.site",
  "careers-page.com",
  "jobs.net",
  "hirebridge.com",
  "paycomonline.net",
  "paycor.com",
  "governmentjobs.com",
  "silkroad.com",
  "recruitingbypaycor.com",
];

/** True for an ATS or job-board host (jobs.lever.co, apply.workable.com…). */
export function isJobBoardHost(host: string): boolean {
  const h = host.toLowerCase();
  return JOB_BOARD_HOSTS.some((d) => h === d || h.endsWith(`.${d}`));
}

function hostOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** Last two labels (three for co.uk-style endings): careers.x.com -> x.com. */
export function registrableDomain(host: string): string {
  const parts = host
    .toLowerCase()
    .replace(/^www\./, "")
    .split(".");
  if (parts.length <= 2) return parts.join(".");
  const secondLevel = parts[parts.length - 2];
  const take =
    parts[parts.length - 1].length === 2 &&
    /^(?:co|com|org|net|gov|ac|edu)$/.test(secondLevel)
      ? 3
      : 2;
  return parts.slice(-take).join(".");
}

/**
 * The company's website, taken from its careers page domain instead of a name
 * match:
 * - careers page on the company's own site -> that site.
 * - careers page on an ATS (Greenhouse, SmartRecruiters…) -> the stored
 *   website only when its name equals the ATS board name (honeycomb ->
 *   honeycomb.io); otherwise none, because it was matched by name only.
 */
export function companyWebsite(
  websiteUrl: string | null | undefined,
  careersUrl: string | null | undefined,
): string | null {
  const websiteHost = hostOf(websiteUrl);
  const careersHost = hostOf(careersUrl);
  if (!careersHost) return websiteHost ? (websiteUrl as string) : null;
  const detection = careersUrl ? detectBoard(careersUrl) : null;
  const onAts =
    detection?.status === "supported" || isJobBoardHost(careersHost);
  if (!onAts) {
    const site = registrableDomain(careersHost);
    if (websiteHost && registrableDomain(websiteHost) === site)
      return websiteUrl as string;
    return `https://${site}/`;
  }
  if (!websiteHost) return null;
  const board =
    detection?.status === "supported" ? detection.config.board_identifier : "";
  const rawToken = (board || careersUrl!.split("/").filter(Boolean).pop() || "")
    .split("/")[0]
    .toLowerCase();
  const token = rawToken.split(".")[0].replace(/[^a-z0-9]/g, "");
  const tokenWhole = rawToken.replace(/[^a-z0-9]/g, "");
  const label = domainLabel(websiteHost).replace(/[^a-z0-9]/g, "");
  const whole = registrableDomain(websiteHost).replace(/[^a-z0-9]/g, "");
  return token &&
    label &&
    (token === label || tokenWhole === whole || token === whole)
    ? (websiteUrl as string)
    : null;
}
