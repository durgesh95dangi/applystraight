# src/admin/AdministrationPages.tsx

Monitoring, in-app alerts, users and audit.

Source: [src/admin/AdministrationPages.tsx](../../src/admin/AdministrationPages.tsx). Snapshot SHA-256: `c830347cbfa3d1707078a2aaae0893f2ddb9a44d2ce9a1b2443572a2fe0c68b1`.

## Exports

- `UsersPage`
- `AuditLogsPage`
- `AdministrationSettings`
- `MonitoringPage`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| label | 30 | `key: string` |
| time | 31 | `value: unknown` |
| RecordsTable | 33 | `function RecordsTable({ rows, columns, action, }: { rows: Row[]; columns: string[]; action?: (row: Row) => ReactNode; })` |
| Facts | 127 | `function Facts({ data }: { data: Row })` |
| Paginator | 149 | `function Paginator({ page, total, size, change, }: { page: number; total: number; size: number; change: (page: number) => void; })` |
| UsersPage | 190 | `export function UsersPage()` |
| act | 197 | `async function act(event: FormEvent&lt;HTMLFormElement>)` |
| AuditLogsPage | 469 | `export function AuditLogsPage()` |
| AdministrationSettings | 737 | `export function AdministrationSettings()` |
| save | 743 | `async function save(event: FormEvent&lt;HTMLFormElement>)` |
| MonitoringPage | 914 | `export function MonitoringPage()` |
| refresh | 925 | `async function refresh()` |
| alert | 941 | `async function alert(event: FormEvent&lt;HTMLFormElement>)` |

## Direct dependencies

- [src/components/ui/table.tsx](../../src/components/ui/table.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- `lucide-react`
- `react`
- `react-router-dom`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/admin/components/FilterDrawer.tsx](../../src/admin/components/FilterDrawer.tsx)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/session.ts](../../src/admin/session.ts)
- [src/shared/admin.ts](../../src/shared/admin.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/admin/synchronization.css](../../src/admin/synchronization.css)
- [src/admin/components/RecordDetails.tsx](../../src/admin/components/RecordDetails.tsx)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)

## Literal SQL and API references



- `/api/admin/audit-logs?`
- `/api/admin/exports/boards`
- `/api/admin/exports/companies`
- `/api/admin/exports/quality`
- `/api/admin/exports/synchronization`
- `/api/admin/monitoring/alerts/`
- `/api/admin/monitoring/refresh`
- `/api/admin/monitoring?`
- `/api/admin/settings`
- `/api/admin/users/`
- `/api/admin/users?`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
