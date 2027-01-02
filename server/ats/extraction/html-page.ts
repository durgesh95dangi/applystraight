// HTML page (custom): one adapter for careers pages that list jobs in their
// HTML. Reads schema.org JobPosting data (JSON-LD, ItemList and @graph
// included) or the board's CSS selectors. No headless browser: plain HTML only.
import { DomUtils, parseDocument } from "htmlparser2";
import type { AnyNode, Document, Element } from "domhandler";
import {
  boardConfig,
  providers,
  requireHtmlPageConfig,
} from "../../../src/shared/ats.ts";
import {
  htmlPageIndex,
  htmlPageUrl,
  type HtmlDateFormat,
  type HtmlPageConfig,
} from "../../../src/shared/html-page.ts";
import { selectAll, selectOne } from "../css-select.ts";
import { ProviderError, sameSite } from "../http.ts";
import {
  publicationTimestamp,
  validateUrl,
} from "../../normalization/values.ts";
import { baseJob, description, object } from "./mapping.ts";
import type { BoardSource, ExtractedJob, ExtractionAdapter } from "./types.ts";

export type HtmlRecord = {
  id: string | null;
  title: string;
  url: string | null;
  location: string | null;
  department: string | null;
  /** Posting date as found (JSON-LD datePosted or the date selector text). */
  posted: string | null;
  source: "jsonld" | "selectors";
  /** The JobPosting object, when the list page had one. */
  posting?: Record<string, unknown>;
};

const settingsCache = new WeakMap<BoardSource, HtmlPageConfig>();
function settings(board: BoardSource) {
  let config = settingsCache.get(board);
  if (!config) {
    config = requireHtmlPageConfig(boardConfig(board));
    settingsCache.set(board, config);
  }
  return config;
}

const clean = (value: string | null | undefined) => {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, 500) : null;
};
const textOf = (node: AnyNode | null) =>
  node ? clean(DomUtils.textContent(node)) : null;

// Parsed list pages, keyed by the HTML text (readEnvelope and nextPage get the
// same string for one page).
let lastPage: { html: string; document: Document } | null = null;
function parse(html: string) {
  if (lastPage?.html !== html)
    lastPage = { html, document: parseDocument(html) };
  return lastPage.document;
}

/** Known ATS job hosts: links there are kept even off the employer's domain. */
function atsHost(hostname: string) {
  return Object.values(providers).some((provider) =>
    provider.domains.some(
      (domain) => hostname === domain || hostname.endsWith("." + domain),
    ),
  );
}
function allowedLink(raw: string | null | undefined, page: URL, list: URL) {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim(), page);
  } catch {
    return null;
  }
  url.hash = "";
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (!sameSite(url.hostname, list.hostname) && !atsHost(url.hostname))
    return null;
  return validateUrl(url.href);
}

/** Every JobPosting (and ListItem link) in the page's JSON-LD blocks. */
export function jsonLdPostings(document: Document | AnyNode[]) {
  const scripts = DomUtils.findAll(
    (el) =>
      el.name === "script" &&
      el.attribs.type?.trim().toLowerCase() === "application/ld+json",
    Array.isArray(document) ? document : document.children,
  );
  const postings: Record<string, unknown>[] = [],
    links: { url: string; name: string | null }[] = [];
  for (const script of scripts) {
    let root: unknown;
    try {
      root = JSON.parse(DomUtils.textContent(script));
    } catch {
      continue;
    }
    const pending: unknown[] = [root];
    for (let n = 0; pending.length && n < 20000; n++) {
      const value = pending.pop();
      if (Array.isArray(value)) {
        for (let i = value.length - 1; i >= 0; i--) pending.push(value[i]);
        continue;
      }
      if (!object(value)) continue;
      const types = [value["@type"]].flat();
      if (types.includes("JobPosting")) {
        postings.push(value);
        continue;
      }
      if (
        types.includes("ListItem") &&
        !object(value.item) &&
        typeof value.url === "string"
      )
        links.push({
          url: value.url,
          name: typeof value.name === "string" ? value.name : null,
        });
      for (const key of ["@graph", "itemListElement", "item", "mainEntity"])
        if (value[key] !== undefined) pending.push(value[key]);
    }
  }
  return { postings, links };
}

function postingLocation(posting: Record<string, unknown>) {
  const places = [posting.jobLocation].flat().filter(object);
  const parts = places
    .map((place) => {
      const address = object(place.address) ? place.address : place;
      const country = object(address.addressCountry)
        ? address.addressCountry.name
        : address.addressCountry;
      return [address.addressLocality, address.addressRegion, country]
        .filter(
          (part): part is string => typeof part === "string" && !!part.trim(),
        )
        .join(", ");
    })
    .filter(Boolean);
  if (!parts.length && posting.jobLocationType === "TELECOMMUTE")
    return "Remote";
  return clean(parts.join(" | "));
}

function idFrom(
  config: HtmlPageConfig,
  link: string | null,
  element?: Element,
) {
  let id: string | null = null;
  if (config.id_from === "attribute")
    id = element?.attribs[config.id_attribute!] ?? null;
  else if (link) {
    const url = new URL(link);
    if (config.id_from === "url_regex") {
      const match = new RegExp(config.id_regex!).exec(url.href);
      id = match?.[1] ?? null;
    } else {
      const segments = url.pathname.split("/").filter(Boolean);
      const last = segments.at(-1) ?? "";
      try {
        id = decodeURIComponent(last);
      } catch {
        id = last;
      }
      // /jobs/123/apply or /jobs/123/ -> 123
      if (/^(apply|details?|view)$/i.test(id) && segments.length > 1)
        id = decodeURIComponent(segments.at(-2)!);
    }
  }
  id = id?.trim() ?? null;
  return id && id.length <= 200 ? id : null;
}

const months = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
function day(year: number, month: number, date: number) {
  const value = new Date(Date.UTC(year, month - 1, date));
  return value.getUTCFullYear() === year &&
    value.getUTCMonth() === month - 1 &&
    value.getUTCDate() === date
    ? value.toISOString()
    : null;
}
/** A posting date in the board's format, as an ISO timestamp, or null. */
export function parseHtmlDate(
  raw: string | null,
  format: HtmlDateFormat | undefined,
  now: number,
): string | null {
  const text = clean(raw)?.toLowerCase();
  if (!text) return null;
  if (!format || format === "iso") {
    const iso = /\d{4}-\d{2}-\d{2}(?:t[\d:.]+(?:z|[+-]\d{2}:\d{2})?)?/i.exec(
      text,
    )?.[0];
    return iso
      ? publicationTimestamp(iso.length === 10 ? iso : iso.toUpperCase())
      : null;
  }
  if (format === "relative") {
    const start = new Date(now);
    start.setUTCHours(0, 0, 0, 0);
    const minus = (days: number) =>
      new Date(start.getTime() - days * 86400000).toISOString();
    if (/\b(today|just posted|just now)\b/.test(text)) return minus(0);
    if (/\byesterday\b/.test(text)) return minus(1);
    const match = /(\d+)\s*\+?\s*(minute|hour|day|week|month)s?\s+ago/.exec(
      text,
    );
    if (!match) return null;
    const n = Number(match[1]),
      plus = /\d+\s*\+/.test(text) ? 1 : 0;
    const unit = { minute: 0, hour: 0, day: 1, week: 7, month: 30 }[
      match[2] as "day"
    ];
    return minus(unit * n + plus);
  }
  if (format === "dd/mm/yyyy" || format === "mm/dd/yyyy") {
    const match = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(text);
    if (!match) return null;
    const [a, b] = [Number(match[1]), Number(match[2])];
    return format === "dd/mm/yyyy"
      ? day(Number(match[3]), b, a)
      : day(Number(match[3]), a, b);
  }
  const match =
    /(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})/.exec(text);
  const month = match ? months.indexOf(match[2]) + 1 : 0;
  return match && month ? day(Number(match[3]), month, Number(match[1])) : null;
}

/** Reads the jobs on one list page. */
export function readHtmlList(html: string, board: BoardSource, pageUrl?: URL) {
  const config = settings(board),
    list = new URL(config.list_url),
    page = pageUrl ?? list,
    document = parse(html),
    records: HtmlRecord[] = [],
    warnings: string[] = [];
  if (config.mode !== "selectors") {
    const { postings, links } = jsonLdPostings(document);
    for (const posting of postings) {
      const title =
        typeof posting.title === "string" ? clean(posting.title) : null;
      if (!title) continue;
      const url = allowedLink(
        typeof posting.url === "string"
          ? posting.url
          : typeof posting.sameAs === "string"
            ? posting.sameAs
            : null,
        page,
        list,
      );
      const identifier = object(posting.identifier)
        ? posting.identifier.value
        : posting.identifier;
      const id =
        idFrom(config, url) ??
        (typeof identifier === "string" || typeof identifier === "number"
          ? String(identifier).slice(0, 200)
          : null);
      records.push({
        id,
        title,
        url,
        location: postingLocation(posting),
        department: null,
        posted:
          typeof posting.datePosted === "string" ? posting.datePosted : null,
        source: "jsonld",
        posting,
      });
    }
    // ItemList entries that only link to job pages.
    if (!records.length)
      for (const item of links) {
        const url = allowedLink(item.url, page, list),
          title = clean(item.name);
        if (url && title)
          records.push({
            id: idFrom(config, url),
            title,
            url,
            location: null,
            department: null,
            posted: null,
            source: "jsonld",
          });
      }
    if (records.length || config.mode === "jsonld")
      return { records, warnings };
  }
  const s = config.selectors;
  if (!s) return { records, warnings };
  for (const item of selectAll(s.item, document, 2000)) {
    const titleNode =
      selectOne(s.title, item) ?? (item.name === "a" ? item : null);
    const linkNode =
      selectOne(s.link, item) ?? (item.name === "a" ? item : null);
    const title = textOf(titleNode);
    if (!title) continue;
    const url = allowedLink(linkNode?.attribs.href, page, list);
    // Links off the employer's site (and not on a known ATS) are dropped.
    if (linkNode?.attribs.href && !url) continue;
    records.push({
      id: idFrom(config, url, item),
      title,
      url,
      location: s.location ? textOf(selectOne(s.location, item)) : null,
      department: s.department ? textOf(selectOne(s.department, item)) : null,
      posted: s.date
        ? (selectOne(s.date, item)?.attribs.datetime ??
          textOf(selectOne(s.date, item)))
        : null,
      source: "selectors",
    });
  }
  return { records, warnings };
}

function salary(posting: Record<string, unknown>) {
  const base = object(posting.baseSalary) ? posting.baseSalary : null;
  if (!base) return null;
  const value = object(base.value) ? base.value : null,
    currency = typeof base.currency === "string" ? base.currency : "";
  const min = value?.minValue ?? value?.value,
    max = value?.maxValue ?? value?.value,
    unit = typeof value?.unitText === "string" ? value.unitText : "";
  if (typeof min !== "number" && typeof max !== "number") return null;
  return [
    currency,
    [min, max].filter((v) => typeof v === "number").join("-"),
    unit,
  ]
    .filter(Boolean)
    .join(" ");
}

function applyPosting(
  job: ExtractedJob,
  posting: Record<string, unknown>,
  now: number,
) {
  if (typeof posting.description === "string" && posting.description.trim())
    description(job, posting.description);
  if (!job.source_published_at) {
    const posted = publicationTimestamp(posting.datePosted);
    if (posted && Date.parse(posted) <= now + 86400000) {
      job.source_published_at = posted;
      job.source_field_presence!.source_published_at = "present";
    }
  }
  const type = [posting.employmentType]
    .flat()
    .filter((v) => typeof v === "string");
  if (type.length && !job.employment_type_raw)
    job.employment_type_raw = type.join(", ");
  if (!job.location_raw) job.location_raw = postingLocation(posting);
  if (posting.jobLocationType === "TELECOMMUTE")
    job.workplace_type_raw = "remote";
  const pay = salary(posting);
  if (pay) job.salary_raw = pay;
}

export const htmlPage: ExtractionAdapter = {
  format: "html",
  identity: (record) => (record as HtmlRecord).id,
  newestFirst: (board) => settings(board).sort === "newest_first",
  readEnvelope(value, http, board, pageUrl) {
    if (typeof value !== "string")
      throw new ProviderError("INVALID_HTML", http);
    return readHtmlList(value, board, pageUrl);
  },
  nextPage(value, current, board) {
    const config = settings(board),
      p = config.pagination;
    if (p.type === "none" || typeof value !== "string") return null;
    const { records } = readHtmlList(value, board, current);
    if (!records.length) return null;
    if (p.type === "next_link") {
      const node = selectOne(p.next_link_selector!, parse(value));
      const next = allowedLink(
        node?.attribs.href,
        current,
        new URL(config.list_url),
      );
      return next && next !== current.href ? next : null;
    }
    const index = htmlPageIndex(config, current);
    return index === null ? null : htmlPageUrl(config, index + 1);
  },
  detail: {
    url(job, board) {
      const config = settings(board);
      if (!config.detail?.enabled || !job.source_job_url) return null;
      const url = new URL(job.source_job_url);
      return sameSite(url.hostname, new URL(config.list_url).hostname)
        ? url.href
        : null;
    },
    apply(job, html, board) {
      const config = settings(board),
        document = parseDocument(html),
        now = Date.now();
      if (config.detail?.use_jsonld !== false) {
        const { postings } = jsonLdPostings(document);
        const posting =
          postings.find(
            (p) =>
              typeof p.title === "string" &&
              clean(p.title) === clean(job.title),
          ) ?? (postings.length === 1 ? postings[0] : undefined);
        if (posting) applyPosting(job, posting, now);
      }
      if (!job.description_html && config.detail?.description_selector) {
        const node = selectOne(config.detail.description_selector, document);
        if (node) description(job, DomUtils.getInnerHTML(node));
      }
      return job;
    },
  },
  map(record, board, extractedAt) {
    const config = settings(board),
      r = record as HtmlRecord;
    if (!r.id || !r.title) return null;
    const job = baseJob(board, r.id, r.title, extractedAt, {
      ...r,
      posting: undefined,
    } as unknown as Record<string, unknown>);
    job.location_raw = r.location;
    if (r.department) job.source_departments = [{ name: r.department }];
    job.source_job_url = r.url;
    job.apply_url = r.url;
    job.source_field_presence!.source_job_url = r.url
      ? "present"
      : "unavailable";
    job.source_field_presence!.apply_url = r.url ? "present" : "unavailable";
    const now = Date.parse(extractedAt);
    const posted =
      r.source === "jsonld"
        ? publicationTimestamp(r.posted)
        : parseHtmlDate(r.posted, config.date_format, now);
    if (posted && Date.parse(posted) <= now + 86400000) {
      job.source_published_at = posted;
      job.source_field_presence!.source_published_at = "present";
    } else if (r.posted) {
      job.source_field_presence!.source_published_at = "invalid";
      job.extraction_warnings.push("Unreadable posting date.");
    }
    description(job, null);
    if (r.posting) applyPosting(job, r.posting, now);
    return job;
  },
};
