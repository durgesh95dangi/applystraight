import {
  apiEndpoint,
  leverPageSize,
  providers,
  type BoardConfig,
  type ConnectionResult,
} from "../../src/shared/ats.ts";
import { parseDocument, DomUtils } from "htmlparser2";
import {
  requestAtsJson,
  requestPublicPage,
  ProviderError,
  type AtsFetch,
} from "./http.ts";
import { jsonApi } from "./extraction/json-api.ts";
import { htmlPage, jsonLdPostings } from "./extraction/html-page.ts";
import { testCareerSite } from "./extraction/successfactors-site.ts";
import type { BoardSource } from "./extraction/types.ts";
import {
  publicHttpsUrl,
  readPath,
  type JsonApiConfig,
} from "../../src/shared/json-api.ts";
import { detectBoard, isCustomProvider } from "../../src/shared/ats.ts";
import { fetchRobots, robotsAllows } from "./robots.ts";
export type { AtsFetch } from "./http.ts";

// JSON API boards: read page 1 through the board's own settings. The count is
// the reported total, or the jobs on page 1 when the API reports no total.
function readJsonApi(config: BoardConfig, data: unknown, http: number) {
  const board = {
    ...config,
    id: "00000000-0000-0000-0000-000000000000",
    company_id: "00000000-0000-0000-0000-000000000000",
  } as BoardSource;
  const { records } = jsonApi.readEnvelope(data, http, board);
  const at = new Date().toISOString();
  const preview: NonNullable<ConnectionResult["preview"]> = [];
  for (const record of records) {
    if (preview.length >= 3) break;
    if (jsonApi.exclude?.(record, board)) continue;
    const job = jsonApi.map(record, board, at);
    if (job)
      preview.push({
        id: job.external_job_id,
        title: job.title,
        location: job.location_raw,
        url: job.source_job_url,
        posted_at: job.source_published_at,
      });
  }
  return { records, preview };
}

/** A supported ATS board linked from an HTML careers page, if any. */
export function linkedAtsBoard(html: string, page: URL) {
  const document = parseDocument(html);
  const values = DomUtils.findAll(
    (el) => !!(el.attribs.href || el.attribs.src || el.attribs["data-src"]),
    document.children,
  ).map((el) => el.attribs.href || el.attribs.src || el.attribs["data-src"]);
  for (const value of values.slice(0, 3000)) {
    let url: URL;
    try {
      url = new URL(value, page);
    } catch {
      continue;
    }
    if (url.protocol !== "https:") continue;
    const hit = detectBoard(url.href);
    if (hit.status === "supported" && !isCustomProvider(hit.config.provider))
      return hit;
  }
  return null;
}

/**
 * Detect (admin form): reads one careers page and suggests settings. JobPosting
 * data on the page gives a ready "jsonld" config; a link to a supported ATS
 * board gives that method instead; otherwise the admin sets selectors.
 */
export async function detectHtmlPage(
  rawUrl: unknown,
  fetcher: AtsFetch = fetch,
) {
  const listUrl = publicHttpsUrl(rawUrl, "Careers page URL");
  const page = new URL(listUrl),
    rules = await fetchRobots(page.origin, fetcher);
  if (!robotsAllows(rules, page))
    throw new ProviderError("ROBOTS_DISALLOWED", null);
  const response = await requestPublicPage(page.href, fetcher, {
    accept: "html",
    timeoutMs: 10000,
    maxBytes: 8 * 1024 * 1024,
  });
  const finalUrl = new URL(response.url),
    { postings, links } = jsonLdPostings(parseDocument(response.data)),
    hit = linkedAtsBoard(response.data, finalUrl);
  const suggestion = hit
    ? {
        provider: hit.config.provider,
        label: providers[hit.config.provider].label,
        board_identifier: hit.config.board_identifier,
        api_region: hit.config.api_region,
        board_url: hit.board_url,
      }
    : null;
  const found = postings.length || links.length;
  return {
    jsonld_postings: postings.length,
    jsonld_links: links.length,
    suggestion,
    config: found
      ? {
          list_url: finalUrl.href,
          board_url: listUrl,
          pagination: { type: "none", max_pages: 1 },
          sort: "unknown",
          mode: "jsonld",
          id_from: "url_path_last",
          detail: { enabled: !postings.length, use_jsonld: true },
        }
      : null,
    message: found
      ? `Found ${postings.length || links.length} jobs in the page's JobPosting data.`
      : suggestion
        ? `This page uses ${suggestion.label}; add it with that method instead.`
        : "No JobPosting data on this page. Set the job item, title and link selectors.",
  };
}

// HTML page boards: robots.txt first, then page 1 read through the board's
// settings. A page that links to a supported ATS board is pointed there.
async function testHtmlPage(
  config: BoardConfig,
  fetcher: AtsFetch,
  options: { timeoutMs?: number; maxBytes?: number },
) {
  const board = {
    ...config,
    id: "00000000-0000-0000-0000-000000000000",
    company_id: "00000000-0000-0000-0000-000000000000",
  } as BoardSource;
  const endpoint = new URL(providers.html_page.extractionEndpoint!(config));
  const rules = await fetchRobots(endpoint.origin, fetcher, options);
  if (!robotsAllows(rules, endpoint))
    throw new ProviderError("ROBOTS_DISALLOWED", null);
  const response = await requestPublicPage(endpoint.href, fetcher, {
    accept: "html",
    timeoutMs: options.timeoutMs ?? 10000,
    maxBytes: options.maxBytes ?? 8 * 1024 * 1024,
  });
  const at = new Date().toISOString(),
    { records } = htmlPage.readEnvelope(
      response.data,
      response.http,
      board,
      new URL(response.url),
    ),
    jobs = records
      .map((record) => htmlPage.map(record, board, at))
      .filter((job) => job !== null);
  const suggestion = jobs.length
    ? null
    : linkedAtsBoard(response.data, new URL(response.url));
  return {
    http: response.http,
    count: jobs.length,
    preview: jobs.slice(0, 3).map((job) => ({
      id: job.external_job_id,
      title: job.title,
      location: job.location_raw,
      url: job.source_job_url,
      posted_at: job.source_published_at,
    })),
    suggestion,
  };
}

export async function testConnection(
  config: BoardConfig,
  fetcher: AtsFetch = fetch,
  options: { timeoutMs?: number; maxBytes?: number; paceMs?: number } = {},
): Promise<ConnectionResult> {
  const json = config.provider === "json_api";
  const endpoint = new URL(
      json
        ? providers.json_api.extractionEndpoint!(config)
        : config.provider === "html_page"
          ? providers.html_page.extractionEndpoint!(config)
          : config.provider === "rippling"
            ? // Grouped list: the count is jobs, not job-and-location rows.
              providers.rippling.extractionEndpoint!(config)
            : apiEndpoint(config),
    ),
    start = performance.now();
  let http: number | null = null,
    count: number | null = null,
    preview: ConnectionResult["preview"],
    failure: ProviderError | null = null,
    suggestion: ConnectionResult["suggestion"];
  if (config.provider === "html_page") {
    try {
      const read = await testHtmlPage(config, fetcher, options);
      http = read.http;
      preview = read.preview;
      count = read.count;
      if (read.suggestion)
        suggestion = {
          provider: read.suggestion.config.provider,
          label: providers[read.suggestion.config.provider].label,
          board_identifier: read.suggestion.config.board_identifier,
          api_region: read.suggestion.config.api_region,
          board_url: read.suggestion.board_url,
        };
      if (!count) throw new ProviderError("INVALID_RESPONSE", http);
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      failure = error;
      http = error.http ?? http;
    }
    return {
      provider: config.provider,
      board_identifier: config.board_identifier,
      status: failure ? "failed" : "connected",
      http_status: http,
      job_count: failure ? null : count,
      response_time_ms: Math.round(performance.now() - start),
      tested_at: new Date().toISOString(),
      error_code: failure?.code ?? null,
      error_message: suggestion
        ? `This page uses ${suggestion.label}; add it with that method instead.`
        : (failure?.message ?? null),
      ...(preview ? { preview } : {}),
      ...(suggestion ? { suggestion } : {}),
    };
  }
  if (config.provider === "successfactors_site") {
    // Finds the list (sitemap, RSS, search, JSON) and counts it, all countries.
    try {
      const read = await testCareerSite(
        { ...config, id: "", company_id: "" },
        fetcher,
        options,
      );
      http = read.http;
      count = read.count;
      preview = read.preview;
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      failure = error;
      http = error.http;
    }
    return {
      provider: config.provider,
      board_identifier: config.board_identifier,
      status: failure ? "failed" : "connected",
      http_status: http,
      job_count: count,
      response_time_ms: Math.round(performance.now() - start),
      tested_at: new Date().toISOString(),
      error_code: failure?.code ?? null,
      error_message: failure?.message ?? null,
      ...(preview ? { preview } : {}),
    };
  }
  try {
    if (config.provider === "lever") {
      endpoint.searchParams.set("skip", "0");
      endpoint.searchParams.set("limit", String(leverPageSize));
    }
    const response = await requestAtsJson(endpoint.href, fetcher, {
      // Same size limit as a real fetch (16 MB): large boards (Ashby with
      // descriptions) passed the fetch but failed a 5 MB test.
      maxBytes: 16 * 1024 * 1024,
      ...options,
      publicHost: json,
    });
    http = response.http;
    if (json) {
      const read = readJsonApi(config, response.data, response.http);
      const totalPath = (config.source_config as JsonApiConfig | undefined)
          ?.total_path,
        total = totalPath ? readPath(response.data, totalPath) : null;
      count = typeof total === "number" ? total : read.records.length;
      preview = read.preview;
      if (read.records.length && !preview.length) {
        count = null;
        throw new ProviderError("INVALID_RESPONSE", http);
      }
    } else count = providers[config.provider].validateResponse(response.data);
    if (
      count === null ||
      (config.provider === "lever" && count > leverPageSize)
    ) {
      count = null;
      throw new ProviderError("INVALID_RESPONSE", http);
    }
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
    failure = error;
    http = error.http;
  }
  return {
    provider: config.provider,
    board_identifier: config.board_identifier,
    status: failure ? "failed" : "connected",
    http_status: http,
    job_count: count,
    response_time_ms: Math.round(performance.now() - start),
    tested_at: new Date().toISOString(),
    error_code: failure?.code ?? null,
    error_message: failure?.message ?? null,
    ...(preview ? { preview } : {}),
  };
}
