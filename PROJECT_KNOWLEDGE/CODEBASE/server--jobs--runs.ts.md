# server/jobs/runs.ts

Implementation module in server/jobs.

Source: [server/jobs/runs.ts](../../server/jobs/runs.ts). Snapshot SHA-256: `434548b6a3003aea4e89cc68cbe59bb37d392d636f6edb57a48f7fa86dd2ce7e`.

## Exports

- `RunContext`
- `runColumns`
- `runDto`
- `createRunRepository`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| runDto | 14 | `export function runDto(row: Record&lt;string, unknown>): IngestionRun` |
| createRunRepository | 23 | `export function createRunRepository(pool: Pool)` |
| get | 24 | `async function get(id: string)` |
| start | 39 | `async function start(board: CompanyBoard, actor: string)` |
| metadata | 127 | `async function metadata( context: RunContext, data: { source_records_received: number \| null; extracted_records: number; normalization_version: string \| null; snapshot_complete: boolean; duplicate_source_records: number; excluded_records?: number; warnings: string[]; }, )` |
| finish | 160 | `async function finish( context: RunContext, sourceStatus: string, error?: { code: string; message: string }, extraSkipped = 0, )` |

## Direct dependencies

- `pg`
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/shared/jobs.ts](../../src/shared/jobs.ts)

## Importing modules

- [scripts/final-qa-load.mjs](../../scripts/final-qa-load.mjs)
- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.security_audit_log`
- `directapply_auth.user`
- `public.companies`
- `public.company_boards`
- `public.job_ingestion_runs`
- `public.sync_runs`



## Validation and errors



Error identifiers: INGESTION_CONCURRENCY_LIMIT, INGESTION_RATE_LIMIT, RUN_NOT_FOUND
