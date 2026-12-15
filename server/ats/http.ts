import type { BoardConfig } from "../../src/shared/ats.ts";
import type { ExtractedJob } from "./extraction/types.ts";
import { jobPageUrl } from "./job-page.ts";
import { sapRequest, parseSapPage } from "./sap-search.ts";
export type AtsFetch = (url: string, init: RequestInit) => Promise<Response>;
const allowedHosts = new Set([
  "fa-etqo-saasfaprod1.fa.ocs.oraclecloud.com",
  "boards-api.greenhouse.io",
  "boards-api.eu.greenhouse.io",
  "ats.rippling.com",
  "api.gem.com",
  "api.lever.co",
  "api.eu.lever.co",
  "api.ashbyhq.com",
  "apply.workable.com",
  "api.smartrecruiters.com",
  "cg-jobstream-api.azurewebsites.net",
]);
const reservedHostPrefixes = new Set([
  "www",
  "api",
  "app",
  "docs",
  "apidocs",
  "cdn",
  "images",
  "assets",
  "help",
  "support",
]);
const allowedSubdomainHost =
  /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.(?:(?:na|au)\.)?(?:teamtailor|recruitee|bamboohr)\.com$/i;
const workdayHost =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.wd\d{1,3}\.myworkdayjobs\.com$/i;
function isAllowedAtsHost(hostname: string) {
  if (allowedHosts.has(hostname) || workdayHost.test(hostname)) return true;
  if (
    /\.na\.recruitee\.com$|\.au\.recruitee\.com$|\.na\.bamboohr\.com$|\.au\.bamboohr\.com$/i.test(
      hostname,
    )
  ) {
    return false;
  }
  const match = allowedSubdomainHost.exec(hostname);
  return Boolean(match && !reservedHostPrefixes.has(match[1].toLowerCase()));
}
const messages = {
  TIMEOUT: "The ATS request timed out.",
  NETWORK_ERROR: "The ATS could not be reached. Try again later.",
  REDIRECT_BLOCKED:
    "The provider returned a redirect. Check the board configuration.",
  NOT_FOUND: "The board was not found. Check its identifier and region.",
  ACCESS_DENIED: "The provider denied access to this board.",
  PROVIDER_RATE_LIMIT:
    "The provider is limiting requests. Wait before trying again.",
  PROVIDER_ERROR: "The provider is temporarily unavailable.",
  HTTP_ERROR: "The provider returned an unsuccessful HTTP response.",
  INVALID_JSON: "The provider did not return valid JSON.",
  INVALID_RESPONSE:
    "The response does not match the provider’s public jobs format.",
  RESPONSE_TOO_LARGE:
    "The provider response exceeded the configured size limit.",
  INVALID_CONTENT_TYPE: "The provider did not return a JSON content type.",
};
export class ProviderError extends Error {
  readonly code: keyof typeof messages;
  readonly http: number | null;
  readonly retryAfterMs: number | null;
  constructor(
    code: keyof typeof messages,
    http: number | null,
    retryAfterMs: number | null = null,
  ) {
    super(messages[code]);
    this.code = code;
    this.http = http;
    this.retryAfterMs = retryAfterMs;
  }
}

// Workday's job search is a POST. The engine and the connection test pass the page
// as ?offset=&limit= on the list URL; it becomes the JSON body here. Detail URLs
// (/wday/cxs/{tenant}/{site}/job/...) stay plain GETs.
export function workdayRequest(url: URL) {
  if (!workdayHost.test(url.hostname)) return null;
  if (!/^\/wday\/cxs\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/jobs$/.test(url.pathname))
    return null;
  if (
    [...url.searchParams].some(
      ([key, value]) =>
        !["offset", "limit"].includes(key) || !/^\d{1,5}$/.test(value),
    )
  )
    throw new Error("Invalid Workday search URL");
  const offset = Number(url.searchParams.get("offset") ?? 0),
    limit = Math.min(
      20,
      Math.max(1, Number(url.searchParams.get("limit") ?? 20)),
    );
  const init: RequestInit = {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ appliedFacets: {}, limit, offset, searchText: "" }),
  };
  return { init };
}

export function requestAtsJson(
  endpoint: string,
  fetcher: AtsFetch = fetch,
  options: { timeoutMs?: number; maxBytes?: number } = {},
) {
  return requestAts(endpoint, fetcher, options);
}

export function requestJobPage(
  board: BoardConfig,
  job: ExtractedJob,
  fetcher: AtsFetch,
  options: { timeoutMs: number; maxBytes: number },
) {
  const endpoint = jobPageUrl(board, job);
  if (!endpoint) throw new Error("Unapproved job detail URL");
  return requestAts(endpoint, fetcher, options, true);
}

async function requestAts(
  endpoint: string,
  fetcher: AtsFetch = fetch,
  options: { timeoutMs?: number; maxBytes?: number } = {},
  htmlPage = false,
) {
  const url = new URL(endpoint);
  const sap = htmlPage ? null : sapRequest(url);
  const workday = htmlPage ? null : workdayRequest(url);
  if (
    url.protocol !== "https:" ||
    (!htmlPage && !sap && !isAllowedAtsHost(url.hostname)) ||
    url.port ||
    url.username ||
    url.password
  )
    throw new Error("Unapproved ATS endpoint");
  const controller = new AbortController(),
    limit = options.maxBytes ?? 5 * 1024 * 1024;
  let http: number | null = null,
    response: Response | undefined;
  const timedOut = new Promise<never>((_, reject) =>
    controller.signal.addEventListener(
      "abort",
      () => reject(new ProviderError("TIMEOUT", http)),
      { once: true },
    ),
  );
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? 8000,
  );
  try {
    response = await Promise.race([
      fetcher(
        sap || workday
          ? url.origin + url.pathname + (sap?.html ? url.search : "")
          : endpoint,
        {
          method: "GET",
          credentials: "omit",
          redirect: "manual",
          headers: { Accept: htmlPage ? "text/html" : "application/json" },
          ...sap?.init,
          ...workday?.init,
          signal: controller.signal,
        },
      ),
      timedOut,
    ]);
    http = response.status;
    if (http === 206 || response.headers.has("Content-Range"))
      throw new ProviderError("INVALID_RESPONSE", http);
    if (http >= 300 && http < 400)
      throw new ProviderError("REDIRECT_BLOCKED", http);
    if (!response.ok) {
      const header = response.headers.get("Retry-After");
      const delay =
        header === null
          ? NaN
          : /^\d+$/.test(header)
            ? Number(header) * 1000
            : Date.parse(header) - Date.now();
      throw new ProviderError(
        http === 404
          ? "NOT_FOUND"
          : http === 401 || http === 403
            ? "ACCESS_DENIED"
            : http === 429
              ? "PROVIDER_RATE_LIMIT"
              : http >= 500
                ? "PROVIDER_ERROR"
                : "HTTP_ERROR",
        http,
        Number.isFinite(delay) ? Math.max(0, delay) : null,
      );
    }
    if (
      !(
        (htmlPage || sap?.html) &&
        /^text\/html(?:\s*;|$)/i.test(
          response.headers.get("content-type") ?? "",
        )
      ) &&
      (htmlPage ||
        !/^application\/(?:[\w.-]+\+)?json(?:\s*;|$)/i.test(
          response.headers.get("content-type") ?? "",
        ))
    )
      throw new ProviderError("INVALID_CONTENT_TYPE", http);
    if (Number(response.headers.get("content-length")) > limit)
      throw new ProviderError("RESPONSE_TOO_LARGE", http);
    const reader = response.body?.getReader();
    if (!reader) throw new ProviderError("INVALID_JSON", http);
    const decoder = new TextDecoder("utf-8", { fatal: true }),
      parts: string[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await Promise.race([reader.read(), timedOut]);
        if (done) break;
        size += value.byteLength;
        if (size > limit) throw new ProviderError("RESPONSE_TOO_LARGE", http);
        try {
          parts.push(decoder.decode(value, { stream: true }));
        } catch {
          throw new ProviderError("INVALID_JSON", http);
        }
      }
      try {
        parts.push(decoder.decode());
      } catch {
        throw new ProviderError("INVALID_JSON", http);
      }
    } finally {
      reader.releaseLock();
    }
    try {
      return {
        http,
        bytes: size,
        data: htmlPage
          ? parts.join("")
          : ((sap
              ? parseSapPage(parts.join(""), url, sap.html, sap.offset)
              : JSON.parse(parts.join(""))) as unknown),
      };
    } catch {
      throw new ProviderError("INVALID_JSON", http);
    }
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    throw new ProviderError(
      controller.signal.aborted ? "TIMEOUT" : "NETWORK_ERROR",
      http,
    );
  } finally {
    clearTimeout(timeout);
    if (response?.body && !response.body.locked)
      void response.body.cancel().catch(() => {});
  }
}
