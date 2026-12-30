import type { Provider } from "../../src/shared/ats.ts";
import { NEW_JOB_MAX_AGE_DAYS } from "../../src/shared/jobs-discovery.ts";

/**
 * How much of a board one scheduled scan reads (30 Dec 2026, Durga: "scrape
 * less and still get the jobs posted in the last 24 hours"). Per provider:
 *
 *  - etag: one request holds the whole list, and the provider answers
 *    "304 Not Modified" when nothing changed since our last clean read.
 *  - date_filter: ask only for jobs released since the last scan.
 *  - newest_first: stop at the first page that holds only known or old jobs.
 *    The engine checks the order itself and reads on when it isn't sorted.
 *  - everything else sends its whole list in one request: read it, and open
 *    job pages only for new ids.
 *
 * A date filter or an early stop never sees that a job is gone, so each board
 * still gets a full list (ids, no job pages) every FULL_LIST_HOURS.
 */
export const FULL_LIST_HOURS = 72;
/** A job already missing once is looked for again after this long. */
export const CONFIRM_MISSING_HOURS = 20;
/** The filter reaches back this far before the last scan (late postings). */
const FILTER_OVERLAP_HOURS = 48;
/** Up to one page, a full list costs the same single request as the filter. */
const SMALL_LIST = 100;
/** Raise it when a mapping changes, so stored ETags stop skipping boards. */
export const EXTRACTION_REVISION = 1;

const etagProviders: ReadonlySet<Provider> = new Set<Provider>([
  "greenhouse",
  "ashby",
  "teamtailor",
]);
const filterProviders: ReadonlySet<Provider> = new Set<Provider>([
  "smartrecruiters",
]);
const newestFirstProviders: ReadonlySet<Provider> = new Set<Provider>([
  "workday",
  "successfactors",
  "json_api",
  "html_page",
]);

export type ScanPlan = {
  mode: "etag" | "date_filter" | "newest_first" | "full";
  etag: string | null;
  releasedAfter: string | null;
  /** New jobs posted longer ago than this are not added. */
  maxNewJobAgeDays: number;
};

const HOUR = 3_600_000;
const time = (value: Date | string | null | undefined) => {
  const at = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(at) ? at : null;
};

export function planScan(input: {
  provider: Provider;
  now: number;
  /** False for Sync Now and first scans: an administrator gets a full read. */
  scheduled: boolean;
  lastFetchOkAt: Date | string | null;
  /** The last time the whole list was read, also when it had warnings. */
  lastFullReadAt: Date | string | null;
  openListings: number;
  /** Active jobs missing from the last full list, not yet confirmed closed. */
  missingPending: boolean;
  /** A paged list is being read across runs: carry on with it. */
  resuming: boolean;
  storedEtag: { etag: string | null; state_key: string } | null;
  stateKey: string;
}): ScanPlan {
  const fullRead = time(input.lastFullReadAt),
    fetched = time(input.lastFetchOkAt),
    hoursSince = (at: number | null) =>
      at === null ? Infinity : (input.now - at) / HOUR;
  // Two days, or longer when the last full list is older than that, so jobs
  // posted while a board was failing or only partly read are not lost.
  const maxNewJobAgeDays = Math.min(
    30,
    Math.max(
      NEW_JOB_MAX_AGE_DAYS,
      fullRead === null ? 0 : hoursSince(fullRead) / 24 + 1,
    ),
  );
  const plan: ScanPlan = {
    mode: "full",
    etag: null,
    releasedAfter: null,
    maxNewJobAgeDays,
  };
  if (
    !input.scheduled ||
    input.resuming ||
    hoursSince(fullRead) >= FULL_LIST_HOURS
  )
    return plan;
  if (etagProviders.has(input.provider)) {
    const stored = input.storedEtag;
    return stored?.etag && stored.state_key === input.stateKey
      ? { ...plan, mode: "etag", etag: stored.etag }
      : plan;
  }
  if (input.missingPending && hoursSince(fullRead) >= CONFIRM_MISSING_HOURS)
    return plan;
  if (
    filterProviders.has(input.provider) &&
    input.openListings > SMALL_LIST &&
    fetched !== null
  )
    return {
      ...plan,
      mode: "date_filter",
      releasedAfter: new Date(
        fetched - FILTER_OVERLAP_HOURS * HOUR,
      ).toISOString(),
    };
  if (newestFirstProviders.has(input.provider))
    return { ...plan, mode: "newest_first" };
  return plan;
}
