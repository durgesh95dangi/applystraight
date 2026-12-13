# src/admin/SynchronizationPage.tsx

Company daily schedules and Sync Now; Durable queue, fenced attempts and worker recovery.

Source: [src/admin/SynchronizationPage.tsx](../../src/admin/SynchronizationPage.tsx). Snapshot SHA-256: `2b0da6c92d3f00a5e5434539782e9214d4c6b03f2f3880655656266d6c67099d`.

## Exports

- `BoardSyncSettings`
- `SynchronizationPage`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| stamp | 28 | `v: unknown` |
| BoardSyncSettings | 29 | `export function BoardSyncSettings({ id }: { id: string })` |
| SynchronizationPage | 49 | `export default function SynchronizationPage()` |
| action | 70 | `async function action(id: string, action: string, reason?: string \| number)` |
| choose | 93 | `function choose(next: string)` |

## Direct dependencies

- [src/admin/components/RecordDetails.tsx](../../src/admin/components/RecordDetails.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/ui/table.tsx](../../src/components/ui/table.tsx)
- `lucide-react`
- `react`
- `react-router-dom`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/admin/components/FilterDrawer.tsx](../../src/admin/components/FilterDrawer.tsx)
- [src/admin/components/Page.tsx](../../src/admin/components/Page.tsx)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/admin/companies/api.ts](../../src/admin/companies/api.ts)
- [src/admin/synchronization.css](../../src/admin/synchronization.css)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)
- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)

## Literal SQL and API references



- `/api/admin/boards/`
- `/api/admin/sync/`
- `/api/admin/sync?`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
