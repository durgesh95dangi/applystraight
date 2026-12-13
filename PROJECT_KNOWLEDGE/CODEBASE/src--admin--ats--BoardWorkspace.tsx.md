# src/admin/ats/BoardWorkspace.tsx

Provider detection, board setup and connection testing.

Source: [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx). Snapshot SHA-256: `b13248bb69ffa5348e12e5b14293e0626bee4444f9e8e357541243dae6ea81ab`.

## Exports

- `BoardConnectionBadge`
- `BoardWorkspace`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| BoardConnectionBadge | 64 | `export function BoardConnectionBadge({ board }: { board: CompanyBoard })` |
| BoardFilters | 82 | `function BoardFilters({ params, onChange, onAdd, }: { onAdd: () => void; params: URLSearchParams; onChange: (next: URLSearchParams) => void; })` |
| search | 91 | `function search(event: FormEvent&lt;HTMLFormElement>)` |
| BoardEnabledDialog | 238 | `function BoardEnabledDialog({ board, busy, error, onCancel, onConfirm, }: { board: CompanyBoard \| null; busy: boolean; error: string; onCancel: () => void; onConfirm: () => void; })` |
| BoardWorkspace | 289 | `export default function BoardWorkspace({ company, }: { company?: { id: string; name: string; status: string }; })` |
| apply | 312 | `function apply(next: URLSearchParams)` |
| test | 317 | `async function test(board: CompanyBoard)` |
| toggle | 342 | `async function toggle()` |

## Direct dependencies

- [src/admin/components/FeedbackNotice.tsx](../../src/admin/components/FeedbackNotice.tsx)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/components/RowActions.tsx](../../src/admin/components/RowActions.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/alert-dialog.tsx](../../src/components/ui/alert-dialog.tsx)
- [src/components/ui/table.tsx](../../src/components/ui/table.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/dropdown-menu.tsx](../../src/components/ui/dropdown-menu.tsx)
- `react`
- `react-router-dom`
- `lucide-react`
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/admin/components/FilterDrawer.tsx](../../src/admin/components/FilterDrawer.tsx)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/Dashboard.tsx](../../src/admin/Dashboard.tsx)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx)
- [src/admin/ats/BoardForm.tsx](../../src/admin/ats/BoardForm.tsx)
- [src/admin/ats/ExtractionDialog.tsx](../../src/admin/ats/ExtractionDialog.tsx)
- [src/admin/jobs/Ingestion.tsx](../../src/admin/jobs/Ingestion.tsx)
- [src/admin/ats/ats.css](../../src/admin/ats/ats.css)
- [src/admin/SynchronizationPage.tsx](../../src/admin/SynchronizationPage.tsx)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)
- [src/admin/companies/CompanyDetails.tsx](../../src/admin/companies/CompanyDetails.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
