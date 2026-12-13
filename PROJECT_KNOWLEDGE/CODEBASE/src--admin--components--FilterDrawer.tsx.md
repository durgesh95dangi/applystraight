# src/admin/components/FilterDrawer.tsx

Implementation module in src/admin/components.

Source: [src/admin/components/FilterDrawer.tsx](../../src/admin/components/FilterDrawer.tsx). Snapshot SHA-256: `1f5dd83b5136c90ca4aecbdd1f06ea3dcaaa2c2e3aa2b23140fbee76afe1e771`.

## Exports

- `FilterChip`
- `ActiveFilters`
- `FilterDrawer`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| ActiveFilters | 16 | `export function ActiveFilters({ items, onRemove, onClear, }: { items: FilterChip[]; onRemove: (key: string) => void; onClear: () => void; })` |
| FilterDrawer | 50 | `export function FilterDrawer({ title, description, params, count, onApply, children, }: { title: string; description?: string; params: URLSearchParams; count: number; onApply: (data: FormData) => void; children: (values: URLSearchParams) => ReactNode; })` |

## Direct dependencies

- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/sheet.tsx](../../src/components/ui/sheet.tsx)
- `react`
- `lucide-react`

## Importing modules

- [src/admin/AdministrationPages.tsx](../../src/admin/AdministrationPages.tsx)
- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)
- [src/admin/companies/CompanyFilters.tsx](../../src/admin/companies/CompanyFilters.tsx)
- [src/admin/jobs/DuplicateReview.tsx](../../src/admin/jobs/DuplicateReview.tsx)
- [src/admin/jobs/JobFilters.tsx](../../src/admin/jobs/JobFilters.tsx)
- [src/admin/SynchronizationPage.tsx](../../src/admin/SynchronizationPage.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
