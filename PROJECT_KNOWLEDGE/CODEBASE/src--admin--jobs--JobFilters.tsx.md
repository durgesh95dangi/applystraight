# src/admin/jobs/JobFilters.tsx

Implementation module in src/admin/jobs.

Source: [src/admin/jobs/JobFilters.tsx](../../src/admin/jobs/JobFilters.tsx). Snapshot SHA-256: `bf1e3eaa064948ac2afe8a70da5a468d93b22893541fcc6c7d0e89d672d609ce`.

## Exports

- `JobFilters`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| BoardChoice | 95 | `function BoardChoice({ company, value, onChange, }: { company?: string; value: string; onChange: (value: string) => void; })` |
| Fields | 131 | `function Fields({ values, company, review, config, }: { values: URLSearchParams; company?: string; review: boolean; config?: NormalizationConfiguration; })` |
| select | 148 | `key: string, label: string, choices: readonly string[]` |
| JobFilters | 267 | `export default function JobFilters({ params, company, review = false, onChange, onRefresh, }: { params: URLSearchParams; company?: string; review?: boolean; onChange: (next: URLSearchParams) => void; onRefresh: () => void; })` |
| apply | 296 | `function apply(next: URLSearchParams)` |
| queryChange | 301 | `function queryChange(value: string)` |
| display | 318 | `function display(key: string, value: string)` |

## Direct dependencies

- `react-router-dom`
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- `react`
- `lucide-react`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/components/FilterDrawer.tsx](../../src/admin/components/FilterDrawer.tsx)
- [src/admin/jobs/JobControls.tsx](../../src/admin/jobs/JobControls.tsx)

## Importing modules

- [src/admin/jobs/JobList.tsx](../../src/admin/jobs/JobList.tsx)

## Literal SQL and API references



- `/api/admin/boards?page_size=100`
- `/api/admin/normalization/configuration`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
