# src/admin/components/AdminHeader.tsx

Implementation module in src/admin/components.

Source: [src/admin/components/AdminHeader.tsx](../../src/admin/components/AdminHeader.tsx). Snapshot SHA-256: `821c9e29661a9fc4903f1af969c2eabd9f51dd871471669474d9ccc925c3d2d3`.

## Exports

- `Breadcrumbs`
- `AdminHeader`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| Breadcrumbs | 22 | `export function Breadcrumbs({ title, group, }: { title: string; group?: string; })` |
| AdminHeader | 58 | `export function AdminHeader({ user, collapsed, onToggle, title, group, onSignOut, busy, }: { user: AdminUser; collapsed: boolean; onToggle: () => void; title: string; group?: string; onSignOut: () => void; busy: boolean; })` |

## Direct dependencies

- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/sheet.tsx](../../src/components/ui/sheet.tsx)
- [src/components/ui/breadcrumb.tsx](../../src/components/ui/breadcrumb.tsx)
- `lucide-react`
- `react-router-dom`
- [src/admin/components/AdminAccountMenu.tsx](../../src/admin/components/AdminAccountMenu.tsx)
- [src/admin/session.ts](../../src/admin/session.ts)

## Importing modules

- [src/admin/AdminLayout.tsx](../../src/admin/AdminLayout.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
