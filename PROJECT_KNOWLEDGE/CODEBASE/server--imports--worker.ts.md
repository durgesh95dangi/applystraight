# server/imports/worker.ts

Implementation module in server/imports.

Source: [server/imports/worker.ts](../../server/imports/worker.ts). Snapshot SHA-256: `19d9c236887843bd8b5bb083ed17a4433c605ff8ebe1dd650940c9b266b20032`.

## Exports

- `createOperationsWorker`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createOperationsWorker | 17 | `export function createOperationsWorker( pool: Pool, boss: PgBoss, workerId: string, fetcher: AtsFetch = fetch, )` |
| scope | 25 | `async function scope( client: PoolClient, row: Record&lt;string, any>, token: string, )` |
| heartbeat | 36 | `async function heartbeat()` |
| dispatch | 55 | `async function dispatch()` |
| importChunk | 120 | `async function importChunk(row: Record&lt;string, any>, token: string)` |
| fencedQuery | 121 | `async function fencedQuery(sql: string, values: unknown[])` |
| scoped | 153 | `client: PoolClient` |
| verify | 343 | `async function verify(row: Record&lt;string, any>, token: string)` |
| scoped | 344 | `client: PoolClient` |
| settle | 393 | `async function settle( task: Task, row: Record&lt;string, any>, token: string, result: Record&lt;string, unknown>, )` |
| tick | 447 | `async function tick()` |
| retain | 563 | `async function retain()` |

## Direct dependencies

- `pg`
- `pg-boss`
- `node:crypto`
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/ats/tester.ts](../../server/ats/tester.ts)
- [server/ats/http.ts](../../server/ats/http.ts)
- [src/shared/imports.ts](../../src/shared/imports.ts)
- [server/ats/provider-slots.ts](../../server/ats/provider-slots.ts)

## Importing modules

- [server/sync/worker.ts](../../server/sync/worker.ts)

## Literal SQL and API references

- `directapply_auth.assert_admin_task`
- `directapply_queue.job`
- `public.admin_tasks`
- `public.companies`
- `public.company_boards`
- `public.company_import_batches`
- `public.company_import_rows`
- `public.operational_alerts`
- `public.sync_runs`
- `public.sync_settings`



## Validation and errors



Error identifiers: BOARD_OWNERSHIP_CONFLICT, COMPANY_NOT_FOUND, CONNECTION_FAILED, INVALID_TASK, OPERATION_FAILED, ROW_PROCESSING_FAILED
