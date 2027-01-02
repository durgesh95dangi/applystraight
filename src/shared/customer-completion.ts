import {
  CustomerError,
  type CustomerPublicCompany,
  type CustomerPublicJob,
} from "./customer.ts";
import type { CustomerJobCardItem } from "./jobs-discovery.ts";

const UUID_EXACT_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_TRAILING_RE =
  /(?:^|-)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const CURSOR_RE = /^[A-Za-z0-9_-]{1,512}$/;

export function slugifyText(value: string, maxLen = 60): string {
  const normalized = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!normalized) return "";
  if (normalized.length <= maxLen) return normalized;
  return normalized.slice(0, maxLen).replace(/-+$/g, "");
}

export function buildJobSlug(
  title: string,
  companyName: string,
  jobId: string,
): string {
  const titlePart = slugifyText(title, 60) || "job";
  const companyPart = slugifyText(companyName, 36);
  const parts = [titlePart, companyPart].filter(Boolean);
  return `${parts.join("-")}-${jobId.toLowerCase()}`;
}

export function extractUuidFromSlug(slugOrId: string): string | null {
  const trimmed = slugOrId.trim();
  if (!trimmed || trimmed.length > 260 || /\u0000/.test(trimmed)) return null;
  if (UUID_EXACT_RE.test(trimmed)) return trimmed.toLowerCase();
  const match = UUID_TRAILING_RE.exec(trimmed);
  return match ? match[1].toLowerCase() : null;
}

export const jobReportReasons = [
  "expired",
  "broken_link",
  "incorrect_location",
  "incorrect_information",
  "duplicate",
  "suspicious",
  "other",
] as const;
export type JobReportReason = (typeof jobReportReasons)[number];

export const jobReportReasonLabels: Record<JobReportReason, string> = {
  expired: "Job is no longer available",
  broken_link: "Application link is broken",
  incorrect_location: "Incorrect location",
  incorrect_information: "Incorrect job information",
  duplicate: "Duplicate listing",
  suspicious: "Suspicious or misleading listing",
  other: "Other",
};

export const jobReportStatuses = [
  "pending",
  "under_review",
  "resolved",
  "dismissed",
] as const;
export type JobReportStatus = (typeof jobReportStatuses)[number];

export const applicationSourceContexts = [
  "home",
  "for_you",
  "recent",
  "explore",
  "job_detail",
  "company_profile",
  "related",
  "unknown",
] as const;
export type ApplicationSourceContext =
  (typeof applicationSourceContexts)[number];

export function validateJobReportInput(raw: unknown): {
  reason: JobReportReason;
  description: string | null;
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new CustomerError(
      400,
      "INVALID_INPUT",
      "Submit a valid job report payload.",
    );
  }
  const src = raw as Record<string, unknown>;
  const allowed = new Set(["reason", "description"]);
  for (const key of Object.keys(src)) {
    if (!allowed.has(key)) {
      throw new CustomerError(
        400,
        "PROTECTED_FIELDS",
        "Remove unsupported fields from job report.",
      );
    }
  }
  const fields: Record<string, string> = {};
  const reasonRaw = typeof src.reason === "string" ? src.reason.trim() : "";
  if (!jobReportReasons.includes(reasonRaw as JobReportReason)) {
    fields.reason = "Select a valid reason for reporting this listing.";
  }

  let description: string | null = null;
  if (src.description !== undefined && src.description !== null) {
    if (typeof src.description !== "string") {
      fields.description = "Enter a valid text description.";
    } else if (/\u0000/.test(src.description)) {
      fields.description = "Remove unsupported control characters.";
    } else {
      const cleaned = src.description.replace(/\s+/g, " ").trim();
      if (cleaned.length > 1000) {
        fields.description = "Description must be 1,000 characters or fewer.";
      } else {
        description = cleaned || null;
      }
    }
  }

  if (Object.keys(fields).length) {
    throw new CustomerError(
      400,
      "VALIDATION_FAILED",
      "Check the highlighted report fields.",
      fields,
    );
  }

  return { reason: reasonRaw as JobReportReason, description };
}

export function validateJobReportReviewInput(raw: unknown): {
  action: "start_review" | "resolve" | "dismiss";
  expected_version: number;
  resolution_notes: string | null;
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new CustomerError(
      400,
      "INVALID_INPUT",
      "Submit a valid report review decision.",
    );
  }
  const src = raw as Record<string, unknown>;
  const allowed = new Set([
    "action",
    "expected_version",
    "resolution_notes",
    "reason",
  ]);
  for (const key of Object.keys(src)) {
    if (!allowed.has(key)) {
      throw new CustomerError(
        400,
        "PROTECTED_FIELDS",
        "Unsupported review fields.",
      );
    }
  }
  const actionRaw = typeof src.action === "string" ? src.action.trim() : "";
  if (!["start_review", "resolve", "dismiss"].includes(actionRaw)) {
    throw new CustomerError(
      400,
      "INVALID_ACTION",
      "Choose start_review, resolve, or dismiss.",
    );
  }
  const version = Number(src.expected_version);
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new CustomerError(
      400,
      "INVALID_VERSION",
      "Reload reports before applying changes.",
    );
  }
  const noteRaw = src.resolution_notes ?? src.reason ?? null;
  let notes: string | null = null;
  if (noteRaw !== null && noteRaw !== undefined) {
    if (typeof noteRaw !== "string" || /\u0000/.test(noteRaw)) {
      throw new CustomerError(
        400,
        "INVALID_NOTES",
        "Resolution notes must be valid plain text.",
      );
    }
    const cleaned = noteRaw.replace(/\s+/g, " ").trim();
    if (cleaned.length > 1000) {
      throw new CustomerError(
        400,
        "INVALID_NOTES",
        "Resolution notes must be 1,000 characters or fewer.",
      );
    }
    notes = cleaned || null;
  }
  if (
    (actionRaw === "resolve" || actionRaw === "dismiss") &&
    (!notes || notes.length < 3)
  ) {
    throw new CustomerError(
      400,
      "NOTES_REQUIRED",
      "Provide a brief resolution note (at least 3 characters).",
    );
  }
  return {
    action: actionRaw as "start_review" | "resolve" | "dismiss",
    expected_version: version,
    resolution_notes: notes,
  };
}

export function validateApplyClickInput(raw: unknown): {
  source_context: ApplicationSourceContext;
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { source_context: "unknown" };
  }
  const src = raw as Record<string, unknown>;
  const ctx =
    typeof src.source_context === "string"
      ? src.source_context.trim().toLowerCase()
      : "unknown";
  if (applicationSourceContexts.includes(ctx as ApplicationSourceContext)) {
    return { source_context: ctx as ApplicationSourceContext };
  }
  return { source_context: "unknown" };
}

export type CompanyDirectorySort = "jobs_desc" | "name_asc" | "recent";
export type CompanyDirectoryFilters = {
  q: string;
  industry: string | null;
  country: string | null;
  size: string | null;
  hasJobs: boolean;
  sort: CompanyDirectorySort;
  limit: number;
  cursor: string | null;
};

export function validateCompanyDirectoryParams(
  params: URLSearchParams,
): CompanyDirectoryFilters {
  const rawQ = params.get("q") ?? "";
  if (rawQ.length > 120 || /\u0000/.test(rawQ)) {
    throw new CustomerError(
      400,
      "INVALID_QUERY",
      "Company search query must be 120 characters or fewer.",
    );
  }
  const q = rawQ.replace(/\s+/g, " ").trim();

  const industry = params.get("industry")?.trim() || null;
  if (industry && (industry.length > 120 || /\u0000/.test(industry))) {
    throw new CustomerError(400, "INVALID_FILTER", "Invalid industry filter.");
  }

  const country = params.get("country")?.trim() || null;
  if (country && (country.length > 100 || /\u0000/.test(country))) {
    throw new CustomerError(400, "INVALID_FILTER", "Invalid country filter.");
  }

  const size = params.get("size")?.trim() || null;
  if (size && (size.length > 30 || /\u0000/.test(size))) {
    throw new CustomerError(
      400,
      "INVALID_FILTER",
      "Invalid company size filter.",
    );
  }

  const hasJobsRaw = params.get("has_jobs");
  if (hasJobsRaw && !["true", "false", "1", "0"].includes(hasJobsRaw)) {
    throw new CustomerError(
      400,
      "INVALID_FILTER",
      "Invalid available-jobs filter.",
    );
  }
  const hasJobs = hasJobsRaw === "true" || hasJobsRaw === "1";

  const sortRaw = params.get("sort")?.trim() || "jobs_desc";
  if (!["jobs_desc", "name_asc", "recent"].includes(sortRaw)) {
    throw new CustomerError(
      400,
      "INVALID_SORT",
      "Invalid company sort option.",
    );
  }

  const rawLimit = params.get("limit")?.trim();
  let limit = 24;
  if (rawLimit) {
    const parsed = Number(rawLimit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) {
      throw new CustomerError(
        400,
        "INVALID_LIMIT",
        "Page size must be an integer between 1 and 50.",
      );
    }
    limit = parsed;
  }

  const cursor = params.get("cursor")?.trim() || null;
  if (cursor && !CURSOR_RE.test(cursor)) {
    throw new CustomerError(
      400,
      "INVALID_CURSOR",
      "Pagination cursor is invalid.",
    );
  }

  return {
    q,
    industry,
    country,
    size,
    hasJobs,
    sort: sortRaw as CompanyDirectorySort,
    limit,
    cursor,
  };
}

export type CustomerJobDetail = CustomerJobCardItem & {
  role_family: string | null;
  description_html: string | null;
  description_text: string | null;
  last_checked_at: string;
  canonical_url: string;
  company_website_url: string | null;
  company_website_domain: string;
  company_careers_url: string | null;
  company_description: string | null;
  company_industry: string | null;
  company_size: string | null;
  company_headquarters_city: string | null;
  company_headquarters_country: string | null;
  /** Skills found in the job's text, most useful first. */
  skills: string[];
  /** The company's own end date for applications. Few companies give one. */
  application_deadline: string | null;
};

export type CustomerClosedJobSummary = {
  id: string;
  slug: string;
  title: string;
  company_id: string;
  company_name: string;
  company_slug: string;
  company_logo_url: string | null;
  locations: CustomerPublicJob["locations"];
  workplace_type: string;
  employment_type: string;
  closed_at: string | null;
  discovered_at: string;
};

export type CustomerJobDetailResponse =
  | {
      availability: "available";
      canonical_slug: string;
      redirect_recommended: boolean;
      job: CustomerJobDetail;
      related_jobs: CustomerJobCardItem[];
      more_company_jobs: CustomerJobCardItem[];
      company_open_job_count: number;
      /** The public page for this job's role, with how many jobs are on it. */
      role_page: { path: string; label: string; count: number } | null;
      /** The same opening posted for other places, each with its own page. */
      other_postings?: { slug: string; places: string[] }[];
    }
  | {
      availability: "closed";
      canonical_slug: string;
      redirect_recommended: boolean;
      job: CustomerClosedJobSummary;
      alternative_jobs: CustomerJobCardItem[];
    };

export type CustomerCompanyDirectoryItem = CustomerPublicCompany & {
  website_url: string | null;
  careers_url: string | null;
  company_size: string | null;
};

export type CustomerCompanyDirectoryResponse = {
  items: CustomerCompanyDirectoryItem[];
  total: number;
  limit: number;
  next_cursor: string | null;
  has_more: boolean;
  facets: {
    industries: { value: string; count: number }[];
    countries: { value: string; count: number }[];
    sizes: { value: string; count: number }[];
  };
};

export type CustomerCompanyProfile = CustomerCompanyDirectoryItem & {
  linkedin_url: string | null;
};

/** Questions, answers and links under a company's jobs (company-about.ts). */
export type CompanyAbout = {
  faqs: Array<{ q: string; a: string }>;
  roles: Array<{ href: string; label: string }>;
  similar: {
    title: string;
    links: Array<{ href: string; label: string }>;
  } | null;
};

export type CustomerCompanyProfileResponse = {
  company: CustomerCompanyProfile;
  about?: CompanyAbout | null;
};

export type AdminJobReportItem = {
  id: string;
  job_id: string;
  job_title: string;
  job_source_status: string;
  job_visibility_status: string;
  job_is_customer_eligible: boolean;
  company_id: string;
  company_name: string;
  reporter_type: "customer" | "guest";
  reason: JobReportReason;
  description: string | null;
  status: JobReportStatus;
  open_report_count: number;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by_name: string | null;
  resolution_notes: string | null;
  version: number;
};

export type AdminJobReportsResponse = {
  items: AdminJobReportItem[];
  total: number;
  pending_count: number;
  under_review_count: number;
  resolved_count: number;
  dismissed_count: number;
  page: number;
  pages: number;
  page_size: number;
};

export type AdminCustomerMetrics = {
  registered_customers: number;
  onboarded_customers: number;
  outbound_apply_clicks: number;
  outbound_apply_clicks_7d: number;
  pending_job_reports: number;
  top_clicked_companies: {
    company_id: string;
    company_name: string;
    company_slug: string;
    click_count: number;
  }[];
};
