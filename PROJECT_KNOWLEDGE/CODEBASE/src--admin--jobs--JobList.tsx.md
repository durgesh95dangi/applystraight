# src/admin/jobs/JobList.tsx

Implementation module in src/admin/jobs.

Source: [src/admin/jobs/JobList.tsx](../../src/admin/jobs/JobList.tsx). Snapshot SHA-256: `4b35b82173969393d4b909c014269dbb977b6f0c92e086f0e625435fb349bc3d`.

## Exports

- `JobList`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| humanLabel | 38 | `value: string` |
| JobList | 44 | `export default function JobList({ company, review = false, }: { company?: string; review?: boolean; })` |
| apply | 68 | `function apply(next: URLSearchParams)` |

## Direct dependencies

- [src/admin/components/InfoTip.tsx](../../src/admin/components/InfoTip.tsx)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/dropdown-menu.tsx](../../src/components/ui/dropdown-menu.tsx)
- [src/components/ui/table.tsx](../../src/components/ui/table.tsx)
- [src/components/ui/checkbox.tsx](../../src/components/ui/checkbox.tsx)
- `react`
- `react-router-dom`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/shared/job-management.ts](../../src/shared/job-management.ts)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/components/RowActions.tsx](../../src/admin/components/RowActions.tsx)
- [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx)
- [src/admin/jobs/JobControls.tsx](../../src/admin/jobs/JobControls.tsx)
- [src/admin/jobs/StoredJobs.tsx](../../src/admin/jobs/StoredJobs.tsx)
- [src/admin/jobs/JobFilters.tsx](../../src/admin/jobs/JobFilters.tsx)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)

## Literal SQL and API references



- `/api/admin/jobs/bulk`
- `/api/admin/jobs?`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
