import type { BoardConfig } from "../../src/shared/ats.ts";
import type { ExtractedJob } from "./extraction/types.ts";
import { jobPageUrl } from "./job-page.ts";
import { sapRequest, parseSapPage } from "./sap-search.ts";
import {
  PublicHostError,
  keepAliveFetch,
  pinnedFetch,
  resolvePublicAddresses,
} from "./public-host.ts";
export type AtsFetch = (url: string, init: RequestInit) => Promise<Response>;
const allowedHosts = new Set([
  "fa-etqo-saasfaprod1.fa.ocs.oraclecloud.com",
  "boards-api.greenhouse.io",
  "boards-api.eu.greenhouse.io",
  "api.rippling.com",
  "api.gem.com",
  "api.lever.co",
  "api.eu.lever.co",
  "api.ashbyhq.com",
  "apply.workable.com",
  "api.smartrecruiters.com",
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
  UNSAFE_HOST:
    "The host must be a public domain name that resolves to public addresses.",
  ROBOTS_DISALLOWED:
    "This site's robots.txt does not allow reading this page, so it can't be fetched.",
  INVALID_HTML: "The page did not return readable HTML.",
};

/** Same registrable domain (careers.acme.com and www.acme.com), approximately. */
export function sameSite(a: string, b: string) {
  const site = (host: string) => {
    const labels = host.toLowerCase().split(".");
    const short =
      labels.length >= 3 &&
      labels[labels.length - 1].length === 2 &&
      ["co", "com", "net", "org", "gov", "ac", "edu"].includes(
        labels[labels.length - 2],
      );
    return labels.slice(short ? -3 : -2).join(".");
  };
  return site(a) === site(b);
}

/**
 * A public web page (HTML page method): any public host, checked by DNS and
 * pinned like JSON API boards. Up to `redirects` same-site redirects are
 * followed, each one checked again. Returns the body as text.
 */
export async function requestPublicPage(
  endpoint: string,
  fetcher: AtsFetch = fetch,
  options: {
    timeoutMs?: number;
    maxBytes?: number;
    accept: "html" | "text" | "xml";
    redirects?: number;
    /** Runs before every request, redirects included (pacing, budgets). */
    beforeRequest?: () => Promise<void>;
  },
): Promise<{ http: number; bytes: number; data: string; url: string }> {
  let url = endpoint;
  for (let hop = 0; ; hop++) {
    await options.beforeRequest?.();
    const response = await requestAts(
      url,
      fetcher,
      { ...options, publicHost: true },
      options.accept,
    );
    if (!("location" in response))
      return { ...response, data: response.data as string, url };
    const next = new URL(response.location, url);
    if (
      hop >= (options.redirects ?? 3) ||
      next.protocol !== "https:" ||
      !sameSite(next.hostname, new URL(url).hostname)
    )
      throw new ProviderError("REDIRECT_BLOCKED", response.http);
    url = next.href;
  }
}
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
  options: {
    timeoutMs?: number;
    maxBytes?: number;
    publicHost?: boolean;
    /** ETag of our last copy: an unchanged list comes back as notModified. */
    ifNoneMatch?: string | null;
  } = {},
) {
  return requestAts(endpoint, fetcher, options).then(body);
}

/** A JSON POST to an admin-entered host (SAP career sites), checked like a public page. */
export function requestPublicJson(
  endpoint: string,
  json: unknown,
  fetcher: AtsFetch = fetch,
  options: { timeoutMs?: number; maxBytes?: number } = {},
) {
  return requestAts(endpoint, fetcher, {
    ...options,
    publicHost: true,
    json,
  }).then(body);
}

export function requestJobPage(
  board: BoardConfig,
  job: ExtractedJob,
  fetcher: AtsFetch,
  options: { timeoutMs: number; maxBytes: number; publicHost?: boolean },
) {
  const endpoint = jobPageUrl(board, job);
  if (!endpoint) throw new Error("Unapproved job detail URL");
  return requestAts(endpoint, fetcher, options, "job_page").then(body);
}
// Only HTML page boards follow redirects; every other request treats one as blocked.
function body(response: Awaited<ReturnType<typeof requestAts>>): {
  http: number;
  bytes: number;
  data: unknown;
  etag?: string | null;
  notModified?: boolean;
} {
  if ("location" in response)
    throw new ProviderError("REDIRECT_BLOCKED", response.http);
  return response;
}

async function requestAts(
  endpoint: string,
  fetcher: AtsFetch = fetch,
  options: {
    timeoutMs?: number;
    maxBytes?: number;
    publicHost?: boolean;
    json?: unknown;
    ifNoneMatch?: string | null;
  } = {},
  mode: "json" | "job_page" | "html" | "text" | "xml" = "json",
): Promise<
  | {
      http: number;
      bytes: number;
      data: unknown;
      etag?: string | null;
      notModified?: boolean;
    }
  | { http: number; location: string }
> {
  const htmlPage = mode !== "json",
    redirectable = mode === "html" || mode === "text" || mode === "xml";
  const url = new URL(endpoint);
  // JSON API (custom) boards: any public host, checked by DNS below instead of
  // the static allowlist. Every other provider keeps the allowlist.
  const publicHost = options.publicHost === true;
  const sap = htmlPage || publicHost ? null : sapRequest(url);
  const workday = htmlPage || publicHost ? null : workdayRequest(url);
  if (
    url.protocol !== "https:" ||
    (!htmlPage && !publicHost && !sap && !isAllowedAtsHost(url.hostname)) ||
    url.port ||
    url.username ||
    url.password
  )
    throw new Error("Unapproved ATS endpoint");
  if (publicHost) {
    let addresses: string[];
    try {
      addresses = await resolvePublicAddresses(url.hostname);
    } catch (error) {
      if (error instanceof PublicHostError)
        throw new ProviderError("UNSAFE_HOST", null);
      throw error;
    }
    // Connect to the checked address. An injected fetcher (tests) is used as is.
    if (fetcher === fetch) fetcher = pinnedFetch(addresses[0]);
  }
  // Workday answers Node's built-in fetch with 429 on some tenants (Springer
  // Nature, 29 Dec 2026) but serves the same request over plain node:https.
  // An injected fetcher (tests) is used as is.
  if (fetcher === fetch && workdayHost.test(url.hostname))
    fetcher = keepAliveFetch;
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
          headers: {
            Accept:
              mode === "text"
                ? "text/plain"
                : mode === "xml"
                  ? "application/xml, text/xml"
                  : htmlPage
                    ? "text/html"
                    : "application/json",
            ...(options.ifNoneMatch
              ? { "If-None-Match": options.ifNoneMatch }
              : {}),
          },
          ...sap?.init,
          ...workday?.init,
          ...(options.json === undefined
            ? {}
            : {
                method: "POST",
                headers: {
                  Accept: "application/json",
                  "Content-Type": "application/json",
                },
                body: JSON.stringify(options.json),
              }),
          signal: controller.signal,
        },
      ),
      timedOut,
    ]);
    http = response.status;
    if (http === 206 || response.headers.has("Content-Range"))
      throw new ProviderError("INVALID_RESPONSE", http);
    if (http === 304 && options.ifNoneMatch)
      return { http, bytes: 0, data: null, notModified: true };
    if (http >= 300 && http < 400) {
      const location = response.headers.get("location");
      // HTML page boards follow same-site redirects (requestPublicPage).
      if (redirectable && location && http !== 304) return { http, location };
      throw new ProviderError("REDIRECT_BLOCKED", http);
    }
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
        mode === "text" &&
        /^text\/plain(?:\s*;|$)/i.test(
          response.headers.get("content-type") ?? "",
        )
      ) &&
      !(
        mode === "xml" &&
        /^(?:text|application)\/(?:[\w.-]+\+)?xml(?:\s*;|$)/i.test(
          response.headers.get("content-type") ?? "",
        )
      ) &&
      !(
        ((htmlPage && mode !== "xml") || sap?.html) &&
        /^(?:text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(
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
        etag: response.headers.get("etag"),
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
