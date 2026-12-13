# src/admin/companies/CompanyForm.tsx

Implementation module in src/admin/companies.

Source: [src/admin/companies/CompanyForm.tsx](../../src/admin/companies/CompanyForm.tsx). Snapshot SHA-256: `8504a7dfe8834eb3b5550cc24e8ab0b81ddafa2db0ba9830f81e10a1cf0f21cc`.

## Exports

- `CompanyFormPage`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| useUnsavedChanges | 28 | `function useUnsavedChanges( dirty: boolean, confirm: (title: string, description: string) => Promise&lt;boolean>, )` |
| unload | 35 | `event: BeforeUnloadEvent` |
| click | 39 | `event: MouseEvent` |
| CompanyForm | 135 | `function CompanyForm({ company }: { company?: Company })` |
| submit | 171 | `async function submit(event: FormEvent)` |
| CompanyFormPage | 411 | `export default function CompanyFormPage()` |
| EditCompany | 427 | `function EditCompany({ id }: { id: string })` |

## Direct dependencies

- [src/admin/components/useConfirmDialog.tsx](../../src/admin/components/useConfirmDialog.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/textarea.tsx](../../src/components/ui/textarea.tsx)
- `react`
- `react-router-dom`
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx)
- [src/admin/companies/CompanyScheduleFields.tsx](../../src/admin/companies/CompanyScheduleFields.tsx)
- [src/shared/sync.ts](../../src/shared/sync.ts)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: STALE_VERSION
