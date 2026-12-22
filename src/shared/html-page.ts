// "HTML page (custom)": one extraction method for careers pages that list jobs
// in their HTML, with no open API. Each board stores where the list is, how it
// pages and how to read a job from the page: schema.org JobPosting data when
// the page has it, else CSS selectors. Shared by the server and the admin form.
import {
  JsonApiConfigError,
  publicHttpsUrl,
  type JsonApiConfig,
} from "./json-api.ts";

export type HtmlPagePagination = {
  type: "none" | "page" | "offset" | "next_link";
  page_param?: string;
  offset_param?: string;
  first_page?: 0 | 1;
  /** Jobs per page, for offset paging. */
  page_size?: number;
  /** CSS selector of the "next page" link, for next_link paging. */
  next_link_selector?: string;
  max_pages: number;
};
export type HtmlPageSelectors = {
  item: string;
  title: string;
  link: string;
  location?: string;
  date?: string;
  department?: string;
};
export const htmlDateFormats = [
  "iso",
  "relative",
  "dd/mm/yyyy",
  "mm/dd/yyyy",
  "d mmm yyyy",
] as const;
export type HtmlDateFormat = (typeof htmlDateFormats)[number];
export type HtmlPageConfig = {
  list_url: string;
  /** Public careers page shown to admins; defaults to the list URL. */
  board_url?: string;
  pagination: HtmlPagePagination;
  /** newest_first lets a run stop paging once a page holds only known jobs. */
  sort: "newest_first" | "unknown";
  /** auto: JobPosting data if the page has it, else the selectors. */
  mode: "auto" | "jsonld" | "selectors";
  selectors?: HtmlPageSelectors;
  id_from: "url_path_last" | "url_regex" | "attribute";
  /** url_regex: the first capture group of this pattern on the job link. */
  id_regex?: string;
  /** attribute: this attribute of the job item element. */
  id_attribute?: string;
  date_format?: HtmlDateFormat;
  detail?: {
    enabled: boolean;
    description_selector?: string;
    use_jsonld: boolean;
  };
};
export const htmlPageLimits = {
  maxPages: [1, 20] as const,
  pageSize: [1, 200] as const,
  selectorLength: 200,
};
export class HtmlPageConfigError extends JsonApiConfigError {}

const paramPattern = /^[A-Za-z0-9_.[\]-]{1,40}$/;
const attributePattern = /^[A-Za-z][A-Za-z0-9_:-]{0,63}$/;
// Selectors the server's small CSS engine reads: tags, #id, .class, [attr],
// [attr=value], [attr*=value], [attr^=value], [attr$=value], descendant and
// child (>) combinators, and comma lists.
const selectorPattern = /^[A-Za-z0-9_\-#.:[\]="'*^$>, ]+$/;

function fail(message: string): never {
  throw new HtmlPageConfigError(message);
}
function selector(value: unknown, label: string, required = true) {
  if (value === undefined || value === null || value === "") {
    if (required) fail(`Enter the ${label} selector.`);
    return undefined;
  }
  if (
    typeof value !== "string" ||
    value.trim().length > htmlPageLimits.selectorLength ||
    !selectorPattern.test(value.trim())
  )
    fail(
      `The ${label} selector can use tags, #id, .class and [attribute] parts only, up to 200 characters.`,
    );
  return value.trim();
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
    fail(`${label} must be a whole number from ${min} to ${max}.`);
  return number;
}
function param(value: unknown, fallback: string, label: string) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value !== "string" || !paramPattern.test(value))
    fail(
      `${label} can use letters, numbers, dots, dashes and underscores only.`,
    );
  return value;
}
function oneOf<T extends string>(
  value: unknown,
  options: readonly T[],
  fallback: T,
  label: string,
): T {
  if (value === undefined || value === null || value === "") return fallback;
  if (!options.includes(value as T))
    fail(`${label} must be one of: ${options.join(", ")}.`);
  return value as T;
}

const allowedKeys = new Set([
  "list_url",
  "board_url",
  "pagination",
  "sort",
  "mode",
  "selectors",
  "id_from",
  "id_regex",
  "id_attribute",
  "date_format",
  "detail",
]);

/** Validates and normalizes a board's HTML page settings. */
export function validateHtmlPageConfig(raw: unknown): HtmlPageConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    fail("Enter the HTML page settings.");
  const value = raw as Record<string, unknown>;
  for (const key of Object.keys(value))
    if (!allowedKeys.has(key)) fail(`Unknown HTML page setting: ${key}.`);
  const config: HtmlPageConfig = {
    list_url: publicHttpsUrl(value.list_url, "the jobs page URL"),
    pagination: { type: "none", max_pages: 1 },
    sort: oneOf(value.sort, ["newest_first", "unknown"], "unknown", "Order"),
    mode: oneOf(value.mode, ["auto", "jsonld", "selectors"], "auto", "Mode"),
    id_from: oneOf(
      value.id_from,
      ["url_path_last", "url_regex", "attribute"],
      "url_path_last",
      "Job ID source",
    ),
  };
  if (value.board_url)
    config.board_url = publicHttpsUrl(value.board_url, "the careers page URL");
  const p = (value.pagination ?? { type: "none" }) as Record<string, unknown>;
  if (typeof p !== "object" || Array.isArray(p))
    fail("Choose how the list pages.");
  const type = oneOf(
    p.type,
    ["none", "page", "offset", "next_link"],
    "none",
    "Paging",
  );
  const maxPages =
    type === "none"
      ? 1
      : integer(p.max_pages ?? 5, htmlPageLimits.maxPages, "Maximum pages");
  config.pagination =
    type === "page"
      ? {
          type,
          page_param: param(p.page_param, "page", "Page parameter"),
          first_page: integer(p.first_page ?? 1, [0, 1], "First page") as 0 | 1,
          max_pages: maxPages,
        }
      : type === "offset"
        ? {
            type,
            offset_param: param(p.offset_param, "offset", "Offset parameter"),
            page_size: integer(
              p.page_size ?? 20,
              htmlPageLimits.pageSize,
              "Page size",
            ),
            max_pages: maxPages,
          }
        : type === "next_link"
          ? {
              type,
              next_link_selector: selector(
                p.next_link_selector,
                "next page link",
              ),
              max_pages: maxPages,
            }
          : { type, max_pages: 1 };
  if (value.selectors !== undefined && value.selectors !== null) {
    const s = value.selectors as Record<string, unknown>;
    if (typeof s !== "object" || Array.isArray(s)) fail("Enter the selectors.");
    for (const key of Object.keys(s))
      if (
        !["item", "title", "link", "location", "date", "department"].includes(
          key,
        )
      )
        fail(`Unknown selector: ${key}.`);
    config.selectors = {
      item: selector(s.item, "job item")!,
      title: selector(s.title, "title")!,
      link: selector(s.link, "job link")!,
      ...(s.location ? { location: selector(s.location, "location") } : {}),
      ...(s.date ? { date: selector(s.date, "date") } : {}),
      ...(s.department
        ? { department: selector(s.department, "department") }
        : {}),
    };
  }
  if (config.mode === "selectors" && !config.selectors)
    fail("Selector mode needs the job item, title and link selectors.");
  if (config.id_from === "url_regex") {
    if (
      typeof value.id_regex !== "string" ||
      !value.id_regex ||
      value.id_regex.length > 200
    )
      fail("Enter the job ID pattern, up to 200 characters.");
    let pattern: RegExp;
    try {
      pattern = new RegExp(value.id_regex);
    } catch {
      fail("The job ID pattern is not a valid regular expression.");
    }
    // A capture group is required; nested quantifiers are refused (slow patterns).
    if (
      !/\((?!\?)/.test(value.id_regex) ||
      /[+*}]\)?[+*{]/.test(value.id_regex)
    )
      fail(
        "The job ID pattern needs one (capture group) and no nested repeats.",
      );
    void pattern;
    config.id_regex = value.id_regex;
  }
  if (config.id_from === "attribute") {
    if (
      typeof value.id_attribute !== "string" ||
      !attributePattern.test(value.id_attribute)
    )
      fail("Enter the attribute that holds the job ID, like data-job-id.");
    config.id_attribute = value.id_attribute;
  }
  if (value.date_format)
    config.date_format = oneOf(
      value.date_format,
      htmlDateFormats,
      "iso",
      "Date format",
    );
  if (value.detail !== undefined && value.detail !== null) {
    const d = value.detail as Record<string, unknown>;
    if (typeof d !== "object" || Array.isArray(d))
      fail("Enter the job page settings.");
    config.detail = {
      enabled: d.enabled === true,
      use_jsonld: d.use_jsonld !== false,
      ...(d.description_selector
        ? {
            description_selector: selector(
              d.description_selector,
              "description",
            ),
          }
        : {}),
    };
  }
  return config;
}

/** The URL of page `index` (0-based) for page and offset paging. */
export function htmlPageUrl(config: HtmlPageConfig, index: number) {
  const url = new URL(config.list_url),
    p = config.pagination;
  if (index === 0 && (p.type === "none" || p.type === "next_link"))
    return url.href;
  if (p.type === "page")
    url.searchParams.set(
      p.page_param ?? "page",
      String((p.first_page ?? 1) + index),
    );
  if (p.type === "offset")
    url.searchParams.set(
      p.offset_param ?? "offset",
      String(index * (p.page_size ?? 20)),
    );
  return url.href;
}

/** The 0-based page index of a list URL built by htmlPageUrl, or null. */
export function htmlPageIndex(config: HtmlPageConfig, url: URL) {
  const p = config.pagination;
  if (p.type === "none" || p.type === "next_link") return null;
  const raw = url.searchParams.get(
    p.type === "page" ? (p.page_param ?? "page") : (p.offset_param ?? "offset"),
  );
  if (raw === null) return 0;
  if (!/^\d{1,9}$/.test(raw)) return null;
  const n = Number(raw);
  if (p.type === "page")
    return n - (p.first_page ?? 1) >= 0 ? n - (p.first_page ?? 1) : null;
  return n % (p.page_size ?? 20) === 0 ? n / (p.page_size ?? 20) : null;
}

/** Either custom method's settings. */
export type SourceConfig = JsonApiConfig | HtmlPageConfig;
export function isHtmlPageConfig(
  config: SourceConfig,
): config is HtmlPageConfig {
  return "mode" in config && "id_from" in config;
}
