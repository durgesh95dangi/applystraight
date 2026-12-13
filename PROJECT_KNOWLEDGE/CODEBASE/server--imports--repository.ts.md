# server/imports/repository.ts

CSV company import, mapping, confirmation and retries.

Source: [server/imports/repository.ts](../../server/imports/repository.ts). Snapshot SHA-256: `83395666c65d6048b8782411dac62178506d9c98b1f450c8001d14e63cd96aa5`.

## Exports

- `operationsQueue`
- `adminAudit`
- `queueAdminTask`
- `createImportRepository`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| adminAudit | 12 | `export async function adminAudit( db: Pick&lt;PoolClient, "query">, actor: string \| null, action: string, entity: string \| null, fields: Record&lt;string, unknown> = {}, reason?: string, correlation?: string, previous: Record&lt;string, unknown> = {}, )` |
| queueAdminTask | 37 | `export async function queueAdminTask( db: Pick&lt;PoolClient, "query">, kind: string, actor: string, batch: string \| null, board: string \| null = null, row: string \| null = null, )` |
| createImportRepository | 85 | `export function createImportRepository(pool: Pool)` |
| configuration | 86 | `async function configuration()` |
| upload | 93 | `async function upload( actor: string, bytes: Uint8Array, filename: string, mime: string, )` |
| get | 150 | `async function get(id: string, params = new URLSearchParams())` |
| bind | 167 | `v: unknown` |
| history | 223 | `async function history(params: URLSearchParams)` |
| map | 244 | `async function map(actor: string, id: string, input: unknown)` |
| confirm | 293 | `async function confirm( actor: string, id: string, input: unknown, version: unknown, )` |
| action | 356 | `async function action( actor: string, id: string, action: string, rowIds: string[] = [], excluded = true, )` |
| exportRows | 457 | `async function exportRows(id: string, invalidOnly = false)` |
| validateBatch | 492 | `async function validateBatch( id: string, scope: (client: PoolClient) => Promise&lt;void>, )` |

## Direct dependencies

- `pg`
- `node:crypto`
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/shared/admin.ts](../../src/shared/admin.ts)
- [src/shared/imports.ts](../../src/shared/imports.ts)
- [server/imports/csv.ts](../../server/imports/csv.ts)

## Importing modules

- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/admin/service.ts](../../server/admin/service.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [server/jobs/management-reports.ts](../../server/jobs/management-reports.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/sync/company-schedules.ts](../../server/sync/company-schedules.ts)

## Literal SQL and API references

- `directapply_auth.security_audit_log`
- `public.admin_settings`
- `public.admin_tasks`
- `public.companies`
- `public.company_boards`
- `public.company_import_batches`
- `public.company_import_rows`
- `public.sync_runs`



## Validation and errors

`validateBatch`

Error identifiers: IMPORT_NOT_FOUND, INVALID_ACTION, INVALID_ROW, INVALID_ROWS, INVALID_SEARCH
