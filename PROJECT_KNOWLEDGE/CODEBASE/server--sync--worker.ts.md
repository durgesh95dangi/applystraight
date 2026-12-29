# server/sync/worker.ts

Durable queue, fenced attempts and worker recovery.

Source: [server/sync/worker.ts](../../server/sync/worker.ts). Snapshot SHA-256: `cdcc0b1ad9cb9c3fdf75371e517f577266a75712116e8b27d7e5638f1b61ca24`.

## Exports

- `queueName`
- `fence`
- `createSyncWorker`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| fence | 22 | `export async function fence(client: PoolClient, id: string, token: string)` |
| createSyncWorker | 29 | `export function createSyncWorker( pool: Pool, fetcher: AtsFetch = fetch, checkpoints: { checkpoint?: (name: string, id: string) => Promise&lt;void>; } = {}, )` |
| start | 62 | `async function start(kind = "worker")` |
| heartbeat | 70 | `async function heartbeat()` |
| dispatch | 95 | `async function dispatch()` |
| retain | 167 | `async function retain()` |
| claim | 194 | `async function claim(config: SyncSettings)` |
| settle | 241 | `async function settle( id: string, token: string, task: Task, status: string, complete: boolean, )` |
| reconcile | 287 | `async function reconcile( context: RunContext, ids: string[], complete: boolean, config: SyncSettings, policy: string, )` |
| processTask | 434 | `async function processTask( item: NonNullable&lt;Awaited&lt;ReturnType&lt;typeof claim>>>, config: SyncSettings, )` |
| ensure | 443 | `` |
| tick | 740 | `async function tick()` |
| stop | 754 | `async function stop()` |

## Direct dependencies

- `node:crypto`
- `pg`
- `pg-boss`
- [server/sync/repository.ts](../../server/sync/repository.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/ats/extraction/engine.ts](../../server/ats/extraction/engine.ts)
- [server/ats/http.ts](../../server/ats/http.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [src/shared/sync.ts](../../src/shared/sync.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/ats/provider-slots.ts](../../server/ats/provider-slots.ts)
- [server/intelligence/worker.ts](../../server/intelligence/worker.ts)
- [server/pg-client.ts](../../server/pg-client.ts)

## Importing modules

- [scripts/qa-live-worker.mjs](../../scripts/qa-live-worker.mjs)
- [scripts/sync-crash-fixture.mjs](../../scripts/sync-crash-fixture.mjs)
- [scripts/sync-worker.mjs](../../scripts/sync-worker.mjs)
- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [tests/admin-completion.spec.ts](../../tests/admin-completion.spec.ts)
- [tests/synchronization.spec.ts](../../tests/synchronization.spec.ts)

## Literal SQL and API references

- `directapply_auth.assert_sync_lease`
- `directapply_auth.prune_expired_jobs`
- `directapply_queue.job`
- `public.admin_tasks`
- `public.companies`
- `public.company_boards`
- `public.company_sync_schedules`
- `public.job_activity_logs`
- `public.job_ingestion_runs`
- `public.jobs`
- `public.normalization_rule_versions`
- `public.sync_board_settings`
- `public.sync_job_results`
- `public.sync_observations` (only deletes old rows; not written since 29 December 2026)
- `public.sync_runs`
- `public.sync_workers`



## Validation and errors



Error identifiers: ANOMALY_REVIEW_REQUIRED, INVALID_TASK, QUEUE_ERROR, SYNC_FAILED
