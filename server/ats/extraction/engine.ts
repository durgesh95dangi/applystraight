import {
  apiEndpoint,
  boardConfig,
  providers,
  type Provider,
} from "../../../src/shared/ats.ts";
import { jobPageUrl, detailPostingDate } from "../job-page.ts";
import {
  requestJobPage,
  ProviderError,
  requestAtsJson,
  requestPublicPage,
  type AtsFetch,
} from "../http.ts";
import { fetchRobots, robotsAllows, type RobotsRules } from "../robots.ts";
import { newJobWindow } from "../../jobs/admission.ts";

export type ListingContext = {
  /** True on a board's first sync: unseen jobs use BASELINE_MAX_AGE_DAYS. */
  baseline: boolean;
  /** public.job_listings rows for the board, keyed by external job ID. */
  listings: ReadonlyMap<
    string,
    {
      is_baseline: boolean;
      role_ids: readonly string[];
      first_seen_at?: Date | string | null;
      source_published_at?: string | null;
      /** Read before and not stored because of its place. */
      place_skipped?: boolean;
    }
  >;
  enabledRoleIds: ReadonlySet<string>;
  /** A title with a clear tech word, or marked tech: never skipped for its role. */
  isTechTitle?: (title: string | null | undefined) => boolean;
};
import { greenhouse } from "./greenhouse.ts";
import { lever } from "./lever.ts";
import { ashby } from "./ashby.ts";
import { workable } from "./workable.ts";
import { teamtailor } from "./teamtailor.ts";
import { smartrecruiters } from "./smartrecruiters.ts";
import { recruitee } from "./recruitee.ts";
import { bamboohr } from "./bamboohr.ts";
import type {
  ExtractedJob,
  DetailFetchResult,
  ExtractionAdapter,
  BoardSource,
  ExtractionResult,
} from "./types.ts";
import { oracle } from "./oracle.ts";
import { successfactors } from "./successfactors.ts";
import { extractCareerSite, type KnownSiteJob } from "./successfactors-site.ts";
import { workday } from "./workday.ts";
import { rippling } from "./rippling.ts";
import { gem } from "./gem.ts";
import { applyJsonApiDetail, jsonApi } from "./json-api.ts";
import {
  jsonApiDetailUrl,
  type JsonApiConfig,
} from "../../../src/shared/json-api.ts";
import { htmlPage } from "./html-page.ts";
// SAP Career Site boards have their own run (successfactors-site.ts).
export const adapters: Record<
  Exclude<Provider, "successfactors_site">,
  ExtractionAdapter
> = {
  oracle,
  successfactors,
  greenhouse,
  lever,
  ashby,
  workable,
  teamtailor,
  smartrecruiters,
  recruitee,
  bamboohr,
  workday,
  rippling,
  gem,
  json_api: jsonApi,
  html_page: htmlPage,
};
// Per-provider run budget for scheduled runs, in one place. Workday lists 20
// jobs per request and needs one detail request per new job, with a polite
// pause, so it gets more time and more detail requests than the 60 s default.
// The board-sync queue expires a task after 180 s (fetch plus storing the
// jobs), so the fetch gets 120 s; a cursor carries on with whatever is left.
// Details then go only to unseen role-matching jobs and to stored jobs still
// missing a description, so a large board fills in over a few runs.
export const runBudget: Partial<
  Record<Provider, { maxDurationMs: number; maxDetailRequests: number }>
> = {
  workday: { maxDurationMs: 120000, maxDetailRequests: 1500 },
  // 100 per list page, one detail per new matching job (8 at a time).
  smartrecruiters: { maxDurationMs: 120000, maxDetailRequests: 1500 },
  // Job pages for the description and apply link (see successfactors.ts).
  successfactors: { maxDurationMs: 120000, maxDetailRequests: 600 },
  // One request a second, so the time ends the run long before the count does.
  successfactors_site: { maxDurationMs: 120000, maxDetailRequests: 600 },
};
export type ListingCursor = {
  next_offset: number;
  observed_ids: string[];
  warning_count: number;
};
// Time kept back for storing what was read: a resumable run stops paging when
// less than this is left.
const RESUME_RESERVE_MS = 15000;
// Stopping early on a list whose order we checked ourselves: at least this many
// jobs read, and at most this share of them newer than the job before (some
// companies pin a few old jobs on top).
const ORDER_MIN_JOBS = 40;
const ORDER_MAX_BREAKS = 0.1;
export async function extractJobs(
  board: BoardSource,
  fetcher: AtsFetch = fetch,
  options: {
    timeoutMs?: number;
    maxBytes?: number;
    maxPages?: number;
    maxDurationMs?: number;
    maxDetailRequests?: number;
    needsPostingDate?: (job: ExtractedJob) => Promise<boolean>;
    /** Detail requests (Workday): which listed jobs still need one. */
    needsDetail?: (job: ExtractedJob) => Promise<boolean>;
    /** Scheduled runs of offset-paged lists: carry on from a stored cursor,
     * and return one when the time budget ends the listing early. */
    resume?: ListingCursor | null;
    resumable?: boolean;
    greenhouseExistingIds?: () => Promise<ReadonlySet<string>>;
    // Scheduled runs only: stored updated_at of active tracked jobs. A tracked job whose
    // Greenhouse updated_at is unchanged is observed but not re-fetched or re-ingested.
    greenhouseKnownUpdatedAt?: () => Promise<
      ReadonlyMap<string, string | null>
    >;
    // Scheduled runs only: an indexed listing that is not stored as a job gets no detail
    // request when it is baseline back catalogue or its title matches no import-enabled
    // role. Adding a role reclassifies the index, so matching IDs are fetched next run.
    greenhouseListingContext?: () => Promise<ListingContext>;
    /** SAP Career Site: what earlier runs know about the board's jobs. */
    siteKnown?: () => Promise<ReadonlyMap<string, KnownSiteJob>>;
    /** SAP Career Site: time between requests (tests use 0). */
    paceMs?: number;
    /** Scheduled scans (server/sync/scan-plan.ts): age limit for new jobs. */
    maxNewJobAgeDays?: number;
    /** ETag of the last clean read of a one-request list. */
    etag?: string | null;
    /** SmartRecruiters: only jobs released after this time. */
    releasedAfter?: string | null;
    /** Stop at a page of known or old jobs if the list proves newest first. */
    stopWhenKnown?: boolean;
    /** Read the whole list, also on boards set to newest first. */
    fullList?: boolean;
  } = {},
): Promise<ExtractionResult> {
  const config = boardConfig(board);
  if (config.provider === "successfactors_site")
    return extractCareerSite({ ...board, ...config }, fetcher, {
      ...runBudget.successfactors_site,
      ...options,
    });
  const adapter = adapters[config.provider],
    selectiveGreenhouse =
      config.provider === "greenhouse" && options.greenhouseExistingIds,
    endpoint = selectiveGreenhouse
      ? apiEndpoint(config) + "?content=false"
      : providers[config.provider].extractionEndpoint!(config),
    origin = new URL(apiEndpoint(config)).origin,
    started = new Date(),
    timer = performance.now(),
    budget = runBudget[config.provider],
    deadline =
      timer + (options.maxDurationMs ?? budget?.maxDurationMs ?? 60000),
    maxDetailRequests =
      options.maxDetailRequests ?? budget?.maxDetailRequests ?? 250;
  const result: ExtractionResult = {
    extraction_id: crypto.randomUUID(),
    board_id: board.id,
    company_id: board.company_id,
    source_provider: config.provider,
    started_at: started.toISOString(),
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
  function warn(message: string) {
    result.warning_count++;
    if (result.warnings.length < 20) result.warnings.push(message);
  }
  const identifiers = new Set<string>(),
    at = new Date().toISOString(),
    // Workday serves 20 per page and at most 2000 results per query.
    // Custom boards set their own page limit (JSON API at most 50, HTML 20).
    pageLimit =
      config.provider === "json_api" || config.provider === "html_page"
        ? config.source_config!.pagination.max_pages
        : config.provider === "lever"
          ? 201
          : config.provider === "workday"
            ? 100
            : 41,
    maxPages = Math.min(options.maxPages ?? pageLimit, pageLimit);
  let terminal = false,
    nextUrl: string | null = null,
    detailRequests = 0;
  // Admin-entered hosts (JSON API, HTML page) must resolve to public addresses.
  const publicHost =
      config.provider === "json_api" || config.provider === "html_page",
    html = adapter.format === "html";
  // HTML pages obey robots.txt, read once per host per run.
  const robots = new Map<string, Promise<RobotsRules>>();
  async function checkRobots(target: URL) {
    let rules = robots.get(target.origin);
    if (!rules) {
      rules = fetchRobots(target.origin, fetcher, {
        timeoutMs: Math.max(1, Math.min(8000, deadline - performance.now())),
      });
      robots.set(target.origin, rules);
    }
    if (!robotsAllows(await rules, target))
      throw new ProviderError("ROBOTS_DISALLOWED", null);
  }
  // Early stop (newest-first lists only): the listing index tells which IDs
  // were already seen. A stop leaves the snapshot incomplete, so it never closes jobs.
  const setNewestFirst = adapter.newestFirst?.(board) === true;
  const earlyStop =
    !options.fullList && (setNewestFirst || options.stopWhenKnown === true);
  // The order as read: how often a job is newer than the one before it.
  let dated = 0,
    orderBreaks = 0,
    previousDate = Infinity;
  const provenNewestFirst = () =>
    setNewestFirst ||
    ((result.received ?? 0) >= ORDER_MIN_JOBS &&
      dated >= (result.eligible_records ?? 0) * 0.8 &&
      orderBreaks <= dated * ORDER_MAX_BREAKS);
  /** Age limit of a job not stored yet. */
  const windowOf = (
    id: string,
    published: string | null,
    context: ListingContext | null,
  ) => {
    const listed = context?.listings.get(id);
    return newJobWindow(published, started.getTime(), {
      baseline: context?.baseline || listed?.is_baseline,
      firstSeenAt: listed?.first_seen_at,
      maxAgeDays: options.maxNewJobAgeDays,
    });
  };
  let listingIndex: ListingContext | null = null,
    earlyStopped = false,
    pagesSkipped = 0;

  async function requestWithRetry(
    targetUrl: string,
    maxBytes: number,
    ifNoneMatch: string | null = null,
  ) {
    const attempt = async () => {
      if (performance.now() >= deadline)
        throw new ProviderError("TIMEOUT", result.http_status);
      result.request_count!++;
      const tick = performance.now();
      try {
        if (html) {
          await checkRobots(new URL(targetUrl));
          return await requestPublicPage(targetUrl, fetcher, {
            accept: "html",
            timeoutMs: Math.max(
              1,
              Math.min(
                options.timeoutMs ?? 10000,
                deadline - performance.now(),
              ),
            ),
            maxBytes: Math.min(
              maxBytes,
              Math.max(1, 32 * 1024 * 1024 - result.response_bytes!),
            ),
          });
        }
        return await requestAtsJson(targetUrl, fetcher, {
          timeoutMs: Math.max(
            1,
            Math.min(options.timeoutMs ?? 10000, deadline - performance.now()),
          ),
          maxBytes: Math.min(
            maxBytes,
            Math.max(1, 32 * 1024 * 1024 - result.response_bytes!),
          ),
          publicHost,
          ifNoneMatch,
        });
      } finally {
        result.retrieval_ms! += performance.now() - tick;
      }
    };
    try {
      return await attempt();
    } catch (error) {
      if (
        !(error instanceof ProviderError) ||
        ![
          "NETWORK_ERROR",
          "TIMEOUT",
          "PROVIDER_ERROR",
          "PROVIDER_RATE_LIMIT",
        ].includes(error.code)
      )
        throw error;
      const delay =
        error.retryAfterMs ??
        (error.code === "PROVIDER_RATE_LIMIT" ? null : 250);
      if (
        delay === null ||
        delay > 1000 ||
        performance.now() + delay >= deadline
      )
        throw error;
      await new Promise((resolve) => setTimeout(resolve, delay));
      return attempt();
    }
  }

  async function fetchDetail(detailUrl: string): Promise<DetailFetchResult> {
    if (
      new URL(detailUrl).origin !== origin ||
      detailRequests >= maxDetailRequests ||
      performance.now() >= deadline
    )
      return { ok: false, code: "BUDGET_EXCEEDED", limited: true };
    detailRequests++;
    try {
      const response = await requestWithRetry(detailUrl, 4 * 1024 * 1024);
      result.response_bytes! += response.bytes;
      return { ok: true, data: response.data };
    } catch (error) {
      return {
        ok: false,
        code: error instanceof ProviderError ? error.code : "NETWORK_ERROR",
      };
    }
  }

  // Resumable listing: offset-paged adapters only (no next-page links).
  // A date-filtered list is short and its offsets mean nothing next time.
  const releasedAfter =
      config.provider === "smartrecruiters" ? options.releasedAfter : null,
    resumable =
      options.resumable === true &&
      !releasedAfter &&
      !!adapter.pagination &&
      !adapter.nextPage,
    resume =
      resumable &&
      options.resume &&
      options.resume.next_offset > 0 &&
      options.resume.next_offset % adapter.pagination!.pageSize === 0
        ? options.resume
        : null,
    firstPage = resume ? resume.next_offset / adapter.pagination!.pageSize : 0;
  if (resume) {
    result.observed_ids.push(...resume.observed_ids);
    result.resumed_from = resume.next_offset;
  }
  // Short budgets (tests) keep back a quarter of the run instead.
  const reserveMs = Math.min(
    RESUME_RESERVE_MS,
    (options.maxDurationMs ?? budget?.maxDurationMs ?? 60000) / 4,
  );
  let budgetStopped = false,
    jobPageBudgetWarned = false,
    currentPage = firstPage;
  try {
    for (let page = firstPage; page < maxPages; page++) {
      currentPage = page;
      // Out of time with pages left: store where to carry on next run.
      if (
        resumable &&
        page > firstPage &&
        deadline - performance.now() < reserveMs
      ) {
        budgetStopped = true;
        result.cursor = {
          next_offset: page * adapter.pagination!.pageSize,
          observed_ids: [...new Set(result.observed_ids)],
          warning_count: (resume?.warning_count ?? 0) + result.warning_count,
        };
        break;
      }
      const url = new URL(nextUrl ?? endpoint);
      if (adapter.pagination && !nextUrl) {
        url.searchParams.set(
          adapter.pagination.offsetParam ?? "skip",
          String(page * adapter.pagination.pageSize),
        );
        url.searchParams.set(
          adapter.pagination.limitParam ?? "limit",
          String(adapter.pagination.pageSize),
        );
      }
      if (releasedAfter) url.searchParams.set("releasedAfter", releasedAfter);
      const response = await requestWithRetry(
        url.href,
        options.maxBytes ?? 16 * 1024 * 1024,
        page === 0 ? options.etag : null,
      );
      result.http_status = response.http;
      result.response_bytes! += response.bytes;
      if ("notModified" in response && response.notModified) {
        result.unchanged = true;
        result.received = 0;
        terminal = true;
        break;
      }
      const etag = "etag" in response ? response.etag : null;
      result.list_etag = page === 0 && etag && etag.length <= 300 ? etag : null;
      const validation = performance.now(),
        envelope = adapter.readEnvelope(
          response.data,
          response.http,
          board,
          "url" in response ? new URL(response.url as string) : url,
        );
      result.validation_ms! += performance.now() - validation;
      result.received = (result.received ?? 0) + envelope.records.length;
      for (const message of envelope.warnings) warn(message);
      if (
        adapter.pagination &&
        envelope.records.length > adapter.pagination.pageSize
      )
        warn("The provider exceeded the requested page size.");
      if (adapter.enrich) {
        const eligible = envelope.records.filter(
          (record) => !adapter.exclude?.(record, board),
        );
        await adapter.enrich(eligible, board, {
          fetchDetail,
          remainingMs: () => Math.max(0, deadline - performance.now()),
          warn,
          // Scheduled runs: details only for unseen jobs that match a role.
          needsDetail: options.needsDetail,
          at,
        });
      }
      const existing = selectiveGreenhouse ? await selectiveGreenhouse() : null;
      const known =
        existing && options.greenhouseKnownUpdatedAt
          ? await options.greenhouseKnownUpdatedAt()
          : null;
      const listingContext =
        existing && options.greenhouseListingContext
          ? await options.greenhouseListingContext()
          : null;
      if (existing && !result.incremental)
        result.incremental = {
          strategy: "greenhouse_light_list",
          indexed_no_role_skipped: 0,
          tracked_unchanged_skipped: 0,
          tracked_refreshed: 0,
          new_in_window: 0,
          outside_window: 0,
          unknown_date: 0,
          detail_requests: 0,
        };
      if (earlyStop && !listingIndex && options.greenhouseListingContext)
        listingIndex = await options.greenhouseListingContext();
      // Per page: every listed ID, and whether each is already known or stale.
      let pageKnown = 0,
        pageListed = 0;
      const mapping = performance.now();
      let progress = 0;
      for (const [index, record] of envelope.records.entries()) {
        if (adapter.exclude?.(record, board)) {
          result.excluded_records!++;
          continue;
        }
        result.eligible_records!++;
        const observedId = adapter.identity(record, board);
        if (observedId) result.observed_ids.push(observedId);
        else result.identity_complete = false;
        if (result.jobs.length >= 10000) {
          result.skipped++;
          continue;
        }
        let job = adapter.map(record, board, at);
        if (!job) {
          result.skipped++;
          warn(
            "Record " +
              ((result.received ?? 0) - envelope.records.length + index + 1) +
              " has invalid identity, title or listing eligibility.",
          );
          continue;
        }
        if (identifiers.has(job.external_job_id)) {
          result.skipped++;
          result.duplicate_source_records!++;
          warn("A duplicate posting identifier was returned.");
          continue;
        }
        identifiers.add(job.external_job_id);
        const publishedAt = Date.parse(job.source_published_at ?? "");
        if (Number.isFinite(publishedAt)) {
          dated++;
          if (publishedAt > previousDate) orderBreaks++;
          previousDate = publishedAt;
        }
        if (listingIndex) {
          pageListed++;
          if (
            listingIndex.listings.has(job.external_job_id) ||
            windowOf(
              job.external_job_id,
              job.source_published_at,
              listingIndex,
            ) === "outsideWindow"
          )
            pageKnown++;
        }
        // Job pages (HTML page method): only unseen jobs whose title matches an
        // import-enabled role and that are not older than the staleness window.
        if (
          adapter.detail &&
          options.needsPostingDate &&
          adapter.detail.url(job, board) &&
          windowOf(
            job.external_job_id,
            job.source_published_at,
            listingIndex,
          ) !== "outsideWindow" &&
          (await options.needsPostingDate(job))
        ) {
          if (
            detailRequests >= maxDetailRequests ||
            performance.now() >= deadline
          )
            warn("Job page budget exhausted.");
          else {
            detailRequests++;
            try {
              const page = await requestWithRetry(
                adapter.detail.url(job, board)!,
                2 * 1024 * 1024,
              );
              result.response_bytes! += page.bytes;
              if (typeof page.data === "string")
                job = adapter.detail.apply(job, page.data, board);
            } catch (error) {
              if (!(error instanceof ProviderError)) throw error;
              warn(
                "Job page unavailable for job " +
                  job.external_job_id +
                  ": " +
                  error.code,
              );
            }
          }
        }
        // JSON API detail request (board setting "detail"): new jobs, or stored
        // ones still missing a description, on the board's own hosts only.
        const jsonDetailUrl =
          config.provider === "json_api" && !job.description_text
            ? jsonApiDetailUrl(
                config.source_config as JsonApiConfig | null,
                job.external_job_id,
              )
            : null;
        if (
          jsonDetailUrl &&
          options.needsDetail &&
          (await options.needsDetail(job))
        ) {
          const remainingBytes = 32 * 1024 * 1024 - result.response_bytes!;
          if (
            detailRequests >= maxDetailRequests ||
            performance.now() >= deadline ||
            remainingBytes <= 0
          ) {
            if (!jobPageBudgetWarned) {
              jobPageBudgetWarned = true;
              warn(
                "Detail fetching reached the extraction budget; some descriptions may be incomplete.",
              );
            }
          } else {
            detailRequests++;
            result.request_count!++;
            const tick = performance.now();
            try {
              const response = await requestAtsJson(jsonDetailUrl, fetcher, {
                timeoutMs: Math.max(
                  1,
                  Math.min(options.timeoutMs ?? 8000, deadline - tick),
                ),
                maxBytes: Math.min(remainingBytes, 2 * 1024 * 1024),
                publicHost: true,
              });
              result.response_bytes! += response.bytes;
              job = applyJsonApiDetail(job, response.data, board);
            } catch (error) {
              if (!(error instanceof ProviderError)) throw error;
              warn(
                "Job details unavailable for job " +
                  job.external_job_id +
                  ": " +
                  error.code,
              );
            } finally {
              result.retrieval_ms! += performance.now() - tick;
            }
          }
        }
        // Job page for the description (SuccessFactors): one request at a time,
        // on the board's own host only (jobPageUrl), within the run's budget.
        if (
          adapter.jobPage &&
          options.needsDetail &&
          !job.description_text &&
          jobPageUrl(config, job) &&
          (await options.needsDetail(job))
        ) {
          const remainingBytes = 32 * 1024 * 1024 - result.response_bytes!;
          if (
            detailRequests >= maxDetailRequests ||
            performance.now() >= deadline ||
            remainingBytes <= 0
          ) {
            if (!jobPageBudgetWarned) {
              jobPageBudgetWarned = true;
              warn(
                "Detail fetching reached the extraction budget; some descriptions may be incomplete.",
              );
            }
          } else {
            detailRequests++;
            result.request_count!++;
            const tick = performance.now();
            try {
              const response = await requestJobPage(config, job, fetcher, {
                timeoutMs: Math.max(
                  1,
                  Math.min(options.timeoutMs ?? 8000, deadline - tick),
                ),
                maxBytes: Math.min(remainingBytes, 2 * 1024 * 1024),
                publicHost,
              });
              result.response_bytes! += response.bytes;
              if (typeof response.data === "string")
                job = adapter.jobPage(job, response.data);
            } catch (error) {
              if (!(error instanceof ProviderError)) throw error;
              warn(
                "Job page unavailable for job " +
                  job.external_job_id +
                  ": " +
                  error.code,
              );
            } finally {
              result.retrieval_ms! += performance.now() - tick;
            }
          }
        }
        let recoveredDate: string | null = null;
        let unseenWindow: string | null = null;
        if (
          options.needsPostingDate &&
          !job.source_published_at &&
          jobPageUrl(config, job) &&
          (await options.needsPostingDate(job))
        ) {
          const remainingBytes = 32 * 1024 * 1024 - result.response_bytes!;
          if (
            detailRequests >= maxDetailRequests ||
            performance.now() >= deadline ||
            remainingBytes <= 0
          ) {
            warn("Posting date lookup budget exhausted.");
          } else {
            detailRequests++;
            result.request_count!++;
            const tick = performance.now();
            try {
              const response = await requestJobPage(config, job, fetcher, {
                timeoutMs: Math.max(
                  1,
                  Math.min(options.timeoutMs ?? 8000, deadline - tick),
                ),
                maxBytes: Math.min(remainingBytes, 1024 * 1024),
                publicHost,
              });
              result.response_bytes! += response.bytes;
              if (typeof response.data === "string")
                recoveredDate = detailPostingDate(response.data, job.title);
            } catch (error) {
              if (!(error instanceof ProviderError)) throw error;
              warn(
                "Posting date lookup failed for job " +
                  job.external_job_id +
                  ": " +
                  error.code,
              );
            } finally {
              result.retrieval_ms! += performance.now() - tick;
            }
          }
        }
        if (existing && result.incremental) {
          const stats = result.incremental;
          if (existing.has(job.external_job_id)) {
            const stored = known?.get(job.external_job_id);
            if (
              stored &&
              job.source_updated_at &&
              Date.parse(stored) === Date.parse(job.source_updated_at)
            ) {
              // Already stored and unchanged at the source: keep the observation only.
              stats.tracked_unchanged_skipped++;
              progress++;
              continue;
            }
            stats.tracked_refreshed++;
          } else {
            const indexed = listingContext?.listings.get(job.external_job_id);
            const window = windowOf(
              job.external_job_id,
              job.source_published_at ?? recoveredDate,
              listingContext,
            );
            if (window === "outsideWindow") stats.outside_window++;
            else if (
              indexed &&
              (indexed.place_skipped ||
                (!indexed.role_ids.some((role) =>
                  listingContext!.enabledRoleIds.has(role),
                ) &&
                  !listingContext!.isTechTitle?.(job.title)))
            ) {
              // Already indexed, not stored, and its title matches no import-enabled
              // role: observe it without a detail request or an admission attempt.
              stats.indexed_no_role_skipped++;
              progress++;
              continue;
            } else if (window === "inWindow") stats.new_in_window++;
            else stats.unknown_date++;
            unseenWindow = window;
          }
        }
        if (
          existing &&
          job.source_field_presence?.description_html === "unavailable" &&
          (existing.has(job.external_job_id) ||
            // Unseen IDs are new; only listings older than the staleness limit skip details.
            (unseenWindow ??
              windowOf(
                job.external_job_id,
                job.source_published_at ?? recoveredDate,
                listingContext,
              )) !== "outsideWindow")
        ) {
          const detailUrl = new URL(endpoint);
          detailUrl.pathname += "/" + encodeURIComponent(job.external_job_id);
          detailUrl.search = "";
          const detail = await fetchDetail(detailUrl.href);
          const enriched =
            detail.ok &&
            greenhouse.identity(detail.data, board) === job.external_job_id
              ? greenhouse.map(
                  {
                    ...job.raw_source_data,
                    ...(detail.data as Record<string, unknown>),
                  },
                  board,
                  at,
                )
              : null;
          if (
            !enriched ||
            enriched.source_field_presence?.description_html === "unavailable"
          ) {
            result.skipped++;
            warn(
              "Greenhouse details unavailable for job " +
                job.external_job_id +
                ".",
            );
            continue;
          }
          job = enriched;
        }
        if (!job.source_published_at && recoveredDate) {
          job.source_published_at = recoveredDate;
          job.source_field_presence!.source_published_at = "present";
          job.source_metadata = [
            ...(job.source_metadata ?? []),
            {
              name: "Posting date source",
              value: "JobPosting.datePosted on employer detail page",
            },
          ];
        }
        result.jobs.push(job);
        progress++;
        for (const message of job.extraction_warnings)
          warn("Record " + job.external_job_id + ": " + message);
      }
      result.mapping_ms! += performance.now() - mapping;
      // Newest first and this whole page was already seen (or stale): the
      // remaining pages hold older jobs, so stop reading them.
      const seenEnough =
        listingIndex !== null &&
        pageListed > 0 &&
        pageKnown === pageListed &&
        provenNewestFirst();
      if (adapter.nextPage) {
        const candidate = adapter.nextPage(response.data, url, board);
        if (!candidate) {
          terminal = true;
          break;
        }
        if (seenEnough) {
          earlyStopped = true;
          const total = adapter.totalPages?.(response.data, board) ?? maxPages;
          pagesSkipped = Math.max(0, total - (page + 1));
          break;
        }
        nextUrl = candidate;
      } else if (
        !adapter.pagination ||
        envelope.records.length < adapter.pagination.pageSize
      ) {
        terminal = true;
        break;
      } else if (seenEnough) {
        earlyStopped = true;
        break;
      }
      if (!progress && envelope.records.length) {
        warn(
          "Pagination made no identity progress; repeated or invalid page stopped.",
        );
        break;
      }
      if (result.jobs.length >= 10000) {
        warn(
          "The board reached the 10,000-record extraction limit; completeness is unverified.",
        );
        break;
      }
    }
    if (!terminal && !earlyStopped && !budgetStopped)
      warn("Required pagination did not finish within the configured limits.");
    if (earlyStop && listingIndex)
      result.incremental = {
        ...(result.incremental ?? {
          strategy: "listing_index",
          indexed_no_role_skipped: 0,
          tracked_unchanged_skipped: 0,
          tracked_refreshed: 0,
          new_in_window: 0,
          outside_window: 0,
          unknown_date: 0,
          detail_requests: 0,
        }),
        early_stopped: earlyStopped,
        pages_skipped: pagesSkipped,
      };
    if (releasedAfter)
      result.incremental = {
        strategy: "date_filter",
        indexed_no_role_skipped: 0,
        tracked_unchanged_skipped: 0,
        tracked_refreshed: 0,
        new_in_window: 0,
        outside_window: 0,
        unknown_date: 0,
        detail_requests: 0,
      };
    result.newest_only = earlyStopped || Boolean(releasedAfter);
    if (result.skipped > 0 && result.jobs.length >= 10000)
      warn("The board exceeds the 10,000-record processing limit.");
    // A resumed run is complete only when no earlier chunk had warnings either.
    result.snapshot_complete =
      terminal &&
      !releasedAfter &&
      result.warning_count === 0 &&
      (resume?.warning_count ?? 0) === 0;
    // An early stop, or a budget stop that left a cursor, with no warnings is a
    // clean run; its snapshot stays incomplete, so it closes nothing.
    result.status =
      result.snapshot_complete ||
      ((earlyStopped || budgetStopped || terminal) &&
        result.warning_count === 0)
        ? "success"
        : "partial";
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
    result.http_status = error.http;
    result.error = {
      code: error.code,
      message: error.message,
      retry_after_ms: error.retryAfterMs,
    };
    result.status = result.jobs.length ? "partial" : "failed";
    // The run timed out on a page after earlier ones: carry on from that page.
    if (
      resumable &&
      error.code === "TIMEOUT" &&
      currentPage > firstPage &&
      performance.now() >= deadline - reserveMs
    )
      result.cursor = {
        next_offset: currentPage * adapter.pagination!.pageSize,
        observed_ids: [...new Set(result.observed_ids)],
        warning_count: (resume?.warning_count ?? 0) + result.warning_count,
      };
    if (result.jobs.length)
      warn(
        "A required provider request failed after earlier pages; valid records were retained.",
      );
  }
  if (result.incremental) result.incremental.detail_requests = detailRequests;
  result.extracted = result.jobs.length;
  result.completed_at = new Date().toISOString();
  result.duration_ms = Math.round(performance.now() - timer);
  return result;
}
