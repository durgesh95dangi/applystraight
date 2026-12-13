# src/admin/companies/api.ts

Implementation module in src/admin/companies.

Source: [src/admin/companies/api.ts](../../src/admin/companies/api.ts). Snapshot SHA-256: `626eabb308e359d2870bfb8ae3f66a67e6ca9625c46e8e3acc65c977ba12c968`.

## Exports

- `ApiError`
- `companyRequest`
- `useCompanyResource`
- `saveCompany`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| companyRequest | 28 | `export async function companyRequest&lt;T>( path: string, options?: RequestInit, ): Promise&lt;T>` |
| useCompanyResource | 57 | `export function useCompanyResource&lt;T>(path: string)` |
| saveCompany | 86 | `export function saveCompany(data: unknown, company?: Company)` |

## Direct dependencies

- `react`
- [src/shared/companies.ts](../../src/shared/companies.ts)

## Importing modules

- [src/admin/AdministrationPages.tsx](../../src/admin/AdministrationPages.tsx)
- [src/admin/ats/BoardForm.tsx](../../src/admin/ats/BoardForm.tsx)
- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)
- [src/admin/ats/ExtractionDialog.tsx](../../src/admin/ats/ExtractionDialog.tsx)
- [src/admin/companies/CompanyBulkActions.tsx](../../src/admin/companies/CompanyBulkActions.tsx)
- [src/admin/companies/CompanyDetails.tsx](../../src/admin/companies/CompanyDetails.tsx)
- [src/admin/companies/CompanyForm.tsx](../../src/admin/companies/CompanyForm.tsx)
- [src/admin/companies/CompanyList.tsx](../../src/admin/companies/CompanyList.tsx)
- [src/admin/companies/CompanySyncSettings.tsx](../../src/admin/companies/CompanySyncSettings.tsx)
- [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx)
- [src/admin/Dashboard.tsx](../../src/admin/Dashboard.tsx)
- [src/admin/imports/CompanyImportPage.tsx](../../src/admin/imports/CompanyImportPage.tsx)
- [src/admin/intelligence/IntelligencePage.tsx](../../src/admin/intelligence/IntelligencePage.tsx)
- [src/admin/intelligence/JobIntelligenceSummary.tsx](../../src/admin/intelligence/JobIntelligenceSummary.tsx)
- [src/admin/jobs/DuplicateReview.tsx](../../src/admin/jobs/DuplicateReview.tsx)
- [src/admin/jobs/Ingestion.tsx](../../src/admin/jobs/Ingestion.tsx)
- [src/admin/jobs/JobControls.tsx](../../src/admin/jobs/JobControls.tsx)
- [src/admin/jobs/JobDetails.tsx](../../src/admin/jobs/JobDetails.tsx)
- [src/admin/jobs/JobFilters.tsx](../../src/admin/jobs/JobFilters.tsx)
- [src/admin/jobs/JobForm.tsx](../../src/admin/jobs/JobForm.tsx)
- [src/admin/jobs/JobList.tsx](../../src/admin/jobs/JobList.tsx)
- [src/admin/jobs/JobReports.tsx](../../src/admin/jobs/JobReports.tsx)
- [src/admin/jobs/StoredJobs.tsx](../../src/admin/jobs/StoredJobs.tsx)
- [src/admin/normalization/NormalizationPage.tsx](../../src/admin/normalization/NormalizationPage.tsx)
- [src/admin/SynchronizationPage.tsx](../../src/admin/SynchronizationPage.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
