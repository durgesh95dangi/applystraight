# server/intelligence/worker.ts

Implementation module in server/intelligence.

Source: [server/intelligence/worker.ts](../../server/intelligence/worker.ts). Snapshot SHA-256: `d18296bba4d954ecc88ddf3cb6df7570260787aa77151e2bb2cc9164abd30c4d`.

## Exports

- `classificationQueue`
- `createClassificationWorker`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createClassificationWorker | 7 | `export function createClassificationWorker(pool: Pool, boss: PgBoss)` |
| dispatch | 10 | `async function dispatch()` |
| tick | 108 | `async function tick()` |

## Direct dependencies

- `node:crypto`
- `pg`
- `pg-boss`
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)

## Importing modules

- [server/sync/worker.ts](../../server/sync/worker.ts)

## Literal SQL and API references

- `directapply_queue.job`
- `public.classification_batch_jobs`
- `public.classification_batches`
- `public.classification_settings`
- `public.classification_tasks`
- `public.job_classifications`
- `public.jobs`



## Validation and errors



Error identifiers: CLASSIFICATION_FAILED
