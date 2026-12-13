# src/admin/companies/CompanyFilters.tsx

Implementation module in src/admin/companies.

Source: [src/admin/companies/CompanyFilters.tsx](../../src/admin/companies/CompanyFilters.tsx). Snapshot SHA-256: `b9737698d26be4264d3c38ef9f2b8157f2ccbd84337468c0110de09069dc7584`.

## Exports

- `CompanyFilters`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| CompanyFilters | 17 | `export default function CompanyFilters({ data, params, onChange, actions, }: { actions?: ReactNode; data?: CompanyList; params: URLSearchParams; onChange: (next: URLSearchParams) => void; })` |
| update | 28 | `key: string, value: string` |
| search | 54 | `function search(event: FormEvent&lt;HTMLFormElement>)` |

## Direct dependencies

- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- `react`
- `lucide-react`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/admin/components/FilterDrawer.tsx](../../src/admin/components/FilterDrawer.tsx)

## Importing modules

- [src/admin/companies/CompanyList.tsx](../../src/admin/companies/CompanyList.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
