import {
  buildSearchQueryString,
  type CustomerFeedResponse,
  type CustomerFilterFacets,
  type CustomerJobCardItem,
  type CustomerRecommendationsResponse,
  type CustomerSearchFilters,
  type CustomerSuggestion,
} from "../../shared/jobs-discovery";
import type {
  ApplicationSourceContext,
  CompanyDirectoryFilters,
  CustomerCompanyDirectoryResponse,
  CustomerCompanyProfileResponse,
  CustomerJobDetailResponse,
  JobReportReason,
} from "../../shared/customer-completion";
import { capture } from "../analytics";
import { CustomerApiError, customerRequest } from "./api";

export function fetchPublicJobs(
  filters: Partial<CustomerSearchFilters> & { cursor?: string | null },
  signal?: AbortSignal,
): Promise<CustomerFeedResponse> {
  const qs = buildSearchQueryString(filters);
  const fullQs = filters.cursor
    ? `${qs ? qs + "&" : ""}cursor=${encodeURIComponent(filters.cursor)}`
    : qs;
  return customerRequest<CustomerFeedResponse>(
    `/api/jobs${fullQs ? `?${fullQs}` : ""}`,
    { signal },
  );
}

export function fetchRecentJobs(
  params?: { discovered?: string; limit?: number; cursor?: string | null },
  signal?: AbortSignal,
): Promise<CustomerFeedResponse> {
  const search = new URLSearchParams();
  if (params?.discovered && params.discovered !== "any") {
    search.set("discovered", params.discovered);
  }
  if (params?.limit) search.set("limit", String(params.limit));
  if (params?.cursor) search.set("cursor", params.cursor);
  const qs = search.toString();
  return customerRequest<CustomerFeedResponse>(
    `/api/jobs/recent${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

/**
 * `context` is the current Explore address (filters), so each suggestion's
 * count is the number of jobs shown after picking it.
 */
export function fetchJobSuggestions(
  q: string,
  signal?: AbortSignal,
  context?: URLSearchParams,
): Promise<{ suggestions: CustomerSuggestion[] }> {
  const params = new URLSearchParams(context);
  for (const key of ["q", "cursor", "sort", "limit", "welcome"])
    params.delete(key);
  if (q.trim()) params.set("q", q.trim());
  return customerRequest<{ suggestions: CustomerSuggestion[] }>(
    `/api/jobs/suggestions?${params.toString()}`,
    { signal },
  );
}

/** With filters, job type and location counts are for that list's jobs only. */
export function fetchJobFilterFacets(
  signal?: AbortSignal,
  filters?: Partial<CustomerSearchFilters>,
): Promise<CustomerFilterFacets> {
  const qs = filters
    ? buildSearchQueryString({ ...filters, sort: undefined, limit: undefined })
    : "";
  return customerRequest<CustomerFilterFacets>(
    `/api/jobs/filters${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export function fetchRecommendedJobs(
  params?: { limit?: number; cursor?: string | null; adjacent?: boolean },
  signal?: AbortSignal,
): Promise<CustomerRecommendationsResponse> {
  const search = new URLSearchParams();
  if (params?.limit) search.set("limit", String(params.limit));
  if (params?.cursor) search.set("cursor", params.cursor);
  if (params?.adjacent) search.set("adjacent", "1");
  const qs = search.toString();
  return customerRequest<CustomerRecommendationsResponse>(
    `/api/customer/jobs/recommended${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function fetchPublicJobDetail(
  idOrSlug: string,
  signal?: AbortSignal,
): Promise<CustomerJobDetailResponse> {
  const response = await fetch(`/api/jobs/${encodeURIComponent(idOrSlug)}`, {
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  const text = await response.text();
  let body: Record<string, unknown> | null = null;
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    body = null;
  }
  if (response.ok || response.status === 410) {
    if (body && typeof body === "object" && "availability" in body) {
      return body as unknown as CustomerJobDetailResponse;
    }
  }
  throw new CustomerApiError(
    response.status,
    typeof body?.error === "string"
      ? body.error
      : "We could not load this job listing.",
    typeof body?.code === "string" ? body.code : undefined,
  );
}

export async function trackJobApplyClick(
  jobId: string,
  sourceContext: ApplicationSourceContext,
  details: { job_title?: string; company_name?: string } = {},
): Promise<void> {
  capture("apply_clicked", {
    job_id: jobId,
    source: sourceContext,
    ...details,
  });
  try {
    await fetch(`/api/jobs/${encodeURIComponent(jobId)}/apply-click`, {
      method: "POST",
      keepalive: true,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source_context: sourceContext }),
    });
  } catch {
    // Outbound analytics failure must never block navigating to employer website
  }
}

export function submitJobReport(
  jobId: string,
  payload: { reason: JobReportReason; description?: string | null },
): Promise<{ id: string; status: "pending" }> {
  return customerRequest<{ id: string; status: "pending" }>(
    `/api/jobs/${encodeURIComponent(jobId)}/report`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reason: payload.reason,
        description: payload.description ?? null,
      }),
    },
  );
}

export function fetchPublicCompanies(
  filters: Partial<CompanyDirectoryFilters>,
  signal?: AbortSignal,
): Promise<CustomerCompanyDirectoryResponse> {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.industry) params.set("industry", filters.industry);
  if (filters.country) params.set("country", filters.country);
  if (filters.size) params.set("size", filters.size);
  if (filters.hasJobs) params.set("has_jobs", "true");
  if (filters.sort && filters.sort !== "jobs_desc")
    params.set("sort", filters.sort);
  if (filters.limit && filters.limit !== 24)
    params.set("limit", String(filters.limit));
  if (filters.cursor) params.set("cursor", filters.cursor);
  const qs = params.toString();
  return customerRequest<CustomerCompanyDirectoryResponse>(
    `/api/companies${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export function fetchPublicCompanyProfile(
  slug: string,
  signal?: AbortSignal,
): Promise<CustomerCompanyProfileResponse> {
  return customerRequest<CustomerCompanyProfileResponse>(
    `/api/companies/${encodeURIComponent(slug)}`,
    { signal },
  );
}

export function fetchPublicCompanyJobs(
  slug: string,
  filters: Partial<CustomerSearchFilters> & { cursor?: string | null },
  signal?: AbortSignal,
): Promise<CustomerFeedResponse & CustomerCompanyProfileResponse> {
  const qs = buildSearchQueryString({ ...filters, companies: [] });
  const fullQs = filters.cursor
    ? `${qs ? qs + "&" : ""}cursor=${encodeURIComponent(filters.cursor)}`
    : qs;
  return customerRequest<CustomerFeedResponse & CustomerCompanyProfileResponse>(
    `/api/companies/${encodeURIComponent(slug)}/jobs${fullQs ? `?${fullQs}` : ""}`,
    { signal },
  );
}

/** "Not relevant" on a job card: saves (user, job, role). */
export function markJobNotRelevant(
  jobId: string,
  roleId: string | null,
): Promise<{ flagged: boolean }> {
  capture("job_marked_not_relevant", { job_id: jobId, role_id: roleId });
  return customerRequest<{ flagged: boolean }>(
    `/api/customer/jobs/${encodeURIComponent(jobId)}/not-relevant`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role_id: roleId }),
    },
  );
}

/** Save or hide a job, or undo it. */
export function markJob(
  jobId: string,
  kind: "saved" | "hidden",
  on: boolean,
): Promise<unknown> {
  capture(`job_${kind}`, { job_id: jobId, on });
  return customerRequest(
    `/api/customer/jobs/${encodeURIComponent(jobId)}/${kind}`,
    { method: on ? "PUT" : "DELETE" },
  );
}

export function fetchSavedJobs(
  signal?: AbortSignal,
): Promise<{ items: CustomerJobCardItem[]; total: number; saved: number }> {
  return customerRequest("/api/customer/jobs/saved", { signal });
}

export function undoJobNotRelevant(
  jobId: string,
): Promise<{ flagged: boolean }> {
  return customerRequest<{ flagged: boolean }>(
    `/api/customer/jobs/${encodeURIComponent(jobId)}/not-relevant`,
    { method: "DELETE" },
  );
}
