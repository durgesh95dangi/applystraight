import {
  oracleHost,
  oracleBoardPath,
  oracleSearchPath,
  oraclePage,
} from "./oracle-careers.ts";
import { sapBoards, sapPath } from "./sap-boards.ts";
import { careerSiteHost, careerSitePattern } from "./career-site.ts";
import {
  JsonApiConfigError,
  jsonApiIdentifierPattern,
  jsonApiPageUrl,
  jsonApiPresets,
  publicHttpsUrl,
  validateJsonApiConfig,
  type JsonApiConfig,
} from "./json-api.ts";
import {
  HtmlPageConfigError,
  htmlPageUrl,
  validateHtmlPageConfig,
  type HtmlPageConfig,
  type SourceConfig,
} from "./html-page.ts";
export const atsProviderIds = [
  "greenhouse",
  "lever",
  "ashby",
  "workable",
  "teamtailor",
  "smartrecruiters",
  "recruitee",
  "bamboohr",
  "successfactors",
  "successfactors_site",
  "oracle",
  "workday",
  "rippling",
  "gem",
  "json_api",
  "html_page",
] as const;
/** Methods whose boards carry their own settings (source_config). */
export const customProviderIds = ["json_api", "html_page"] as const;
export function isCustomProvider(provider: string) {
  return (customProviderIds as readonly string[]).includes(provider);
}
export type Provider = (typeof atsProviderIds)[number];
export const leverPageSize = 50;
// Workday boards are identified as "{host}.{wdN}/{tenant}/{site}", for example
// "redhat.wd5/redhat/jobs" for https://redhat.wd5.myworkdayjobs.com/jobs. The
// tenant in the API path is usually the host label with "-" written as "_"
// (osv-chegg.wd5/osv_chegg/Chegg), so it is part of the identifier.
export const workdayPageSize = 20;
const workdayIdentifierPattern =
  /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.(wd\d{1,3})\/([A-Za-z0-9][A-Za-z0-9_-]{0,63})\/([A-Za-z0-9][A-Za-z0-9_-]{0,127})$/;
export function workdayParts(id: string) {
  const match = workdayIdentifierPattern.exec(id);
  if (!match) return null;
  const [, host, pod, tenant, site] = match;
  return {
    host: `${host}.${pod}.myworkdayjobs.com`,
    tenant,
    site,
  };
}
function workdayPart(id: string, key: "host" | "tenant" | "site") {
  const parts = workdayParts(id);
  if (!parts)
    throw new AtsError(400, "INVALID_IDENTIFIER", "Invalid Workday board.");
  return parts[key];
}
export const atsRegionIds = ["global", "eu", "na", "au"] as const;
export type ApiRegion = (typeof atsRegionIds)[number];
export type ConnectionStatus = "untested" | "connected" | "failed";
export type BoardConfig = {
  provider: Provider;
  board_identifier: string;
  api_region: ApiRegion;
  /** Custom method settings: JSON API or HTML page; other boards have none. */
  source_config?: SourceConfig | null;
};
export type BoardInput = BoardConfig & {
  company_id: string;
  board_name: string;
  board_url: string;
  is_enabled: boolean;
};
export type ConnectionResult = {
  status: "connected" | "failed";
  provider: Provider;
  board_identifier: string;
  http_status: number | null;
  job_count: number | null;
  response_time_ms: number;
  tested_at: string;
  error_code: string | null;
  error_message: string | null;
  /** JSON API boards: the first mapped records, to check the field map. */
  preview?: {
    id: string;
    title: string;
    location: string | null;
    url: string | null;
    posted_at: string | null;
  }[];
  /** HTML page boards: the page links to this supported ATS board instead. */
  suggestion?: {
    provider: Provider;
    label: string;
    board_identifier: string;
    api_region: ApiRegion;
    board_url: string;
  };
};
export type CompanyBoard = BoardInput & {
  stored_job_count?: number;
  last_ingestion?: {
    id: string;
    status: string;
    started_at: string;
    completed_at: string | null;
    new_jobs: number;
    updated_jobs: number;
    unchanged_jobs: number;
    snapshot_complete: boolean;
  } | null;
  id: string;
  company_name: string;
  company_status: "active" | "inactive";
  api_url: string;
  /** Result of the latest connection test only; use `status` for the board. */
  connection_status: ConnectionStatus;
  status: BoardStatus;
  last_tested_at: string | null;
  last_successful_test_at: string | null;
  last_error_code: string | null;
  last_error_message: string | null;
  last_test_job_count: number | null;
  last_http_status: number | null;
  last_response_time_ms: number | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  version: number;
};
/**
 * One status per board, derived in the database (public.board_status):
 * not_verified: added, its connection test never passed;
 * verified: test passed, no fetch yet;
 * connected: the latest fetch worked (the lasting state);
 * disconnected: the latest fetch failed, or a test failed after it worked.
 * Every board but a not-verified one is fetched, so disconnected boards retry.
 */
export const boardStatusIds = [
  "not_verified",
  "verified",
  "connected",
  "disconnected",
] as const;
export type BoardStatus = (typeof boardStatusIds)[number];
export const boardStatusLabels: Record<BoardStatus, string> = {
  not_verified: "Not verified",
  verified: "Verified",
  connected: "Connected",
  disconnected: "Disconnected",
};
/** One line per status, shown as the badge's tooltip. */
export const boardStatusHelp: Record<BoardStatus, string> = {
  not_verified:
    "Added, but its connection test hasn't passed yet. It's tested again by itself.",
  verified: "The test passed. Its first job fetch is queued.",
  connected: "The latest job fetch worked. This is the normal state.",
  disconnected: "The latest job fetch failed. The daily sync keeps trying.",
};
export type BoardSummary = {
  total: number;
  enabled: number;
} & Record<BoardStatus, number>;
/** Enabled boards of active companies, each counted once by its latest sync run. */
export type MethodActivity = {
  companies: number;
  boards: number;
  ok_24h: number;
  partial_24h: number;
  failed_24h: number;
  not_fetched_24h: number;
  /** Boards with any fetch that worked (completed or partial), ever. */
  ever_ok: number;
  /** Boards whose connection test passed at some point. */
  verified: number;
};
/**
 * One status per method (ATS). Disconnected only when every board fetched in
 * the last 24 hours failed: one working career page keeps the method connected.
 * With no fetch in 24 hours: connected if any board ever fetched, else verified
 * if any board passed its test, else not verified.
 */
export function methodStatus(
  summary: BoardSummary | undefined,
  activity: MethodActivity | undefined,
): { label: string; tone: "success" | "neutral"; status: BoardStatus | null } {
  if (!summary?.total)
    return { label: "No boards", tone: "neutral", status: null };
  let status: BoardStatus;
  const ok = activity ? activity.ok_24h + activity.partial_24h : 0,
    failed = activity?.failed_24h ?? 0;
  if (ok > 0) status = "connected";
  else if (failed > 0) status = "disconnected";
  else if (activity ? activity.ever_ok > 0 : summary.connected > 0)
    status = "connected";
  else if (
    activity
      ? activity.verified > 0
      : summary.verified + summary.connected + summary.disconnected > 0
  )
    status = "verified";
  else status = "not_verified";
  return {
    label: boardStatusLabels[status],
    tone: status === "connected" ? "success" : "neutral",
    status,
  };
}
export type BoardList = {
  items: CompanyBoard[];
  summary: BoardSummary;
  providers: Record<Provider, BoardSummary>;
  total: number;
  page: number;
  page_size: number;
  pages: number;
};
export class AtsError extends Error {
  status: number;
  code: string;
  board?: { id: string; company_id: string; company_name: string };
  retryAfter?: number;
  constructor(
    status: number,
    code: string,
    message: string,
    retryAfter?: number,
  ) {
    super(message);
    this.retryAfter = retryAfter;
    this.status = status;
    this.code = code;
  }
}
export interface ProviderAdapter {
  capabilities: {
    pagination: boolean;
    multiple_locations: boolean;
    workplace: boolean;
    employment: boolean;
    compensation: boolean;
    publication_timestamp: boolean;
    modification_timestamp: boolean;
    regional: boolean;
  };
  id: Provider;
  label: string;
  domains: readonly string[];
  regions: readonly ApiRegion[];
  subdomainHosted?: boolean;
  apiHost: (region: ApiRegion, identifier?: string) => string;
  apiPath: (identifier: string) => string;
  boardHost: (region: ApiRegion, identifier?: string) => string;
  boardUrl?: (config: BoardConfig) => string;
  validateResponse: (value: unknown) => number | null;
  extractionEndpoint?: (config: BoardConfig) => string;
}
function objectValue(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function arrayField(value: unknown, key: string) {
  const record = objectValue(value),
    items = record ? record[key] : undefined;
  return Array.isArray(items) ? items : null;
}
function jobsArray(value: unknown) {
  return arrayField(value, "jobs");
}
function validJobs(
  jobs: unknown[] | null,
  valid: (job: Record<string, unknown>) => boolean,
) {
  return jobs &&
    jobs.every(
      (job) =>
        job !== null &&
        typeof job === "object" &&
        !Array.isArray(job) &&
        valid(job as Record<string, unknown>),
    )
    ? jobs.length
    : null;
}
export const providers: Record<Provider, ProviderAdapter> = {
  oracle: {
    id: "oracle",
    label: "Oracle Recruiting",
    regions: ["global"],
    domains: [oracleHost],
    capabilities: {
      pagination: true,
      multiple_locations: false,
      workplace: false,
      employment: false,
      compensation: false,
      publication_timestamp: false,
      modification_timestamp: false,
      regional: false,
    },
    apiHost: () => oracleHost,
    apiPath: () => oracleSearchPath(),
    boardHost: () => oracleHost,
    boardUrl: () => "https://" + oracleHost + oracleBoardPath + "/jobs",
    extractionEndpoint: () =>
      "https://" + oracleHost + oracleSearchPath(0, 200),
    validateResponse: (v) => oraclePage(v)?.total ?? null,
  },
  successfactors: {
    id: "successfactors",
    label: "SAP SuccessFactors",
    domains: Object.values(sapBoards).map((b) => b.host),
    regions: ["global"],
    capabilities: {
      pagination: true,
      multiple_locations: false,
      workplace: false,
      employment: false,
      compensation: false,
      publication_timestamp: false,
      modification_timestamp: false,
      regional: false,
    },
    apiHost: (_, id = "") => sapBoards[id].host,
    apiPath: sapPath,
    boardHost: (_, id = "") => sapBoards[id].host,
    boardUrl: (c) =>
      "https://" + sapBoards[c.board_identifier].host + "/search/",
    extractionEndpoint: (c) => apiEndpoint(c),
    validateResponse: (v) => {
      const r = objectValue(v);
      return r && Array.isArray(r.rows) && typeof r.total === "number"
        ? r.total
        : null;
    },
  },
  // Any employer on SAP Career Site Builder: the identifier is the careers
  // domain. Listing and India filter: server/ats/extraction/successfactors-site.ts.
  successfactors_site: {
    id: "successfactors_site",
    label: "SAP Career Site (by domain)",
    domains: [],
    regions: ["global"],
    capabilities: {
      pagination: true,
      multiple_locations: true,
      workplace: false,
      employment: false,
      compensation: false,
      publication_timestamp: true,
      modification_timestamp: false,
      regional: false,
    },
    apiHost: (_, id = "") => id,
    apiPath: () => "/sitemap.xml",
    boardHost: (_, id = "") => id,
    boardUrl: (config) => "https://" + config.board_identifier + "/",
    extractionEndpoint: (config) => apiEndpoint(config),
    // The connection test finds the list itself (server/ats/tester.ts).
    validateResponse: () => null,
  },
  greenhouse: {
    capabilities: {
      pagination: false,
      multiple_locations: true,
      workplace: false,
      employment: false,
      compensation: false,
      publication_timestamp: true,
      modification_timestamp: true,
      regional: true,
    },
    id: "greenhouse",
    label: "Greenhouse",
    domains: [
      "boards.greenhouse.io",
      "job-boards.greenhouse.io",
      "boards.eu.greenhouse.io",
      "job-boards.eu.greenhouse.io",
    ],
    regions: ["global", "eu"],
    apiHost: (region) =>
      region === "eu"
        ? "boards-api.eu.greenhouse.io"
        : "boards-api.greenhouse.io",
    extractionEndpoint: (config) => apiEndpoint(config) + "?content=true",
    apiPath: (id) => `/v1/boards/${encodeURIComponent(id)}/jobs`,
    boardHost: (region) =>
      region === "eu"
        ? "job-boards.eu.greenhouse.io"
        : "job-boards.greenhouse.io",
    validateResponse: (value) =>
      validJobs(
        jobsArray(value),
        (job) =>
          (typeof job.id === "number" || typeof job.id === "string") &&
          typeof job.title === "string",
      ),
  },
  lever: {
    capabilities: {
      pagination: true,
      multiple_locations: true,
      workplace: true,
      employment: true,
      compensation: true,
      publication_timestamp: false,
      modification_timestamp: false,
      regional: true,
    },
    id: "lever",
    label: "Lever",
    domains: ["jobs.lever.co", "jobs.eu.lever.co"],
    regions: ["global", "eu"],
    apiHost: (region) => (region === "eu" ? "api.eu.lever.co" : "api.lever.co"),
    extractionEndpoint: (config) => apiEndpoint(config),
    apiPath: (id) => `/v0/postings/${encodeURIComponent(id)}?mode=json`,
    boardHost: (region) =>
      region === "eu" ? "jobs.eu.lever.co" : "jobs.lever.co",
    validateResponse: (value) =>
      validJobs(
        Array.isArray(value) ? value : null,
        (job) => typeof job.id === "string" && typeof job.text === "string",
      ),
  },
  ashby: {
    capabilities: {
      pagination: false,
      multiple_locations: true,
      workplace: true,
      employment: true,
      compensation: true,
      publication_timestamp: true,
      modification_timestamp: false,
      regional: false,
    },
    id: "ashby",
    label: "Ashby",
    domains: ["jobs.ashbyhq.com"],
    regions: ["global"],
    apiHost: () => "api.ashbyhq.com",
    extractionEndpoint: (config) =>
      apiEndpoint(config) + "?includeCompensation=true",
    apiPath: (id) => `/posting-api/job-board/${encodeURIComponent(id)}`,
    boardHost: () => "jobs.ashbyhq.com",
    validateResponse: (value) =>
      validJobs(
        jobsArray(value),
        (job) =>
          typeof job.title === "string" && typeof job.jobUrl === "string",
      ),
  },
  workable: {
    capabilities: {
      pagination: false,
      multiple_locations: true,
      workplace: true,
      employment: true,
      compensation: false,
      publication_timestamp: false,
      modification_timestamp: false,
      regional: false,
    },
    id: "workable",
    label: "Workable",
    domains: ["apply.workable.com"],
    regions: ["global"],
    apiHost: () => "apply.workable.com",
    extractionEndpoint: (config) => apiEndpoint(config) + "?details=true",
    apiPath: (id) => `/api/v1/widget/accounts/${encodeURIComponent(id)}`,
    boardHost: () => "apply.workable.com",
    validateResponse: (value) =>
      validJobs(
        jobsArray(value),
        (job) =>
          typeof job.title === "string" &&
          (typeof job.shortcode === "string" ||
            typeof job.id === "string" ||
            typeof job.id === "number"),
      ),
  },
  teamtailor: {
    capabilities: {
      pagination: true,
      multiple_locations: true,
      workplace: true,
      employment: true,
      compensation: false,
      publication_timestamp: true,
      modification_timestamp: false,
      regional: true,
    },
    id: "teamtailor",
    label: "Teamtailor",
    domains: ["teamtailor.com", "na.teamtailor.com", "au.teamtailor.com"],
    regions: ["global", "na", "au"],
    subdomainHosted: true,
    apiHost: (region, id = "") =>
      `${id.toLowerCase()}.${region === "na" ? "na.teamtailor.com" : region === "au" ? "au.teamtailor.com" : "teamtailor.com"}`,
    extractionEndpoint: (config) => apiEndpoint(config),
    apiPath: () => "/jobs.json",
    boardHost: (region, id = "") =>
      `${id.toLowerCase()}.${region === "na" ? "na.teamtailor.com" : region === "au" ? "au.teamtailor.com" : "teamtailor.com"}`,
    boardUrl: (config) =>
      `https://${providers.teamtailor.boardHost(config.api_region, config.board_identifier)}`,
    validateResponse: (value) =>
      validJobs(
        arrayField(value, "items"),
        (job) =>
          (typeof job.id === "string" || typeof job.id === "number") &&
          typeof job.title === "string",
      ),
  },
  smartrecruiters: {
    capabilities: {
      pagination: true,
      multiple_locations: false,
      workplace: true,
      employment: true,
      compensation: false,
      publication_timestamp: true,
      modification_timestamp: false,
      regional: false,
    },
    id: "smartrecruiters",
    label: "SmartRecruiters",
    domains: ["jobs.smartrecruiters.com", "careers.smartrecruiters.com"],
    regions: ["global"],
    apiHost: () => "api.smartrecruiters.com",
    extractionEndpoint: (config) => apiEndpoint(config),
    apiPath: (id) => `/v1/companies/${encodeURIComponent(id)}/postings`,
    boardHost: () => "jobs.smartrecruiters.com",
    validateResponse: (value) => {
      const count = validJobs(
        arrayField(value, "content"),
        (job) => typeof job.id === "string" && typeof job.name === "string",
      );
      if (count === null) return null;
      const total = objectValue(value)?.totalFound;
      return typeof total === "number" && Number.isInteger(total) && total >= 0
        ? total
        : count;
    },
  },
  recruitee: {
    capabilities: {
      pagination: false,
      multiple_locations: true,
      workplace: true,
      employment: true,
      compensation: true,
      publication_timestamp: true,
      modification_timestamp: true,
      regional: false,
    },
    id: "recruitee",
    label: "Recruitee",
    domains: ["recruitee.com"],
    regions: ["global"],
    subdomainHosted: true,
    apiHost: (_, id = "") => `${id.toLowerCase()}.recruitee.com`,
    extractionEndpoint: (config) => apiEndpoint(config),
    apiPath: () => "/api/offers/",
    boardHost: (_, id = "") => `${id.toLowerCase()}.recruitee.com`,
    boardUrl: (config) =>
      `https://${providers.recruitee.boardHost(config.api_region, config.board_identifier)}`,
    validateResponse: (value) =>
      validJobs(
        arrayField(value, "offers"),
        (job) =>
          (typeof job.id === "number" || typeof job.id === "string") &&
          typeof job.title === "string",
      ),
  },
  bamboohr: {
    capabilities: {
      pagination: false,
      multiple_locations: false,
      workplace: true,
      employment: true,
      compensation: true,
      publication_timestamp: false,
      modification_timestamp: false,
      regional: false,
    },
    id: "bamboohr",
    label: "BambooHR",
    domains: ["bamboohr.com"],
    regions: ["global"],
    subdomainHosted: true,
    apiHost: (_, id = "") => `${id.toLowerCase()}.bamboohr.com`,
    extractionEndpoint: (config) => apiEndpoint(config),
    apiPath: () => "/careers/list",
    boardHost: (_, id = "") => `${id.toLowerCase()}.bamboohr.com`,
    boardUrl: (config) =>
      `https://${providers.bamboohr.boardHost(config.api_region, config.board_identifier)}/careers`,
    validateResponse: (value) =>
      validJobs(
        arrayField(value, "result"),
        (job) =>
          (typeof job.id === "string" || typeof job.id === "number") &&
          typeof job.jobOpeningName === "string",
      ),
  },
  workday: {
    capabilities: {
      pagination: true,
      multiple_locations: true,
      workplace: true,
      employment: true,
      compensation: false,
      publication_timestamp: true,
      modification_timestamp: false,
      regional: false,
    },
    id: "workday",
    label: "Workday",
    domains: ["myworkdayjobs.com"],
    regions: ["global"],
    apiHost: (_, id = "") => workdayPart(id, "host"),
    apiPath: (id) =>
      `/wday/cxs/${workdayPart(id, "tenant")}/${workdayPart(id, "site")}/jobs`,
    boardHost: (_, id = "") => workdayPart(id, "host"),
    boardUrl: (config) =>
      `https://${workdayPart(config.board_identifier, "host")}/${workdayPart(config.board_identifier, "site")}`,
    extractionEndpoint: (config) => apiEndpoint(config),
    validateResponse: (value) => {
      const result = objectValue(value);
      return result &&
        Array.isArray(result.jobPostings) &&
        typeof result.total === "number" &&
        Number.isSafeInteger(result.total) &&
        result.total >= 0 &&
        result.jobPostings.every(
          (job) =>
            objectValue(job) &&
            typeof job.title === "string" &&
            typeof job.externalPath === "string",
        )
        ? result.total
        : null;
    },
  },
  rippling: {
    capabilities: {
      pagination: true,
      multiple_locations: true,
      workplace: true,
      employment: false,
      compensation: false,
      publication_timestamp: false,
      modification_timestamp: false,
      regional: false,
    },
    id: "rippling",
    label: "Rippling",
    domains: ["ats.rippling.com"],
    regions: ["global"],
    apiHost: () => "api.rippling.com",
    apiPath: (id) =>
      `/platform/api/ats/v2/board/${encodeURIComponent(id)}/jobs`,
    boardHost: () => "ats.rippling.com",
    boardUrl: (config) =>
      `https://ats.rippling.com/${encodeURIComponent(config.board_identifier)}/jobs`,
    extractionEndpoint: (config) =>
      apiEndpoint(config) + "?groupJobsByLocation=true&page=0&pageSize=100",
    validateResponse: (value) => {
      const result = objectValue(value);
      const count = validJobs(
        arrayField(value, "items"),
        (job) => typeof job.id === "string" && typeof job.name === "string",
      );
      return count !== null &&
        result &&
        typeof result.totalItems === "number" &&
        Number.isSafeInteger(result.totalItems) &&
        result.totalItems >= 0
        ? result.totalItems
        : null;
    },
  },
  gem: {
    capabilities: {
      pagination: false,
      multiple_locations: true,
      workplace: true,
      employment: true,
      compensation: false,
      publication_timestamp: true,
      modification_timestamp: true,
      regional: false,
    },
    id: "gem",
    label: "Gem",
    domains: ["jobs.gem.com"],
    regions: ["global"],
    apiHost: () => "api.gem.com",
    apiPath: (id) => `/job_board/v0/${encodeURIComponent(id)}/job_posts/`,
    boardHost: () => "jobs.gem.com",
    extractionEndpoint: (config) => apiEndpoint(config),
    validateResponse: (value) =>
      validJobs(
        Array.isArray(value) ? value : null,
        (job) => typeof job.id === "string" && typeof job.title === "string",
      ),
  },
  // Each board stores its own list URL, paging and field map (source_config).
  // The connection test reads the response through that map (server/ats/tester.ts).
  json_api: {
    capabilities: {
      pagination: true,
      multiple_locations: false,
      workplace: false,
      employment: true,
      compensation: false,
      publication_timestamp: true,
      modification_timestamp: true,
      regional: false,
    },
    id: "json_api",
    label: "JSON API (custom)",
    domains: [],
    regions: ["global"],
    apiHost: () => "",
    apiPath: () => "",
    boardHost: () => "",
    extractionEndpoint: (config) =>
      jsonApiPageUrl(requireJsonApiConfig(config), 0),
    validateResponse: () => null,
  },
  // Careers pages that list jobs in their HTML (schema.org JobPosting data or
  // CSS selectors). Settings in source_config; see src/shared/html-page.ts.
  html_page: {
    capabilities: {
      pagination: true,
      multiple_locations: false,
      workplace: false,
      employment: true,
      compensation: true,
      publication_timestamp: true,
      modification_timestamp: false,
      regional: false,
    },
    id: "html_page",
    label: "HTML page (custom)",
    domains: [],
    regions: ["global"],
    apiHost: () => "",
    apiPath: () => "",
    boardHost: () => "",
    extractionEndpoint: (config) =>
      htmlPageUrl(requireHtmlPageConfig(config), 0),
    validateResponse: () => null,
  },
};
export function requireJsonApiConfig(config: BoardConfig): JsonApiConfig {
  if (config.provider !== "json_api" || !config.source_config)
    throw new AtsError(
      400,
      "INVALID_CONFIG",
      "Enter the JSON API settings for this board.",
    );
  return config.source_config as JsonApiConfig;
}
export function requireHtmlPageConfig(config: BoardConfig): HtmlPageConfig {
  if (config.provider !== "html_page" || !config.source_config)
    throw new AtsError(
      400,
      "INVALID_CONFIG",
      "Enter the HTML page settings for this board.",
    );
  return config.source_config as HtmlPageConfig;
}
const reservedSubdomains = new Set([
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
const validAshbyIdentifier = /^[a-z0-9](?:[a-z0-9._ -]{0,126}[a-z0-9])?$/i;

function isValidBoardIdentifier(
  provider: Provider,
  adapter: ProviderAdapter,
  id: string,
): boolean {
  if (provider === "oracle") return id === "hexaware";
  if (provider === "successfactors") return Object.hasOwn(sapBoards, id);
  if (provider === "successfactors_site") return careerSitePattern.test(id);
  if (provider === "workday") return workdayParts(id) !== null;
  if (isCustomProvider(provider)) return jsonApiIdentifierPattern.test(id);
  if (adapter.subdomainHosted) {
    return (
      /^[a-z0-9][a-z0-9-]{0,62}$/i.test(id) &&
      !reservedSubdomains.has(id.toLowerCase())
    );
  }
  if (provider === "ashby") {
    return (
      validAshbyIdentifier.test(id) && !id.includes("..") && !id.includes("  ")
    );
  }
  return /^[a-z0-9][a-z0-9_-]{0,127}$/i.test(id);
}

export function boardConfig(raw: unknown): BoardConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new AtsError(400, "INVALID_CONFIG", "Enter an ATS configuration.");
  const value = raw as Record<string, unknown>;
  if (
    typeof value.provider !== "string" ||
    !Object.hasOwn(providers, value.provider)
  )
    throw new AtsError(
      400,
      "UNSUPPORTED_PROVIDER",
      "Select a supported ATS provider.",
    );
  const provider = value.provider as Provider,
    adapter = providers[provider],
    region = value.api_region ?? "global";
  const typed =
    typeof value.board_identifier === "string"
      ? value.board_identifier.trim()
      : "";
  // The careers domain, also when a page address was pasted.
  const id =
    provider === "successfactors_site"
      ? (careerSiteHost(typed) ?? typed)
      : typed;
  if (!isValidBoardIdentifier(provider, adapter, id))
    throw new AtsError(
      400,
      "INVALID_IDENTIFIER",
      adapter.subdomainHosted
        ? "Use a valid company subdomain identifier (1–63 letters, numbers or hyphens)."
        : provider === "successfactors_site"
          ? "Enter the careers domain, for example careers.ey.com."
          : provider === "workday"
            ? "Use a Workday board as {host}.{wdN}/{tenant}/{site}, for example redhat.wd5/redhat/jobs."
            : isCustomProvider(provider)
              ? "Use a board name of 1–64 lowercase letters, numbers or hyphens, for example capgemini-in-en."
              : provider === "ashby"
                ? "Use an Ashby board identifier with 1–128 letters, numbers, hyphens, underscores, single dots or spaces. Paths and URLs are not identifiers."
                : "Use a board identifier with 1–128 letters, numbers, hyphens or underscores. Paths and URLs are not identifiers.",
    );
  if (!adapter.regions.includes(region as ApiRegion))
    throw new AtsError(
      400,
      "INVALID_REGION",
      "Choose a supported API region for this ATS provider.",
    );
  if (!isCustomProvider(provider))
    return { provider, board_identifier: id, api_region: region as ApiRegion };
  try {
    return {
      provider,
      board_identifier: id,
      api_region: region as ApiRegion,
      source_config:
        provider === "html_page"
          ? validateHtmlPageConfig(value.source_config)
          : validateJsonApiConfig(value.source_config),
    };
  } catch (error) {
    if (error instanceof HtmlPageConfigError)
      throw new AtsError(400, "INVALID_HTML_PAGE", error.message);
    if (error instanceof JsonApiConfigError)
      throw new AtsError(400, "INVALID_JSON_API", error.message);
    throw error;
  }
}
export function apiEndpoint(raw: unknown) {
  const config = boardConfig(raw),
    adapter = providers[config.provider];
  if (config.provider === "json_api")
    return requireJsonApiConfig(config).list_url;
  if (config.provider === "html_page")
    return requireHtmlPageConfig(config).list_url;
  return `https://${adapter.apiHost(config.api_region, config.board_identifier)}${adapter.apiPath(config.board_identifier)}`;
}
export function officialBoardUrl(raw: unknown) {
  const config = boardConfig(raw),
    adapter = providers[config.provider];
  if (config.provider === "json_api" || config.provider === "html_page") {
    const source = config.source_config as SourceConfig;
    return source.board_url ?? source.list_url;
  }
  return adapter.boardUrl
    ? adapter.boardUrl(config)
    : `https://${adapter.boardHost(config.api_region, config.board_identifier)}/${encodeURIComponent(config.board_identifier)}`;
}
export type Detection =
  | {
      status: "supported";
      config: BoardConfig;
      api_url: string;
      board_url: string;
    }
  | { status: "unsupported" | "invalid"; message: string };
const jobId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function detectSubdomainBoard(url: URL, segments: string[]): Detection | null {
  const rules: {
    suffix: string;
    provider: Provider;
    region: ApiRegion;
    validPath: () => boolean;
  }[] = [
    {
      suffix: ".na.teamtailor.com",
      provider: "teamtailor",
      region: "na",
      validPath: () =>
        segments.length === 0 ||
        (segments[0] === "jobs" && segments.length <= 2),
    },
    {
      suffix: ".au.teamtailor.com",
      provider: "teamtailor",
      region: "au",
      validPath: () =>
        segments.length === 0 ||
        (segments[0] === "jobs" && segments.length <= 2),
    },
    {
      suffix: ".teamtailor.com",
      provider: "teamtailor",
      region: "global",
      validPath: () =>
        segments.length === 0 ||
        (segments[0] === "jobs" && segments.length <= 2),
    },
    {
      suffix: ".recruitee.com",
      provider: "recruitee",
      region: "global",
      validPath: () =>
        segments.length === 0 ||
        (segments[0] === "o" &&
          (segments.length === 2 ||
            (segments.length === 4 &&
              segments[2] === "c" &&
              segments[3] === "new"))),
    },
    {
      suffix: ".bamboohr.com",
      provider: "bamboohr",
      region: "global",
      validPath: () =>
        segments.length === 0 ||
        (segments[0] === "careers" &&
          (segments.length === 1 ||
            (/^\d+$/.test(segments[1]) &&
              (segments.length === 2 ||
                (segments.length === 3 && segments[2] === "detail"))))),
    },
  ];
  for (const rule of rules) {
    if (!url.hostname.endsWith(rule.suffix)) continue;
    const label = url.hostname.slice(0, -rule.suffix.length);
    if (
      !label ||
      label.includes(".") ||
      reservedSubdomains.has(label.toLowerCase())
    ) {
      return null;
    }
    if (!rule.validPath()) {
      return {
        status: "invalid",
        message:
          "Use a board URL or a supported job URL containing a reliable board identifier.",
      };
    }
    try {
      const config = boardConfig({
        provider: rule.provider,
        board_identifier: label,
        api_region: rule.region,
      });
      return {
        status: "supported",
        config,
        api_url: apiEndpoint(config),
        board_url: url.href,
      };
    } catch (error) {
      return { status: "invalid", message: (error as Error).message };
    }
  }
  return null;
}
export function detectBoard(raw: string): Detection {
  let url: URL;
  try {
    if (raw.length > 2048 || /[\s\\\u0000-\u001f\u007f]/.test(raw.trim()))
      throw new Error();
    url = new URL(raw.trim());
    if (url.protocol !== "https:" || url.username || url.password || url.port)
      throw new Error();
  } catch {
    return {
      status: "invalid",
      message:
        "Enter a complete HTTPS board URL without credentials or a custom port.",
    };
  }
  // A Greenhouse embed URL names its board in ?for=; treat it as the hosted board URL.
  const embedBoard = url.searchParams.get("for");
  if (
    /^(?:job-)?boards(\.eu)?\.greenhouse\.io$/.test(url.hostname) &&
    /^\/embed\/job_board(?:\/js)?\/?$/.test(url.pathname) &&
    embedBoard
  )
    url = new URL(
      "/" + encodeURIComponent(embedBoard),
      url.hostname.includes(".eu.")
        ? "https://job-boards.eu.greenhouse.io"
        : "https://job-boards.greenhouse.io",
    );
  const trimmedPath = url.pathname.replace(/\/+$/, "").slice(1),
    segments = trimmedPath ? trimmedPath.split("/") : [];
  // Careers pages with a known open JSON API become JSON API (custom) boards.
  for (const preset of jsonApiPresets) {
    const hit = preset.match(url);
    if (!hit) continue;
    if ("error" in hit) return { status: "invalid", message: hit.error };
    const config = boardConfig({
      provider: "json_api",
      board_identifier: hit.board_identifier,
      source_config: hit.source_config,
    });
    return {
      status: "supported",
      config,
      api_url: apiEndpoint(config),
      board_url: officialBoardUrl(config),
    };
  }
  if (url.hostname === oracleHost) {
    if (
      ![oracleBoardPath, oracleBoardPath + "/jobs"].includes(
        url.pathname.replace(/\/$/, ""),
      ) &&
      !new RegExp(
        "^" + oracleBoardPath + "/job/[A-Za-z0-9][A-Za-z0-9_-]{0,199}/?$",
      ).test(url.pathname)
    )
      return {
        status: "invalid",
        message: "Enter the registered Oracle careers site.",
      };
    const config = boardConfig({
      provider: "oracle",
      board_identifier: "hexaware",
    });
    return {
      status: "supported",
      config,
      api_url: apiEndpoint(config),
      board_url: officialBoardUrl(config),
    };
  }
  const workdayHost =
    /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.(wd\d{1,3})\.myworkdayjobs\.com$/i.exec(
      url.hostname,
    );
  if (workdayHost) {
    // /{site}, /{locale}/{site}, or either followed by /job/... or /details/...
    const rest = /^[a-z]{2}-[A-Z]{2}$/.test(segments[0] ?? "")
      ? segments.slice(1)
      : segments;
    const site = rest[0];
    if (
      !site ||
      !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(site) ||
      ["wday", "job", "details"].includes(site.toLowerCase()) ||
      (rest.length > 1 && !["job", "details"].includes(rest[1]))
    )
      return {
        status: "invalid",
        message:
          "Enter the Workday career site URL, for example https://company.wd5.myworkdayjobs.com/External.",
      };
    const host = workdayHost[1].toLowerCase();
    try {
      const config = boardConfig({
        provider: "workday",
        board_identifier: `${host}.${workdayHost[2].toLowerCase()}/${host.replaceAll("-", "_")}/${site}`,
      });
      return {
        status: "supported",
        config,
        api_url: apiEndpoint(config),
        board_url: officialBoardUrl(config),
      };
    } catch (error) {
      return { status: "invalid", message: (error as Error).message };
    }
  }
  const sap = Object.entries(sapBoards).find(
    ([, profile]) => profile.host === url.hostname,
  );
  if (sap && /^\/(?:search\/?|job\/[^/]+\/[\w-]+\/?|)$/.test(url.pathname)) {
    const config = boardConfig({
      provider: "successfactors",
      board_identifier: sap[0],
    });
    return {
      status: "supported",
      config,
      api_url: apiEndpoint(config),
      board_url: officialBoardUrl(config),
    };
  }
  if (sap)
    return {
      status: "invalid",
      message: "Enter the employer search page or a job detail URL.",
    };
  const sub = detectSubdomainBoard(url, segments);
  if (sub) return sub;
  const adapter = Object.values(providers).find(
    (provider) =>
      !provider.subdomainHosted && provider.domains.includes(url.hostname),
  );
  if (!adapter)
    return {
      status: "unsupported",
      message:
        "This URL does not identify a supported ATS provider. Supply an official ATS board URL, or clear the URL and enter the provider and identifier manually.",
    };
  if (!segments.length)
    return {
      status: "invalid",
      message:
        "Use a board URL or a supported job URL containing a reliable board identifier.",
    };
  let id: string;
  try {
    id = decodeURIComponent(segments[0]);
  } catch {
    return {
      status: "invalid",
      message: "The board identifier contains invalid URL encoding.",
    };
  }
  const validPath =
    adapter.id === "greenhouse"
      ? (segments.length === 1 && !/^\d+$/.test(id)) ||
        (segments.length === 3 &&
          segments[1] === "jobs" &&
          /^\d+$/.test(segments[2]))
      : adapter.id === "workable"
        ? segments.length === 1 ||
          ((segments.length === 3 ||
            (segments.length === 4 && segments[3] === "apply")) &&
            segments[1] === "j" &&
            /^[a-z0-9]{4,32}$/i.test(segments[2]))
        : adapter.id === "smartrecruiters"
          ? segments.length === 1 ||
            (segments.length === 2 && /^\d+(?:-|$)/.test(segments[1]))
          : adapter.id === "rippling"
            ? (segments.length === 1 || segments[1] === "jobs") &&
              (segments.length <= 2 ||
                (segments.length === 3 && jobId.test(segments[2])))
            : adapter.id === "gem"
              ? segments.length === 1 ||
                (segments.length === 2 &&
                  /^[A-Za-z0-9_-]{8,128}$/.test(segments[1]))
              : segments.length === 1 ||
                ((segments.length === 2 || segments.length === 3) &&
                  jobId.test(segments[1]) &&
                  (segments.length === 2 ||
                    (adapter.id === "lever"
                      ? segments[2] === "apply"
                      : segments[2] === "application")));
  if (
    !validPath ||
    [
      "embed",
      "jobs",
      "job",
      "apply",
      "application",
      "j",
      "api",
      "accounts",
    ].includes(id.toLowerCase())
  )
    return {
      status: "invalid",
      message:
        "Use a board URL or a supported job URL containing a reliable board identifier.",
    };
  try {
    const config = boardConfig({
      provider: adapter.id,
      board_identifier: id,
      api_region:
        url.hostname === "jobs.eu.lever.co" ||
        url.hostname.endsWith(".eu.greenhouse.io")
          ? "eu"
          : "global",
    });
    return {
      status: "supported",
      config,
      api_url: apiEndpoint(config),
      board_url: url.href,
    };
  } catch (error) {
    return { status: "invalid", message: (error as Error).message };
  }
}
/**
 * What an admin typed for an SAP career site: the domain alone is enough. Sites
 * already read by the older SAP SuccessFactors type are refused, because the
 * two number jobs differently and every job would be stored twice.
 */
export function detectCareerSite(raw: string): Detection {
  const host = careerSiteHost(raw);
  if (!host)
    return {
      status: "invalid",
      message: "Enter the careers domain, for example careers.ey.com.",
    };
  if (Object.values(sapBoards).some((board) => board.host === host))
    return {
      status: "invalid",
      message:
        "This site is already covered by the SAP SuccessFactors type. Use that type, so its jobs are not stored twice.",
    };
  const config = boardConfig({
    provider: "successfactors_site",
    board_identifier: host,
  });
  return {
    status: "supported",
    config,
    api_url: apiEndpoint(config),
    board_url: officialBoardUrl(config),
  };
}
export function validateBoard(
  raw: unknown,
  partial = false,
): { data: Partial<BoardInput>; expectedVersion?: number } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new AtsError(
      400,
      "INVALID_INPUT",
      "Submit board configuration data.",
    );
  const value = raw as Record<string, unknown>,
    allowed = [
      "company_id",
      "board_name",
      "provider",
      "board_identifier",
      "api_region",
      "board_url",
      "source_config",
      "is_enabled",
      ...(partial ? ["expected_version"] : []),
    ];
  if (Object.keys(value).some((key) => !allowed.includes(key)))
    throw new AtsError(
      400,
      "PROTECTED_FIELDS",
      "Remove unsupported or protected fields. API endpoints and connection results are generated on the server.",
    );
  if (
    partial &&
    (!Number.isSafeInteger(value.expected_version) ||
      Number(value.expected_version) < 1)
  )
    throw new AtsError(
      400,
      "INVALID_VERSION",
      "Reload the board before saving.",
    );
  const data: Partial<BoardInput> = {};
  if (!partial || Object.hasOwn(value, "company_id")) {
    if (
      typeof value.company_id !== "string" ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value.company_id)
    )
      throw new AtsError(400, "INVALID_COMPANY", "Select an existing company.");
    data.company_id = value.company_id;
  }
  if (!partial || Object.hasOwn(value, "board_name")) {
    const name =
      typeof value.board_name === "string"
        ? value.board_name.trim().replace(/\s+/g, " ")
        : "";
    if (!name || name.length > 200 || /\u0000/.test(name))
      throw new AtsError(
        400,
        "INVALID_NAME",
        "Enter a board name, up to 200 characters.",
      );
    data.board_name = name;
  }
  if (!partial || Object.hasOwn(value, "is_enabled")) {
    if (value.is_enabled !== undefined && typeof value.is_enabled !== "boolean")
      throw new AtsError(
        400,
        "INVALID_ENABLED",
        "Enabled status must be true or false.",
      );
    data.is_enabled =
      value.is_enabled === undefined ? true : (value.is_enabled as boolean);
  }
  if (
    !partial ||
    [
      "provider",
      "board_identifier",
      "api_region",
      "board_url",
      "source_config",
    ].some((key) => Object.hasOwn(value, key))
  ) {
    const config = boardConfig(value);
    Object.assign(data, config);
    const source =
      typeof value.board_url === "string" ? value.board_url.trim() : "";
    if (
      value.board_url !== undefined &&
      value.board_url !== null &&
      typeof value.board_url !== "string"
    )
      throw new AtsError(
        400,
        "INVALID_BOARD_URL",
        "Enter an official board URL.",
      );
    if (config.provider === "successfactors_site") {
      const site = detectCareerSite(config.board_identifier);
      if (site.status !== "supported")
        throw new AtsError(400, "INVALID_IDENTIFIER", site.message);
      if (source && careerSiteHost(source) !== config.board_identifier)
        throw new AtsError(
          400,
          "CONFIG_MISMATCH",
          "The careers page must be on the board's careers domain.",
        );
      data.board_url = site.board_url;
    } else if (source && isCustomProvider(config.provider)) {
      // Any public careers page may front a custom board; a preset page must match.
      const detected = detectBoard(source);
      if (
        detected.status === "supported" &&
        (detected.config.provider !== config.provider ||
          detected.config.board_identifier !== config.board_identifier)
      )
        throw new AtsError(
          400,
          "CONFIG_MISMATCH",
          "This careers page belongs to another board configuration. Clear the URL or use the matching board.",
        );
      try {
        data.board_url = publicHttpsUrl(source, "the careers page URL");
      } catch (error) {
        if (error instanceof JsonApiConfigError)
          throw new AtsError(400, "INVALID_BOARD_URL", error.message);
        throw error;
      }
    } else if (source) {
      const detected = detectBoard(source);
      if (detected.status !== "supported")
        throw new AtsError(400, "INVALID_BOARD_URL", detected.message);
      if (
        detected.config.provider !== config.provider ||
        detected.config.api_region !== config.api_region ||
        detected.config.board_identifier.toLowerCase() !==
          config.board_identifier.toLowerCase()
      )
        throw new AtsError(
          400,
          "CONFIG_MISMATCH",
          "The official URL must match the provider, region and identifier. Clear the URL for manual configuration.",
        );
      data.board_url = detected.board_url;
    } else data.board_url = officialBoardUrl(config);
  }
  if (!Object.keys(data).length)
    throw new AtsError(
      400,
      "INVALID_INPUT",
      "Provide a board field to update.",
    );
  return {
    data,
    expectedVersion: partial ? Number(value.expected_version) : undefined,
  };
}
