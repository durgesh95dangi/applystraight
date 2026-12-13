# server/sync/repository.ts

Implementation module in server/sync.

Source: [server/sync/repository.ts](../../server/sync/repository.ts). Snapshot SHA-256: `35d442831175d0907d70f1e3e8c92ed1f017be3168f00ca6a05c8894b6453bf9`.

## Exports

- `active`
- `publicSyncRun`
- `event`
- `createSyncRepository`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| uuid | 5 | `v: string` |
| publicSyncRun | 8 | `export function publicSyncRun(row: Record&lt;string, any>)` |
| event | 14 | `export async function event( db: Pick&lt;PoolClient, "query">, name: string, run: string \| null = null, worker: string \| null = null, actor: string \| null = null, code: string \| null = null, )` |
| createSyncRepository | 32 | `export function createSyncRepository(pool: Pool)` |
| settings | 33 | `async function settings()` |
| enqueue | 37 | `async function enqueue( board: string, actor: string \| null, trigger = "manual_sync", client: Pick&lt;PoolClient, "query"> = pool, ): Promise&lt;Record&lt;string, any>>` |
| enqueueProvider | 98 | `async function enqueueProvider(provider: Provider, actor: string)` |
| schedule | 142 | `async function schedule()` |
| saveSettings | 180 | `async function saveSettings(actor: string, input: unknown, board?: string)` |
| action | 221 | `async function action( id: string, action: string, actor: string, reason?: unknown, )` |
| statistics | 320 | `async function statistics()` |
| overview | 339 | `async function overview(params: URLSearchParams)` |
| bind | 370 | `value: unknown` |
| detail | 475 | `async function detail(id: string)` |

## Direct dependencies

- `pg`
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/shared/sync.ts](../../src/shared/sync.ts)

## Importing modules

- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [server/companies.ts](../../server/companies.ts)
- [server/sync/service.ts](../../server/sync/service.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)

## Literal SQL and API references

- `directapply_auth.next_company_sync`
- `directapply_auth.sync_priority`
- `directapply_auth.sync_queue_state`
- `public.companies`
- `public.company_boards`
- `public.company_sync_schedules`
- `public.job_ingestion_runs`
- `public.sync_board_settings`
- `public.sync_events`
- `public.sync_runs`
- `public.sync_settings`
- `public.sync_workers`



## Validation and errors



Error identifiers: COMPANY_SCHEDULE_REQUIRED, INVALID_ACTION, INVALID_CONFIGURATION, INVALID_FILTER, INVALID_INPUT, INVALID_PRIORITY, NOT_FOUND, NOT_RETRYABLE, REASON_REQUIRED, VERSION_CONFLICT
