import {
  cleanCompanyText,
  companyWebsite,
  isNotACompanyName,
} from "./company-display.ts";
import { decodeHTML } from "entities";
export const companySizes = [
  "1-10",
  "11-50",
  "51-200",
  "201-500",
  "501-1000",
  "1001-5000",
  "5001-10000",
  "10001+",
] as const;
export const companyFields = [
  "name",
  "website_url",
  "careers_url",
  "logo_url",
  "description",
  "industry",
  "company_size",
  "headquarters_city",
  "headquarters_country",
  "linkedin_url",
  "status",
  "internal_notes",
] as const;
export type CompanyField = (typeof companyFields)[number];
export type CompanyInput = {
  name: string;
  website_url: string;
  careers_url: string | null;
  logo_url: string | null;
  description: string | null;
  industry: string | null;
  company_size: string | null;
  headquarters_city: string | null;
  headquarters_country: string | null;
  linkedin_url: string | null;
  status: "active" | "inactive";
  internal_notes: string | null;
};
export type Company = CompanyInput & {
  id: string;
  slug: string;
  website_domain: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  version: number;
};
export type CompanySummary = {
  total: number;
  active: number;
  inactive: number;
  with_careers: number;
  /** Companies added in the chosen period (all time: every company). */
  added_in_period?: number;
};
export type CompanyMetrics = {
  scraped_jobs: number;
  discovered_24h: number;
  successful_syncs_24h: number;
  failed_syncs_24h: number;
};
export type CompanyDetailsData = Company & { metrics: CompanyMetrics };
export type CompanyList = {
  items: CompanyListItem[];
  summary: CompanySummary;
  /** The period "jobs_in_current_window" covers: "24h" by default, or a period key. */
  jobs_window?: "24h" | import("./period").Period;
  total: number;
  page: number;
  page_size: number;
  pages: number;
  industries: string[];
  countries: string[];
};
export type CompanyListItem = Company & {
  /** Jobs found in the last 24 hours, or in the chosen period (see jobs_window). */
  jobs_in_current_window: number;
  total_tracked_jobs: number;
  /** Posting score and effective scan grade (A/B/C/D), see sync.ts. */
  posting_score?: number;
  grade?: "A" | "B" | "C" | "D";
  grade_pinned?: boolean;
  boosted?: boolean;
};
export type CompanyDashboard = {
  operations: {
    monitoring: {
      overall: string;
      quality: { summary: Record<string, number> };
      scheduler: { status: string };
    } | null;
    sampled_at: string | null;
    open_alerts: number;
    active_imports: number;
  };
  admin_activity: {
    id: string;
    created_at: string;
    action: string;
    actor_name: string;
  }[];
  synchronization: Record<string, number | string | boolean | null>;
  jobs: import("./job-management").JobCounts;
  extraction_activity: {
    id: string;
    event: string;
    created_at: string;
    board_name: string | null;
  }[];
  boards: {
    summary: import("./ats").BoardSummary;
    providers: Record<import("./ats").Provider, import("./ats").BoardSummary>;
    activity: Record<import("./ats").Provider, import("./ats").MethodActivity>;
    /** Sync runs per method in the chosen period (null for all time). */
    period?: Record<string, { ok: number; failed: number }> | null;
  };
  /** The period the dashboard covers (?period=); all time by default. */
  period?: { key: import("./period").Period; start: string | null };
  summary: CompanySummary;
  recent: Pick<Company, "id" | "name" | "website_domain" | "created_at">[];
  customer_metrics?: import("./customer-completion").AdminCustomerMetrics;
};
export type FieldErrors = Partial<
  Record<CompanyField | "expected_version", string>
>;
export class CompanyError extends Error {
  status: number;
  code: string;
  fields?: FieldErrors;
  company?: Pick<Company, "id" | "name" | "website_domain">;
  constructor(
    status: number,
    code: string,
    message: string,
    fields?: FieldErrors,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function normalizeCompanyUrl(raw: string): string {
  const value = raw.trim();
  if (value.length > 2048 || /[\s\u0000-\u001f\u007f]/.test(value))
    throw new Error("Use a valid HTTP or HTTPS URL, up to 2,048 characters.");
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Enter a complete URL, starting with https:// or http://.");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new Error("Use an HTTP or HTTPS URL without embedded credentials.");
  url.hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  const host = url.hostname;
  if (
    !host.includes(".") ||
    /^[\d.]+$/.test(host) ||
    host.includes(":") ||
    /\.(localhost|local|internal)$/.test(host) ||
    host.length > 253 ||
    host
      .split(".")
      .some((part) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))
  )
    throw new Error(
      "Use a public company domain, not a local hostname or IP address.",
    );
  return url.href;
}

export function websiteDomain(url: string) {
  return new URL(normalizeCompanyUrl(url)).hostname.replace(/^www\./, "");
}

export function validateCompany(
  raw: unknown,
  partial = false,
): {
  data: Partial<CompanyInput>;
  expectedVersion?: number;
  fields: FieldErrors;
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new CompanyError(400, "INVALID_INPUT", "Submit a company object.");
  const source = raw as Record<string, unknown>;
  const permitted: string[] = [
    ...companyFields,
    ...(partial ? ["expected_version"] : []),
  ];
  if (Object.keys(source).some((key) => !permitted.includes(key)))
    throw new CompanyError(
      400,
      "PROTECTED_FIELDS",
      "Remove unsupported or protected fields from the request.",
    );
  const fields: FieldErrors = {},
    data: Partial<CompanyInput> = {};
  const limits: Record<string, number> = {
    name: 200,
    description: 10000,
    industry: 120,
    company_size: 30,
    headquarters_city: 120,
    headquarters_country: 100,
    internal_notes: 10000,
  };
  for (const key of companyFields) {
    if (partial && !Object.hasOwn(source, key)) continue;
    const value = source[key];
    if (key === "status") {
      if (value === undefined && !partial) data.status = "active";
      else if (value === "active" || value === "inactive") data.status = value;
      else fields.status = "Choose active or inactive.";
      continue;
    }
    const required = key === "name" || key === "website_url";
    if (value === undefined || value === null || value === "") {
      if (required)
        fields[key] =
          key === "name"
            ? "Company name is required."
            : "Official website URL is required.";
      else Object.assign(data, { [key]: null });
      continue;
    }
    if (typeof value !== "string") {
      fields[key] = "Enter a text value.";
      continue;
    }
    let text = value.trim();
    if (/\u0000/.test(text)) {
      fields[key] = "Remove invalid control characters.";
      continue;
    }
    if (!text) {
      if (required) fields[key] = "This field is required.";
      else Object.assign(data, { [key]: null });
      continue;
    }
    if (key.endsWith("_url")) {
      try {
        text = normalizeCompanyUrl(text);
        if (key === "website_url") {
          const url = new URL(text);
          url.hash = "";
          text = url.href;
        }
        if (key === "linkedin_url") {
          const url = new URL(text);
          if (
            !(
              url.hostname === "linkedin.com" ||
              url.hostname.endsWith(".linkedin.com")
            ) ||
            !url.pathname.toLowerCase().startsWith("/company/")
          )
            throw new Error("Use a LinkedIn company page URL.");
        }
      } catch (error) {
        fields[key] = (error as Error).message;
        continue;
      }
    } else {
      if (
        [
          "name",
          "industry",
          "headquarters_city",
          "headquarters_country",
        ].includes(key)
      )
        // Decode HTML codes such as "&#x2B;" from scraped sources (Dec 14 review).
        text = cleanCompanyText(text);
      else if (key === "description") text = decodeHTML(text).trim();
      if (key === "name" && isNotACompanyName(text)) {
        fields.name =
          "Enter the company's name, not a web address or page title.";
        continue;
      }
      if (text.length > limits[key]) {
        fields[key] =
          `Use ${limits[key].toLocaleString()} characters or fewer.`;
        continue;
      }
      if (
        key === "company_size" &&
        !companySizes.includes(text as (typeof companySizes)[number])
      ) {
        fields[key] = "Choose an available employee range.";
        continue;
      }
    }
    Object.assign(data, { [key]: text });
  }
  // The website comes from the careers page domain when the careers page is on
  // the company's own site, never from a name match (Dec 14 review).
  if (data.website_url && data.careers_url) {
    const fromCareers = companyWebsite(data.website_url, data.careers_url);
    if (fromCareers && fromCareers !== data.website_url)
      data.website_url = fromCareers;
  }
  if (
    partial &&
    (!Number.isInteger(source.expected_version) ||
      Number(source.expected_version) < 1 ||
      Number(source.expected_version) > 2147483647)
  )
    fields.expected_version = "Reload the company before saving changes.";
  if (partial && !companyFields.some((field) => Object.hasOwn(source, field)))
    throw new CompanyError(
      400,
      "INVALID_INPUT",
      "Provide at least one company field to update.",
    );
  return {
    data,
    expectedVersion: partial ? Number(source.expected_version) : undefined,
    fields,
  };
}

export const emptyCompany: CompanyInput = {
  name: "",
  website_url: "",
  careers_url: null,
  logo_url: null,
  description: null,
  industry: null,
  company_size: null,
  headquarters_city: null,
  headquarters_country: null,
  linkedin_url: null,
  status: "active",
  internal_notes: null,
};
