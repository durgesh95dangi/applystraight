// SAP Career Site Builder, any employer (provider successfactors_site). The
// admin gives only the careers domain; the list is found by trying, in order:
//   1. /sitemap.xml                       every job page, all countries
//   2. /services/rss/job/                 RSS feed
//   3. /search/?locationsearch=India      HTML list, 25 per page
//   4. /services/recruiting/v1/jobs       JSON search of the newer sites
// The first one that returns jobs is used. Only jobs in India are kept.
//
// robots.txt is read first and obeyed: SAP's own robots.txt closes /services/
// on most sites, and then 2 and 4 are skipped. A 401, 403 or 429 ends the run
// with that error; nothing tries to get around it.
import {
  careerSiteHost,
  type CareerSiteMethod,
  type CareerSiteStats,
} from "../../../src/shared/career-site.ts";
import {
  readJobPage,
  readRss,
  readSitemap,
  siteDate,
  type SiteEntry,
} from "../career-site.ts";
import {
  ProviderError,
  requestPublicJson,
  requestPublicPage,
  type AtsFetch,
} from "../http.ts";
import { placeCountry, slugPlace } from "../place-country.ts";
import { fetchRobots, robotsAllows, type RobotsRules } from "../robots.ts";
import { parseSapPage } from "../sap-search.ts";
import { baseJob, description } from "./mapping.ts";
import type { BoardSource, ExtractedJob, ExtractionResult } from "./types.ts";

export type SiteVerdict = "india" | "elsewhere" | "unknown" | "gone";
/** What earlier runs know about a job of this board. */
export type KnownSiteJob = {
  verdict: SiteVerdict | null;
  lastmod: string | null;
  checked_at: string | null;
  stored: "active" | "closed" | null;
  has_description: boolean;
};
export type SiteCheck = {
  external_job_id: string;
  verdict: SiteVerdict;
  lastmod: string | null;
};

/** One request a second to a site, redirects included. */
export const SITE_PACE_MS = 1000;
const DAY_MS = 86_400_000;
/** A stored job's page is read again after this long: some sites keep filled jobs in the sitemap. */
const RECHECK_DAYS = 14;
/** Kept back from the run's budget for storing what was read. */
const RESERVE_MS = 15000;
const MAX_SEARCH_PAGES = 400;

type Options = {
  timeoutMs?: number;
  maxDurationMs?: number;
  maxDetailRequests?: number;
  paceMs?: number;
  needsDetail?: (job: ExtractedJob) => Promise<boolean>;
  siteKnown?: () => Promise<ReadonlyMap<string, KnownSiteJob>>;
};

/** These mean the site or the network said no: never try another door. */
const stops = new Set([
  "ACCESS_DENIED",
  "PROVIDER_RATE_LIMIT",
  "PROVIDER_ERROR",
  "TIMEOUT",
  "NETWORK_ERROR",
  "UNSAFE_HOST",
]);

function session(board: BoardSource, fetcher: AtsFetch, options: Options) {
  const host = careerSiteHost(board.board_identifier);
  if (!host) throw new Error("Invalid career site domain");
  const origin = "https://" + host,
    deadline = performance.now() + (options.maxDurationMs ?? 120000),
    pace = options.paceMs ?? SITE_PACE_MS;
  const used = { requests: 0, bytes: 0, http: null as number | null };
  let next = 0;
  async function beforeRequest() {
    const wait = next - performance.now();
    if (performance.now() + Math.max(0, wait) >= deadline)
      throw new ProviderError("TIMEOUT", used.http);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    next = performance.now() + pace;
    used.requests++;
  }
  const timeout = (most: number) =>
    Math.max(
      1,
      Math.min(most, options.timeoutMs ?? most, deadline - performance.now()),
    );
  let rules: RobotsRules = [];
  function allowed(path: string) {
    return robotsAllows(rules, new URL(path, origin));
  }
  async function page(path: string, accept: "html" | "xml", maxBytes: number) {
    const url = new URL(path, origin);
    if (!allowed(url.href)) throw new ProviderError("ROBOTS_DISALLOWED", null);
    const response = await requestPublicPage(url.href, fetcher, {
      accept,
      maxBytes,
      // A sitemap of 13,000 jobs is 2.5 MB; job pages are about 200 KB.
      timeoutMs:
        accept === "xml"
          ? Math.max(1, Math.min(20000, deadline - performance.now()))
          : timeout(10000),
      beforeRequest,
    });
    used.http = response.http;
    used.bytes += response.bytes;
    // Another host of the same company is not this board.
    if (new URL(response.url).hostname !== host)
      throw new ProviderError("REDIRECT_BLOCKED", response.http);
    return response;
  }
  async function json(path: string, value: unknown) {
    if (!allowed(path)) throw new ProviderError("ROBOTS_DISALLOWED", null);
    await beforeRequest();
    const response = await requestPublicJson(origin + path, value, fetcher, {
      timeoutMs: timeout(10000),
    });
    used.http = response.http;
    used.bytes += response.bytes;
    return response.data;
  }
  return {
    host,
    origin,
    used,
    page,
    json,
    remaining: () => deadline - performance.now(),
    async start() {
      await beforeRequest();
      rules = await fetchRobots(origin, fetcher, { timeoutMs: timeout(8000) });
    },
  };
}
type Session = ReturnType<typeof session>;

type Listing = {
  method: CareerSiteMethod;
  entries: SiteEntry[];
  /** The whole list was read, so a missing job is really gone. */
  complete: boolean;
  notes: string[];
};

async function fromSitemap(site: Session): Promise<Omit<Listing, "notes">> {
  const base = new URL(site.origin),
    limit = 16 * 1024 * 1024;
  const first = readSitemap(
    (await site.page("/sitemap.xml", "xml", limit)).data,
    base,
  );
  if (first.entries.length || !first.sitemaps.length)
    return { method: "sitemap", entries: first.entries, complete: true };
  // An index: one file per language or part. English first; the files of one
  // language are read together, others only when English has no jobs.
  const english = first.sitemaps.filter((loc) =>
    /(?:\/|_|-|=)en(?:[-_][a-z]{2})?(?:\/|\.|_|-|$)/i.test(loc),
  );
  const files = (english.length ? english : first.sitemaps).slice(0, 10),
    entries = new Map<string, SiteEntry>();
  for (const file of files)
    for (const entry of readSitemap(
      (await site.page(file, "xml", limit)).data,
      base,
    ).entries)
      entries.set(entry.id, entry);
  return {
    method: "sitemap",
    entries: [...entries.values()],
    complete: files.length === (english.length || first.sitemaps.length),
  };
}

async function fromRss(site: Session): Promise<Omit<Listing, "notes">> {
  const response = await site.page(
    "/services/rss/job/?locale=en_US&keywords=",
    "xml",
    16 * 1024 * 1024,
  );
  // A feed may hold only the latest jobs and does not say so.
  return {
    method: "rss",
    entries: readRss(response.data, new URL(site.origin)),
    complete: false,
  };
}

type Row = {
  id: string;
  title: string;
  url: string;
  location: string | null;
  date: unknown;
};
/** Both searches: page after page until the end, the time runs out or a page repeats. */
async function paged(
  site: Session,
  method: "search" | "json",
  read: (offset: number) => Promise<{ rows: Row[]; next: number | null }>,
): Promise<Omit<Listing, "notes">> {
  const entries = new Map<string, SiteEntry>();
  let offset: number | null = 0,
    pages = 0;
  while (offset !== null && pages < MAX_SEARCH_PAGES) {
    // Half of the run is for the list, the rest for job pages.
    if (pages && site.remaining() < RESERVE_MS * 2) break;
    const page: { rows: Row[]; next: number | null } = await read(offset);
    const before = entries.size;
    for (const row of page.rows) {
      const id = method === "json" ? "req-" + row.id : row.id;
      entries.set(id, {
        id,
        url: row.url,
        slug: new URL(row.url).pathname.split("/").filter(Boolean).at(-2) ?? "",
        lastmod: null,
        title: row.title,
        location: row.location || null,
        date: siteDate(typeof row.date === "string" ? row.date : null),
      });
    }
    pages++;
    if (page.rows.length && entries.size === before) break;
    offset = page.next;
  }
  return {
    method,
    entries: [...entries.values()],
    complete: offset === null,
  };
}
function parsed<T>(read: () => T, http: number | null): T {
  try {
    return read();
  } catch {
    throw new ProviderError("INVALID_RESPONSE", http);
  }
}
const fromSearch = (site: Session) =>
  paged(site, "search", async (offset) => {
    const path =
      "/search/?q=&locationsearch=India" +
      (offset ? "&startrow=" + offset : "");
    const response = await site.page(path, "html", 4 * 1024 * 1024);
    return parsed(
      () =>
        parseSapPage(response.data, new URL(path, site.origin), true, offset),
      response.http,
    );
  });
const fromJson = (site: Session) =>
  paged(site, "json", async (offset) => {
    const path = "/services/recruiting/v1/jobs";
    const data = await site.json(path, {
      locale: "en_US",
      pageNumber: offset,
      sortBy: "",
      keywords: "",
      location: "India",
      facetFilters: {},
      brand: "",
      skills: [],
      categoryId: 0,
      alertId: "",
      rcmCandidateId: "",
    });
    return parsed(
      () =>
        parseSapPage(
          JSON.stringify(data),
          new URL(path, site.origin),
          false,
          offset,
        ),
      200,
    );
  });

/** The first way of listing that returns jobs. */
async function findList(
  site: Session,
  known: ReadonlyMap<string, KnownSiteJob>,
): Promise<Listing> {
  await site.start();
  const notes: string[] = [];
  // Requisition numbers ("req-") and link numbers name the same job
  // differently. A board keeps the kind it started with, so a bad day of the
  // sitemap cannot store every job twice.
  const kind = known.size
    ? [...known.keys()].some((id) => id.startsWith("req-"))
      ? "req"
      : "link"
    : null;
  let robots = false,
    last: ProviderError | null = null;
  for (const [name, read] of [
    ["sitemap", fromSitemap],
    ["RSS feed", fromRss],
    ["search page", fromSearch],
    ["JSON search", fromJson],
  ] as const) {
    try {
      const list = await read(site);
      const usable = list.entries.filter(
        (entry) => !kind || entry.id.startsWith("req-") === (kind === "req"),
      );
      if (usable.length)
        return {
          ...list,
          entries: usable,
          complete: list.complete && usable.length === list.entries.length,
          notes,
        };
      notes.push(`The ${name} returned no jobs.`);
    } catch (error) {
      if (!(error instanceof ProviderError) || stops.has(error.code))
        throw error;
      last = error;
      if (error.code === "ROBOTS_DISALLOWED") {
        robots = true;
        notes.push(`The ${name} was skipped: robots.txt does not allow it.`);
      } else notes.push(`The ${name} was not usable (${error.code}).`);
    }
  }
  throw robots
    ? new ProviderError("ROBOTS_DISALLOWED", null)
    : (last ?? new ProviderError("INVALID_RESPONSE", site.used.http));
}

/** Country from the list itself; null means the job page has to say. */
function listedPlace(entry: SiteEntry) {
  const slug = slugPlace(entry.slug),
    listed = entry.location ? placeCountry(entry.location) : null;
  return {
    country: listed ?? slug.country,
    title: entry.title ?? slug.title,
    location: entry.location ?? (slug.city ? slug.city + ", India" : "India"),
  };
}

function siteJob(
  board: BoardSource,
  entry: SiteEntry,
  at: string,
  title: string,
  location: string | null,
  date: string | null,
) {
  const job = baseJob(board, entry.id, title.slice(0, 500), at, {
    id: entry.id,
    url: entry.url,
    lastmod: entry.lastmod,
  });
  job.source_job_url = job.apply_url = entry.url;
  job.source_field_presence!.source_job_url =
    job.source_field_presence!.apply_url = "present";
  job.location_raw = location;
  job.source_published_at = date;
  if (date) job.source_field_presence!.source_published_at = "present";
  return job;
}

export async function extractCareerSite(
  board: BoardSource,
  fetcher: AtsFetch = fetch,
  options: Options = {},
): Promise<ExtractionResult> {
  const timer = performance.now(),
    at = new Date().toISOString(),
    site = session(board, fetcher, options),
    maxPages = options.maxDetailRequests ?? 600;
  const result: ExtractionResult = {
    extraction_id: crypto.randomUUID(),
    board_id: board.id,
    company_id: board.company_id,
    source_provider: board.provider,
    started_at: at,
    completed_at: "",
    duration_ms: 0,
    http_status: null,
    status: "failed",
    snapshot_complete: false,
    received: null,
    extracted: 0,
    skipped: 0,
    excluded_records: 0,
    eligible_records: 0,
    duplicate_source_records: 0,
    warning_count: 0,
    warnings: [],
    error: null,
    jobs: [],
    observed_ids: [],
    identity_complete: true,
    request_count: 0,
    response_bytes: 0,
    retrieval_ms: 0,
    validation_ms: 0,
    mapping_ms: 0,
  };
  const fail = (error: ProviderError) => {
    result.error = {
      code: error.code,
      message: error.message,
      retry_after_ms: error.retryAfterMs,
    };
  };
  try {
    const known =
      (await options.siteKnown?.()) ?? new Map<string, KnownSiteJob>();
    const list = await findList(site, known);
    // Newest first: link numbers only go up, so new jobs never wait behind a backlog.
    const order = (entry: SiteEntry) => Number(entry.id.replace(/^req-/, ""));
    list.entries.sort((a, b) => order(b) - order(a));
    result.received = list.entries.length;
    result.warnings.push(...list.notes);
    const stats: CareerSiteStats = {
      method: list.method,
      listed: list.entries.length,
      india_from_list: 0,
      other_country_from_list: 0,
      no_place_in_list: 0,
      pages_read: 0,
      india_from_page: 0,
      other_country_from_page: 0,
      unknown_from_page: 0,
      gone: 0,
      waiting: 0,
    };
    const checks: SiteCheck[] = [];
    result.site = { stats, checks, listed_ids: list.entries.map((e) => e.id) };

    const inIndia: SiteEntry[] = [],
      unplaced: SiteEntry[] = [],
      again: SiteEntry[] = [];
    const stale = (job: KnownSiteJob, days: number) =>
      !job.checked_at ||
      Date.now() - Date.parse(job.checked_at) > days * DAY_MS;
    for (const entry of list.entries) {
      const country = listedPlace(entry).country,
        before = known.get(entry.id);
      if (country === "IN") stats.india_from_list++;
      else if (country) stats.other_country_from_list++;
      else stats.no_place_in_list++;
      const changed =
        !!entry.lastmod &&
        !!before?.checked_at &&
        (!before.lastmod || entry.lastmod > before.lastmod);
      // A page that said "filled" counts as missing until its page changes.
      if (before?.verdict === "gone" && !changed) continue;
      result.observed_ids.push(entry.id);
      if (before?.stored) {
        // Stored jobs are only observed. Their page is read again when it
        // changed, when the description is missing, or now and then.
        const reopened = before.stored === "closed" && stale(before, 1),
          bare =
            before.stored === "active" &&
            !before.has_description &&
            !before.verdict;
        if (reopened || bare) inIndia.push(entry);
        else if (
          before.stored === "active" &&
          (changed || (before.checked_at && stale(before, RECHECK_DAYS)))
        )
          again.push(entry);
      } else if (
        before?.verdict &&
        !changed &&
        !(before.verdict === "unknown" && stale(before, RECHECK_DAYS))
      )
        continue;
      else if (country === "IN") inIndia.push(entry);
      else if (!country) unplaced.push(entry);
    }
    result.excluded_records = stats.other_country_from_list;

    let blocked = false,
      failures = 0;
    const budgetLeft = () =>
      !blocked &&
      stats.pages_read < maxPages &&
      site.remaining() >
        Math.min(RESERVE_MS, (options.maxDurationMs ?? 120000) / 4);
    for (const [index, entry] of [
      ...inIndia,
      ...unplaced,
      ...again,
    ].entries()) {
      if (!budgetLeft()) {
        stats.waiting = inIndia.length + unplaced.length + again.length - index;
        break;
      }
      const listed = listedPlace(entry),
        before = known.get(entry.id);
      const draft = siteJob(
        board,
        entry,
        at,
        listed.title,
        listed.country === "IN" ? listed.location : null,
        entry.date,
      );
      // A page is read only for a job that can be stored (its title matches a
      // role). Others are listed from the link when it says India.
      if (
        !before?.stored &&
        options.needsDetail &&
        !(await options.needsDetail(draft))
      ) {
        if (listed.country === "IN") result.jobs.push(draft);
        continue;
      }
      let page: ReturnType<typeof readJobPage>;
      try {
        stats.pages_read++;
        const response = await site.page(entry.url, "html", 2 * 1024 * 1024),
          url = new URL(response.url);
        // Older sites send a filled job's link to the home or search page.
        failures = 0;
        page = /\/job\//.test(url.pathname)
          ? readJobPage(response.data, url)
          : { state: "gone" };
      } catch (error) {
        if (!(error instanceof ProviderError)) throw error;
        if (error.code === "NOT_FOUND") page = { state: "gone" };
        else {
          failures++;
          const refused = [
            "ACCESS_DENIED",
            "PROVIDER_RATE_LIMIT",
            "UNSAFE_HOST",
          ];
          if (
            site.remaining() > 0 &&
            (refused.includes(error.code) ||
              (stops.has(error.code) && failures >= 3))
          ) {
            // Refused, or down three times in a row: stop asking and report it.
            blocked = true;
            fail(error);
          }
          stats.waiting++;
          continue;
        }
      }
      const check = (verdict: SiteVerdict) =>
        checks.push({
          external_job_id: entry.id,
          verdict,
          lastmod: entry.lastmod,
        });
      if (page.state === "gone") {
        stats.gone++;
        check("gone");
        result.observed_ids = result.observed_ids.filter(
          (id) => id !== entry.id,
        );
        continue;
      }
      const countries = page.state === "open" ? page.countries : [];
      const country = countries.includes("IN")
        ? "IN"
        : (countries[0] ?? listed.country);
      if (page.state === "unreadable" || !country) {
        // Not stored without knowing the country; a stored job stays as it is.
        stats.unknown_from_page++;
        check("unknown");
        continue;
      }
      if (country !== "IN") {
        stats.other_country_from_page++;
        check("elsewhere");
        continue;
      }
      stats.india_from_page++;
      check("india");
      const job = siteJob(
        board,
        entry,
        at,
        page.title ?? listed.title,
        page.places.join("; ") || draft.location_raw,
        page.date ?? entry.date,
      );
      // The country is known here, so "Pune, MH, IN" is not held as unclear.
      job.structured_locations = page.places.map((written) => {
        const match = page.address.find(
          (row) =>
            [row.city, row.region].filter(Boolean).join(", ") ===
            written.split(",").slice(0, -1).join(",").trim(),
        );
        const parts = written.split(",").map((part) => part.trim());
        const code = placeCountry(written)!;
        return {
          original_location: written,
          city: match?.city ?? (parts.length > 1 ? parts[0] : null),
          state_or_region: match?.region ?? null,
          country: code,
          country_code: code,
        };
      });
      description(job, page.description);
      result.jobs.push(job);
    }
    result.eligible_records = result.jobs.length;
    if (stats.waiting)
      result.warnings.push(
        `${stats.waiting} jobs wait for the next runs (one page a second, newest first).`,
      );
    result.snapshot_complete = list.complete && !result.error;
    result.status = result.error
      ? "partial"
      : list.complete
        ? "success"
        : "partial";
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
    fail(error);
    result.status = result.jobs.length ? "partial" : "failed";
    result.snapshot_complete = false;
  }
  result.http_status = site.used.http;
  result.request_count = site.used.requests;
  result.response_bytes = site.used.bytes;
  result.extracted = result.jobs.length;
  result.completed_at = new Date().toISOString();
  result.duration_ms = Math.round(performance.now() - timer);
  return result;
}

/** Connection test: finds the list, counts it, and shows three jobs in India. */
export async function testCareerSite(
  board: BoardSource,
  fetcher: AtsFetch,
  options: { timeoutMs?: number; paceMs?: number } = {},
) {
  const site = session(board, fetcher, { ...options, maxDurationMs: 40000 }),
    list = await findList(site, new Map());
  const india = list.entries.filter(
    (entry) => listedPlace(entry).country === "IN",
  );
  return {
    http: site.used.http,
    count: list.entries.length,
    preview: india.slice(0, 3).map((entry) => {
      const { title, location } = listedPlace(entry);
      return {
        id: entry.id,
        title,
        location,
        url: entry.url,
        posted_at: entry.date,
      };
    }),
  };
}
