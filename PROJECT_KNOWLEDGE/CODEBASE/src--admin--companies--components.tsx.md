# src/admin/companies/components.tsx

Implementation module in src/admin/companies.

Source: [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx). Snapshot SHA-256: `b47eec68d735295660711505e6ff957374f3ddbe88c0de5d069bdcc49fb5b5dc`.

## Exports

- `CompanyLogo`
- `CompanyStatusBadge`
- `ExternalCompanyLink`
- `CompanyStats`
- `CompanyRowActions`
- `CompanyStatusDialog`
- `CompanyLoading`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| CompanyLogo | 27 | `export function CompanyLogo({ name }: { name: string })` |
| CompanyStatusBadge | 41 | `export function CompanyStatusBadge({ status }: { status: Company["status"] })` |
| ExternalCompanyLink | 48 | `export function ExternalCompanyLink({ url, children, }: { url: string; children: React.ReactNode; })` |
| CompanyStats | 69 | `export function CompanyStats({ summary, loading, }: { summary?: CompanySummary; loading: boolean; })` |
| CompanyRowActions | 102 | `export function CompanyRowActions({ company, onStatus, onSyncNow, syncBusy = false, }: { company: Company; onStatus: (company: Company) => void; onSyncNow?: (company: Company) => void; syncBusy?: boolean; })` |
| CompanyStatusDialog | 183 | `export function CompanyStatusDialog({ company, onClose, onSaved, }: { company: Company \| null; onClose: () => void; onSaved: (company: Company) => void; })` |
| confirm | 195 | `async function confirm()` |
| CompanyLoading | 258 | `export function CompanyLoading()` |

## Direct dependencies

- [src/components/ui/dropdown-menu.tsx](../../src/components/ui/dropdown-menu.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/alert-dialog.tsx](../../src/components/ui/alert-dialog.tsx)
- `react`
- `react-router-dom`
- `lucide-react`
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/components/RowActions.tsx](../../src/admin/components/RowActions.tsx)
- [src/admin/Dashboard.tsx](../../src/admin/Dashboard.tsx)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)

## Importing modules

- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)
- [src/admin/companies/CompanyDetails.tsx](../../src/admin/companies/CompanyDetails.tsx)
- [src/admin/companies/CompanyForm.tsx](../../src/admin/companies/CompanyForm.tsx)
- [src/admin/companies/CompanyList.tsx](../../src/admin/companies/CompanyList.tsx)
- [src/admin/jobs/DuplicateReview.tsx](../../src/admin/jobs/DuplicateReview.tsx)
- [src/admin/jobs/JobDetails.tsx](../../src/admin/jobs/JobDetails.tsx)
- [src/admin/jobs/JobForm.tsx](../../src/admin/jobs/JobForm.tsx)
- [src/admin/jobs/JobList.tsx](../../src/admin/jobs/JobList.tsx)
- [src/admin/jobs/JobReports.tsx](../../src/admin/jobs/JobReports.tsx)
- [src/admin/jobs/StoredJobs.tsx](../../src/admin/jobs/StoredJobs.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
