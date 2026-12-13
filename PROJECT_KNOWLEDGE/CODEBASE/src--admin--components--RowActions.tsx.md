# src/admin/components/RowActions.tsx

Implementation module in src/admin/components.

Source: [src/admin/components/RowActions.tsx](../../src/admin/components/RowActions.tsx). Snapshot SHA-256: `4f0a6dd8f26fa1d1da58ddbb4f1ee404ca17fef6a93fa57bf2b7279591b82fc3`.

## Exports

- `RowActions`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| RowActions | 38 | `export function RowActions({ view, edit, remove, more, run, }: { view?: RowLinkOrButton; edit?: RowLinkOrButton; remove?: { onClick: () => void; label: string; title?: string; isInactive?: boolean; disabled?: boolean; }; more?: { label: string; id?: string; disabled?: boolean; children: ReactNode; }; run?: { onClick: () => void; label: string; title?: string; disabled?: boolean; loading?: boolean; }; })` |

## Direct dependencies

- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/dropdown-menu.tsx](../../src/components/ui/dropdown-menu.tsx)
- `lucide-react`
- `react`
- `react-router-dom`

## Importing modules

- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)
- [src/admin/companies/components.tsx](../../src/admin/companies/components.tsx)
- [src/admin/jobs/JobList.tsx](../../src/admin/jobs/JobList.tsx)
- [src/DesignSystem.tsx](../../src/DesignSystem.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
