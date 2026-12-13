# src/admin/companies/CompanyBulkActions.tsx

Implementation module in src/admin/companies.

Source: [src/admin/companies/CompanyBulkActions.tsx](../../src/admin/companies/CompanyBulkActions.tsx). Snapshot SHA-256: `e71e807268dbe73a9c156cc4110c415842e89d5a75039a68e6bafefa924b67ae`.

## Exports

- `CompanyBulkActions`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| CompanyBulkActions | 27 | `export function CompanyBulkActions({ ids, names, onClear, onDone, }: { ids: string[]; names: Record&lt;string, string>; onClear: () => void; onDone: () => void; })` |
| submit | 47 | `async function submit(event: FormEvent&lt;HTMLFormElement>)` |

## Direct dependencies

- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/dialog.tsx](../../src/components/ui/dialog.tsx)
- [src/components/ui/checkbox.tsx](../../src/components/ui/checkbox.tsx)
- [src/components/ui/dropdown-menu.tsx](../../src/components/ui/dropdown-menu.tsx)
- `react`
- `lucide-react`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)

## Importing modules

- [src/admin/companies/CompanyList.tsx](../../src/admin/companies/CompanyList.tsx)

## Literal SQL and API references



- `/api/admin/companies/bulk`
- `/api/admin/exports/boards?`
- `/api/admin/exports/companies?`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
