# src/shared/customer-completion.ts

Implementation module in src/shared.

Source: [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts). Snapshot SHA-256: `b4ea3c332140dc852397dabc8294a87327451ee1a8554519f69236bd344ee862`.

## Exports

- `slugifyText`
- `buildJobSlug`
- `extractUuidFromSlug`
- `jobReportReasons`
- `JobReportReason`
- `jobReportReasonLabels`
- `jobReportStatuses`
- `JobReportStatus`
- `applicationSourceContexts`
- `ApplicationSourceContext`
- `validateJobReportInput`
- `validateJobReportReviewInput`
- `validateApplyClickInput`
- `CompanyDirectorySort`
- `CompanyDirectoryFilters`
- `validateCompanyDirectoryParams`
- `CustomerJobDetail`
- `CustomerClosedJobSummary`
- `CustomerJobDetailResponse`
- `CustomerCompanyDirectoryItem`
- `CustomerCompanyDirectoryResponse`
- `CustomerCompanyProfile`
- `CustomerCompanyProfileResponse`
- `AdminJobReportItem`
- `AdminJobReportsResponse`
- `AdminCustomerMetrics`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| slugifyText | 14 | `export function slugifyText(value: string, maxLen = 60): string` |
| buildJobSlug | 26 | `export function buildJobSlug( title: string, companyName: string, jobId: string, ): string` |
| extractUuidFromSlug | 37 | `export function extractUuidFromSlug(slugOrId: string): string \| null` |
| validateJobReportInput | 87 | `export function validateJobReportInput(raw: unknown): { reason: JobReportReason; description: string \| null; }` |
| validateJobReportReviewInput | 143 | `export function validateJobReportReviewInput(raw: unknown): { action: "start_review" \| "resolve" \| "dismiss"; expected_version: number; resolution_notes: string \| null; }` |
| validateApplyClickInput | 224 | `export function validateApplyClickInput(raw: unknown): { source_context: ApplicationSourceContext; }` |
| validateCompanyDirectoryParams | 253 | `export function validateCompanyDirectoryParams( params: URLSearchParams, ): CompanyDirectoryFilters` |

## Direct dependencies

- [src/shared/customer.ts](../../src/shared/customer.ts)
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)

## Importing modules

- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/customer/companies-directory.ts](../../server/customer/companies-directory.ts)
- [server/customer/eligibility.ts](../../server/customer/eligibility.ts)
- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)
- [server/customer/public-service.ts](../../server/customer/public-service.ts)
- [server/customer/seo.ts](../../server/customer/seo.ts)
- [server/jobs/management-reports.ts](../../server/jobs/management-reports.ts)
- [src/admin/jobs/JobReports.tsx](../../src/admin/jobs/JobReports.tsx)
- [src/components/customer/CompanyCard.tsx](../../src/components/customer/CompanyCard.tsx)
- [src/components/customer/JobCard.tsx](../../src/components/customer/JobCard.tsx)
- [src/customer/CompaniesPages.tsx](../../src/customer/CompaniesPages.tsx)
- [src/customer/JobDetailPage.tsx](../../src/customer/JobDetailPage.tsx)
- [src/lib/customer/discovery.ts](../../src/lib/customer/discovery.ts)

## Literal SQL and API references





## Validation and errors

`validateJobReportInput`, `validateJobReportReviewInput`, `validateApplyClickInput`, `validateCompanyDirectoryParams`

Error identifiers: INVALID_ACTION, INVALID_CURSOR, INVALID_FILTER, INVALID_INPUT, INVALID_LIMIT, INVALID_NOTES, INVALID_QUERY, INVALID_SORT, INVALID_VERSION, NOTES_REQUIRED, VALIDATION_FAILED
