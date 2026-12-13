# src/admin/companies/CompanyList.tsx

Company creation, editing, filters and versioning.

Source: [src/admin/companies/CompanyList.tsx](../../src/admin/companies/CompanyList.tsx). Snapshot SHA-256: `02ddfe7084f5325f0b783138a5d067ebb03e36f722e10d620e15ee57babf2fac`.

## Exports

- `CompanyList`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| CompanyTable | 42 | `function CompanyTable({ items, onStatus, onSyncNow, syncingCompanyIds, selectedIds, onSelect, }: { items: CompanyListItem[]; onStatus: (company: Company) => void; onSyncNow: (company: Company) => void; syncingCompanyIds: string[]; selectedIds: string[]; onSelect: (id: string, checked: boolean) => void; })` |
| Pagination | 141 | `function Pagination({ data, params, onChange, }: { data: CompanyListData; params: URLSearchParams; onChange: (next: URLSearchParams) => void; })` |
| change | 150 | `page: number` |
| CompanyList | 203 | `export default function CompanyList()` |
| syncCompany | 213 | `async function syncCompany(company: Company)` |

## Direct dependencies

- [src/admin/components/FeedbackNotice.tsx](../../src/admin/components/FeedbackNotice.tsx)
- [src/components/ui/table.tsx](../../src/components/ui/table.tsx)
- [src/components/ui/checkbox.tsx](../../src/components/ui/checkbox.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- `react`
- `react-router-dom`
- `lucide-react`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/admin/components/InfoTip.tsx](../../src/admin/components/InfoTip.tsx)
- [src/admin/companies/CompanyFilters.tsx](../../src/admin/companies/CompanyFilters.tsx)
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/companies/CompanyBulkActions.tsx](../../src/admin/companies/CompanyBulkActions.tsx)
- [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
