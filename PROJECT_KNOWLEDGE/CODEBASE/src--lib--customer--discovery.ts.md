# src/lib/customer/discovery.ts

Implementation module in src/lib/customer.

Source: [src/lib/customer/discovery.ts](../../src/lib/customer/discovery.ts). Snapshot SHA-256: `31458765175af83719583259de56299b5740fd9a69dece68c80d67519d46a8b0`.

## Exports

- `fetchPublicJobs`
- `fetchRecentJobs`
- `fetchJobSuggestions`
- `fetchJobFilterFacets`
- `fetchRecommendedJobs`
- `fetchPublicJobDetail`
- `trackJobApplyClick`
- `submitJobReport`
- `fetchPublicCompanies`
- `fetchPublicCompanyProfile`
- `fetchPublicCompanyJobs`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| fetchPublicJobs | 19 | `export function fetchPublicJobs( filters: Partial&lt;CustomerSearchFilters> & { cursor?: string \| null }, signal?: AbortSignal, ): Promise&lt;CustomerFeedResponse>` |
| fetchRecentJobs | 33 | `export function fetchRecentJobs( params?: { discovered?: string; limit?: number; cursor?: string \| null }, signal?: AbortSignal, ): Promise&lt;CustomerFeedResponse>` |
| fetchJobSuggestions | 50 | `export function fetchJobSuggestions( q: string, signal?: AbortSignal, ): Promise&lt;{ suggestions: CustomerSuggestion[] }>` |
| fetchJobFilterFacets | 62 | `export function fetchJobFilterFacets( signal?: AbortSignal, ): Promise&lt;CustomerFilterFacets>` |
| fetchRecommendedJobs | 70 | `export function fetchRecommendedJobs( params?: { limit?: number; cursor?: string \| null }, signal?: AbortSignal, ): Promise&lt;CustomerRecommendationsResponse>` |
| fetchPublicJobDetail | 84 | `export async function fetchPublicJobDetail( idOrSlug: string, signal?: AbortSignal, ): Promise&lt;CustomerJobDetailResponse>` |
| trackJobApplyClick | 114 | `export async function trackJobApplyClick( jobId: string, sourceContext: ApplicationSourceContext, ): Promise&lt;void>` |
| submitJobReport | 131 | `export function submitJobReport( jobId: string, payload: { reason: JobReportReason; description?: string \| null }, ): Promise&lt;{ id: string; status: "pending" }>` |
| fetchPublicCompanies | 148 | `export function fetchPublicCompanies( filters: Partial&lt;CompanyDirectoryFilters>, signal?: AbortSignal, ): Promise&lt;CustomerCompanyDirectoryResponse>` |
| fetchPublicCompanyProfile | 170 | `export function fetchPublicCompanyProfile( slug: string, signal?: AbortSignal, ): Promise&lt;CustomerCompanyProfileResponse>` |
| fetchPublicCompanyJobs | 180 | `export function fetchPublicCompanyJobs( slug: string, filters: Partial&lt;CustomerSearchFilters> & { cursor?: string \| null }, signal?: AbortSignal, ): Promise&lt;CustomerFeedResponse & CustomerCompanyProfileResponse>` |

## Direct dependencies

- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)
- [src/lib/customer/api.ts](../../src/lib/customer/api.ts)

## Importing modules

- [src/components/customer/CustomerNavigation.tsx](../../src/components/customer/CustomerNavigation.tsx)
- [src/components/customer/JobCard.tsx](../../src/components/customer/JobCard.tsx)
- [src/customer/CompaniesPages.tsx](../../src/customer/CompaniesPages.tsx)
- [src/customer/CustomerHomePage.tsx](../../src/customer/CustomerHomePage.tsx)
- [src/customer/ExplorePage.tsx](../../src/customer/ExplorePage.tsx)
- [src/customer/JobDetailPage.tsx](../../src/customer/JobDetailPage.tsx)

## Literal SQL and API references



- `/api/jobs/filters`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
