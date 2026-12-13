# src/admin/imports/CompanyImportPage.tsx

CSV company import, mapping, confirmation and retries.

Source: [src/admin/imports/CompanyImportPage.tsx](../../src/admin/imports/CompanyImportPage.tsx). Snapshot SHA-256: `d93f30445c055a13bfc296a3c683b159cb820ed6f40a287ba2ce723b1fedd4ac`.

## Exports

- `CompanyImportPage`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| Paging | 33 | `function Paging({ page, total, size, onChange, }: { page: number; total: number; size: number; onChange: (page: number) => void; })` |
| CompanyImportPage | 66 | `export default function CompanyImportPage()` |
| upload | 96 | `async function upload(event: FormEvent&lt;HTMLFormElement>)` |
| action | 121 | `async function action(name: string, input: Row = {})` |
| confirm | 138 | `function confirm(event: FormEvent&lt;HTMLFormElement>)` |

## Direct dependencies

- [src/components/ui/alert.tsx](../../src/components/ui/alert.tsx)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/components/RecordDetails.tsx](../../src/admin/components/RecordDetails.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/table.tsx](../../src/components/ui/table.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/checkbox.tsx](../../src/components/ui/checkbox.tsx)
- `react`
- `react-router-dom`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/shared/imports.ts](../../src/shared/imports.ts)
- [src/admin/synchronization.css](../../src/admin/synchronization.css)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)

## Literal SQL and API references



- `/api/admin/company-imports`
- `/api/admin/company-imports/`
- `/api/admin/company-imports/template`
- `/api/admin/company-imports?`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
