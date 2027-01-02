// "JSON API (custom)": one extraction method for any career page that loads its
// jobs from an open JSON API. Each board stores where the list is, how it pages
// and which field holds what. Shared by the server (validation, extraction) and
// the admin board form.

export const jsonApiFieldKeys = [
  "id",
  "title",
  "location",
  "description_html",
  "description_text",
  "url",
  "apply_url",
  "posted_at",
  "updated_at",
  "employment_type",
  "department",
] as const;
export type JsonApiField = (typeof jsonApiFieldKeys)[number];
export const jsonApiFieldLabels: Record<JsonApiField, string> = {
  id: "Job ID",
  title: "Title",
  location: "Location",
  description_html: "Description (HTML)",
  description_text: "Description (plain text)",
  url: "Job page link",
  apply_url: "Apply link",
  posted_at: "Posted date",
  updated_at: "Updated date",
  employment_type: "Employment type",
  department: "Department",
};
export type JsonApiPagination = {
  type: "none" | "page" | "offset";
  page_param?: string;
  size_param?: string;
  offset_param?: string;
  first_page?: 0 | 1;
  page_size: number;
  max_pages: number;
};
export type JsonApiExcludeRule = {
  path: string;
  op: "present" | "equals" | "not_equals";
  value?: string;
};
export type JsonApiConfig = {
  list_url: string;
  /** Public careers page shown to admins; defaults to the list URL. */
  board_url?: string;
  pagination: JsonApiPagination;
  /** Dot path to the jobs array; "" when the response itself is the array. */
  records_path: string;
  /** Dot path to the total job count, when the API reports one. */
  total_path?: string;
  fields: Partial<Record<JsonApiField, string>> & { id: string; title: string };
  exclude?: JsonApiExcludeRule[];
  /** Hosts whose job pages may be read for a structured posting date. */
  detail_hosts?: string[];
  /**
   * A per-job JSON request for what the list lacks (31 Dec 2026: Eightfold
   * lists such as Qualcomm and Ford carry no description). url holds {id};
   * its host is the list's host or a detail host. Read for new jobs only.
   */
  detail?: JsonApiDetail;
  /** newest_first lets a run stop paging once a page holds only known jobs. */
  sort?: "newest_first" | "unknown";
};
export type JsonApiDetail = {
  url: string;
  description_path: string;
  /** Plain text instead of HTML. */
  description_is_text?: boolean;
  /** Public job page link, when the list has none or a relative one. */
  url_path?: string;
};
export const jsonApiLimits = {
  pageSize: [1, 200] as const,
  maxPages: [1, 50] as const,
  excludeRules: 5,
  detailHosts: 3,
  pathLength: 200,
  pathSegments: 8,
};

export class JsonApiConfigError extends Error {}

const forbiddenSegments = new Set(["__proto__", "constructor", "prototype"]);
const segmentPattern = /^[A-Za-z0-9_$@-]{1,64}$/;
const paramPattern = /^[A-Za-z0-9_.[\]-]{1,40}$/;
const hostPattern =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;

/** Splits a plain dot path ("data", "location.city", "locations.0.name"). */
export function parsePath(path: string, allowEmpty = false): string[] {
  if (typeof path !== "string")
    throw new JsonApiConfigError("Paths must be text.");
  const trimmed = path.trim();
  if (!trimmed) {
    if (allowEmpty) return [];
    throw new JsonApiConfigError("Enter a field path.");
  }
  if (trimmed.length > jsonApiLimits.pathLength)
    throw new JsonApiConfigError("Paths can be at most 200 characters.");
  const segments = trimmed.split(".");
  if (segments.length > jsonApiLimits.pathSegments)
    throw new JsonApiConfigError("Paths can have at most 8 parts.");
  for (const segment of segments) {
    if (!segmentPattern.test(segment))
      throw new JsonApiConfigError(
        `"${trimmed}" is not a plain dot path. Use names and numbers separated by dots, like data or locations.0.name.`,
      );
    if (forbiddenSegments.has(segment))
      throw new JsonApiConfigError(`"${segment}" is not allowed in a path.`);
  }
  return segments;
}

/** Reads a value by dot path; numeric parts index arrays. Never evaluates code. */
export function readPath(value: unknown, path: string | string[]): unknown {
  const segments = Array.isArray(path) ? path : parsePath(path, true);
  let current: unknown = value;
  for (const segment of segments) {
    if (forbiddenSegments.has(segment)) return undefined;
    if (Array.isArray(current)) {
      if (!/^\d{1,6}$/.test(segment)) return undefined;
      current = current[Number(segment)];
    } else if (current !== null && typeof current === "object") {
      if (!Object.hasOwn(current, segment)) return undefined;
      current = (current as Record<string, unknown>)[segment];
    } else return undefined;
  }
  return current;
}

function text(value: unknown, label: string, max = 2048) {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new JsonApiConfigError(`Enter ${label}.`);
  return value.trim();
}

/** HTTPS URL without credentials, port, fragment, IP address or localhost. */
export function publicHttpsUrl(value: unknown, label: string) {
  const raw = text(value, label);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new JsonApiConfigError(`${label} must be a complete URL.`);
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.hash ||
    /[\s\\]/.test(raw)
  )
    throw new JsonApiConfigError(
      `${label} must be an https link without a login, port or # part.`,
    );
  const host = url.hostname.toLowerCase();
  if (
    !hostPattern.test(host) ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  )
    throw new JsonApiConfigError(
      `${label} must use a public domain name, not an IP address or local name.`,
    );
  return url.href;
}

function param(value: unknown, fallback: string, label: string) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value !== "string" || !paramPattern.test(value))
    throw new JsonApiConfigError(
      `${label} can use letters, numbers, dots, dashes and underscores only.`,
    );
  return value;
}

function integer(
  value: unknown,
  [min, max]: readonly [number, number],
  label: string,
) {
  const number = typeof value === "string" ? Number(value) : value;
  if (
    typeof number !== "number" ||
    !Number.isSafeInteger(number) ||
    number < min ||
    number > max
  )
    throw new JsonApiConfigError(
      `${label} must be a whole number from ${min} to ${max}.`,
    );
  return number;
}

const allowedKeys = new Set([
  "list_url",
  "board_url",
  "pagination",
  "records_path",
  "total_path",
  "fields",
  "exclude",
  "detail_hosts",
  "detail",
  "sort",
]);

/** Validates and normalizes a board's JSON API settings. Throws JsonApiConfigError. */
export function validateJsonApiConfig(raw: unknown): JsonApiConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new JsonApiConfigError("Enter the JSON API settings.");
  const value = raw as Record<string, unknown>;
  for (const key of Object.keys(value))
    if (!allowedKeys.has(key))
      throw new JsonApiConfigError(`Unknown JSON API setting: ${key}.`);
  const config: JsonApiConfig = {
    list_url: publicHttpsUrl(value.list_url, "the jobs list URL"),
    pagination: { type: "none", page_size: 100, max_pages: 1 },
    records_path: "",
    fields: { id: "", title: "" },
  };
  if (
    value.board_url !== undefined &&
    value.board_url !== null &&
    value.board_url !== ""
  )
    config.board_url = publicHttpsUrl(value.board_url, "the careers page URL");

  const p = value.pagination;
  if (!p || typeof p !== "object" || Array.isArray(p))
    throw new JsonApiConfigError("Choose how the list pages.");
  const pg = p as Record<string, unknown>;
  if (!["none", "page", "offset"].includes(pg.type as string))
    throw new JsonApiConfigError("Paging must be none, page or offset.");
  const type = pg.type as JsonApiPagination["type"];
  const pageSize = integer(
    pg.page_size ?? 100,
    jsonApiLimits.pageSize,
    "Page size",
  );
  config.pagination =
    type === "none"
      ? { type, page_size: pageSize, max_pages: 1 }
      : type === "page"
        ? {
            type,
            page_param: param(pg.page_param, "page", "Page parameter"),
            ...(pg.size_param
              ? { size_param: param(pg.size_param, "size", "Size parameter") }
              : {}),
            first_page: integer(pg.first_page ?? 1, [0, 1], "First page") as
              0 | 1,
            page_size: pageSize,
            max_pages: integer(
              pg.max_pages ?? 10,
              jsonApiLimits.maxPages,
              "Maximum pages",
            ),
          }
        : {
            type,
            offset_param: param(pg.offset_param, "offset", "Offset parameter"),
            ...(pg.size_param
              ? { size_param: param(pg.size_param, "limit", "Size parameter") }
              : {}),
            page_size: pageSize,
            max_pages: integer(
              pg.max_pages ?? 10,
              jsonApiLimits.maxPages,
              "Maximum pages",
            ),
          };

  config.records_path = parsePath(
    typeof value.records_path === "string" ? value.records_path : "",
    true,
  ).join(".");
  if (
    value.total_path !== undefined &&
    value.total_path !== null &&
    value.total_path !== ""
  )
    config.total_path = parsePath(value.total_path as string).join(".");

  const f = value.fields;
  if (!f || typeof f !== "object" || Array.isArray(f))
    throw new JsonApiConfigError("Map at least the job ID and title fields.");
  const fields = {} as JsonApiConfig["fields"];
  for (const [key, path] of Object.entries(f as Record<string, unknown>)) {
    if (!(jsonApiFieldKeys as readonly string[]).includes(key))
      throw new JsonApiConfigError(`Unknown field: ${key}.`);
    if (path === undefined || path === null || path === "") continue;
    fields[key as JsonApiField] = parsePath(path as string).join(".");
  }
  if (!fields.id || !fields.title)
    throw new JsonApiConfigError("Map the job ID and title fields.");
  config.fields = fields;

  if (value.exclude !== undefined && value.exclude !== null) {
    if (
      !Array.isArray(value.exclude) ||
      value.exclude.length > jsonApiLimits.excludeRules
    )
      throw new JsonApiConfigError("Use at most 5 skip rules.");
    const rules: JsonApiExcludeRule[] = [];
    for (const rule of value.exclude) {
      if (!rule || typeof rule !== "object" || Array.isArray(rule))
        throw new JsonApiConfigError(
          "Each skip rule needs a field path and a check.",
        );
      const r = rule as Record<string, unknown>;
      if (!["present", "equals", "not_equals"].includes(r.op as string))
        throw new JsonApiConfigError(
          "A skip rule check must be present, equals or not_equals.",
        );
      const op = r.op as JsonApiExcludeRule["op"];
      const path = parsePath(r.path as string).join(".");
      if (op === "present") rules.push({ path, op });
      else {
        if (typeof r.value !== "string" || r.value.length > 200)
          throw new JsonApiConfigError(
            "Enter the value to compare, up to 200 characters.",
          );
        rules.push({ path, op, value: r.value });
      }
    }
    if (rules.length) config.exclude = rules;
  }

  if (value.detail_hosts !== undefined && value.detail_hosts !== null) {
    if (
      !Array.isArray(value.detail_hosts) ||
      value.detail_hosts.length > jsonApiLimits.detailHosts
    )
      throw new JsonApiConfigError("Use at most 3 job page hosts.");
    const hosts = value.detail_hosts.map((host) => {
      const h = typeof host === "string" ? host.trim().toLowerCase() : "";
      if (!hostPattern.test(h) || h === "localhost" || h.endsWith(".localhost"))
        throw new JsonApiConfigError(
          "Job page hosts must be public domain names.",
        );
      return h;
    });
    if (hosts.length) config.detail_hosts = [...new Set(hosts)];
  }
  if (value.detail !== undefined && value.detail !== null) {
    const d = value.detail as Record<string, unknown>;
    if (typeof d !== "object" || Array.isArray(d))
      throw new JsonApiConfigError("Enter the job detail settings.");
    for (const key of Object.keys(d))
      if (
        ![
          "url",
          "description_path",
          "description_is_text",
          "url_path",
        ].includes(key)
      )
        throw new JsonApiConfigError(`Unknown job detail setting: ${key}.`);
    if (typeof d.url !== "string" || !d.url.includes("{id}"))
      throw new JsonApiConfigError("The job detail URL must contain {id}.");
    const sample = new URL(
      publicHttpsUrl(d.url.replaceAll("{id}", "0"), "the job detail URL"),
    );
    const host = sample.hostname.toLowerCase();
    if (
      host !== new URL(config.list_url).hostname &&
      !config.detail_hosts?.includes(host)
    )
      throw new JsonApiConfigError(
        "The job detail URL must use the list's host or a job page host.",
      );
    config.detail = {
      url: d.url.trim(),
      description_path: parsePath(d.description_path as string).join("."),
      ...(d.description_is_text === true ? { description_is_text: true } : {}),
      ...(d.url_path
        ? { url_path: parsePath(d.url_path as string).join(".") }
        : {}),
    };
  }
  if (value.sort !== undefined && value.sort !== null && value.sort !== "") {
    if (value.sort !== "newest_first" && value.sort !== "unknown")
      throw new JsonApiConfigError("Order must be newest_first or unknown.");
    if (value.sort === "newest_first") config.sort = "newest_first";
  }
  return config;
}

/** The detail request URL of one job, or null when the board has none. */
export function jsonApiDetailUrl(
  config: JsonApiConfig | null | undefined,
  id: string,
) {
  if (!config?.detail || !id || id.length > 200) return null;
  return config.detail.url.replaceAll("{id}", encodeURIComponent(id));
}

/**
 * A link field as an absolute https URL: a path such as "/careers/job/12"
 * is read against the list's address (31 Dec 2026: Eightfold lists give
 * paths, so those jobs had no apply link).
 */
export function jsonApiAbsoluteUrl(config: JsonApiConfig, value: unknown) {
  if (typeof value !== "string") return value;
  const raw = value.trim();
  if (!raw.startsWith("/") || raw.startsWith("//")) return value;
  return new URL(raw, config.list_url).href;
}

/** The URL of page `index` (0-based) of the jobs list. */
export function jsonApiPageUrl(config: JsonApiConfig, index: number) {
  const url = new URL(config.list_url),
    p = config.pagination;
  if (p.type === "page")
    url.searchParams.set(
      p.page_param ?? "page",
      String((p.first_page ?? 1) + index),
    );
  if (p.type === "offset")
    url.searchParams.set(
      p.offset_param ?? "offset",
      String(index * p.page_size),
    );
  if (p.type !== "none" && p.size_param)
    url.searchParams.set(p.size_param, String(p.page_size));
  return url.href;
}

/** The 0-based page index of a list URL built by jsonApiPageUrl, or null. */
export function jsonApiPageIndex(config: JsonApiConfig, url: URL) {
  const p = config.pagination;
  if (p.type === "none") return 0;
  const raw = url.searchParams.get(
    p.type === "page" ? (p.page_param ?? "page") : (p.offset_param ?? "offset"),
  );
  if (raw === null || !/^\d{1,9}$/.test(raw)) return null;
  const n = Number(raw);
  if (p.type === "page")
    return n - (p.first_page ?? 1) >= 0 ? n - (p.first_page ?? 1) : null;
  return n % p.page_size === 0 ? n / p.page_size : null;
}

export function jsonApiExcluded(config: JsonApiConfig, record: unknown) {
  for (const rule of config.exclude ?? []) {
    const value = readPath(record, rule.path);
    if (rule.op === "present") {
      if (
        (typeof value === "string" && value !== "") ||
        typeof value === "number" ||
        value === true
      )
        return true;
    } else if (rule.op === "equals") {
      if (value !== undefined && value !== null && String(value) === rule.value)
        return true;
    } else if (value !== undefined && String(value) !== rule.value) return true;
  }
  return false;
}

export type JsonApiPreset = {
  id: string;
  label: string;
  /** Returns the board for a matching careers URL, an error message, or null. */
  match(url: URL):
    | {
        board_identifier: string;
        board_url: string;
        source_config: JsonApiConfig;
      }
    | { error: string }
    | null;
};

/** Capgemini's country job search pages read the open cg-jobstream API. */
export function capgeminiPreset(country: string): JsonApiConfig {
  const cc = country.toLowerCase();
  return {
    list_url: `https://cg-jobstream-api.azurewebsites.net/api/job-search?country_code=${encodeURIComponent(cc)}`,
    board_url:
      cc === "us-en"
        ? "https://www.capgemini.com/us-en/join-us/?page=1&size=11&country_code=us-en"
        : `https://www.capgemini.com/${encodeURIComponent(cc)}/careers/join-capgemini/job-search/?page=1&size=11&country_code=${encodeURIComponent(cc)}`,
    pagination: {
      type: "page",
      page_param: "page",
      size_param: "size",
      first_page: 1,
      page_size: 100,
      max_pages: 41,
    },
    records_path: "data",
    total_path: "count",
    fields: {
      id: "id",
      title: "title",
      location: "location",
      description_html: "description",
      url: "wp_url",
      apply_url: "apply_job_url",
      employment_type: "contract_type",
    },
    exclude: [
      { path: "deleted_at", op: "present" },
      { path: "wp_deleted_at", op: "present" },
      { path: "status", op: "not_equals", value: "1" },
    ],
    detail_hosts: ["www.capgemini.com", "careers.capgemini.com"],
  };
}

export const jsonApiPresets: JsonApiPreset[] = [
  {
    id: "capgemini",
    label: "Capgemini country job search",
    match(url) {
      if (url.hostname !== "www.capgemini.com") return null;
      const segments = url.pathname.replace(/\/+$/, "").slice(1).split("/");
      const country = segments[0];
      const countryPage =
        (country === "us-en" &&
          segments.length === 2 &&
          segments[1] === "join-us") ||
        (country === "in-en" &&
          segments.length === 4 &&
          segments[1] === "careers" &&
          segments[2] === "join-capgemini" &&
          segments[3] === "job-search");
      if (
        !countryPage ||
        !/^[a-z]{2}-[a-z]{2}$/i.test(country) ||
        url.searchParams.get("country_code")?.toLowerCase() !==
          country.toLowerCase()
      )
        return {
          error:
            "Enter a Capgemini country job-search page with a matching country_code.",
        };
      const config = capgeminiPreset(country);
      return {
        board_identifier: "capgemini-" + country.toLowerCase(),
        board_url: config.board_url!,
        source_config: config,
      };
    },
  },
];

export const jsonApiIdentifierPattern =
  /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
