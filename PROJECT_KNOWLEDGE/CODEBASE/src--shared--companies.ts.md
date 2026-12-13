# src/shared/companies.ts

Implementation module in src/shared.

Source: [src/shared/companies.ts](../../src/shared/companies.ts). Snapshot SHA-256: `c902f5a68d0fbb523a10b49d59aa932d2dfba6cbc509d56d6bdbffba1ff4f46b`.

## Exports

- `companySizes`
- `companyFields`
- `CompanyField`
- `CompanyInput`
- `Company`
- `CompanySummary`
- `CompanyMetrics`
- `CompanyDetailsData`
- `CompanyList`
- `CompanyListItem`
- `CompanyDashboard`
- `FieldErrors`
- `CompanyError`
- `normalizeCompanyUrl`
- `websiteDomain`
- `validateCompany`
- `emptyCompany`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| normalizeCompanyUrl | 130 | `export function normalizeCompanyUrl(raw: string): string` |
| websiteDomain | 164 | `export function websiteDomain(url: string)` |
| validateCompany | 168 | `export function validateCompany( raw: unknown, partial = false, ): { data: Partial&lt;CompanyInput>; expectedVersion?: number; fields: FieldErrors; }` |

## Direct dependencies



## Importing modules

- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/admin/service.ts](../../server/admin/service.ts)
- [server/auth.ts](../../server/auth.ts)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/companies.ts](../../server/companies.ts)
- [server/imports/csv.ts](../../server/imports/csv.ts)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/input.ts](../../server/input.ts)
- [server/intelligence/csv.ts](../../server/intelligence/csv.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/sync/company-schedules.ts](../../server/sync/company-schedules.ts)
- [server/sync/repository.ts](../../server/sync/repository.ts)
- [server/sync/service.ts](../../server/sync/service.ts)
- [src/admin/ats/BoardForm.tsx](../../src/admin/ats/BoardForm.tsx)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/companies/CompanyDetails.tsx](../../src/admin/companies/CompanyDetails.tsx)
- [src/admin/companies/CompanyFilters.tsx](../../src/admin/companies/CompanyFilters.tsx)
- [src/admin/companies/CompanyForm.tsx](../../src/admin/companies/CompanyForm.tsx)
- [src/admin/companies/CompanyList.tsx](../../src/admin/companies/CompanyList.tsx)
- [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx)
- [src/admin/Dashboard.tsx](../../src/admin/Dashboard.tsx)
- [src/admin/jobs/JobControls.tsx](../../src/admin/jobs/JobControls.tsx)
- [src/shared/admin.ts](../../src/shared/admin.ts)
- [src/shared/imports.ts](../../src/shared/imports.ts)
- [src/shared/sync.ts](../../src/shared/sync.ts)
- [tests/companies.spec.ts](../../tests/companies.spec.ts)
- [tests/qa-phase-4-6.spec.ts](../../tests/qa-phase-4-6.spec.ts)

## Literal SQL and API references





## Validation and errors

`validateCompany`

Error identifiers: INVALID_INPUT
