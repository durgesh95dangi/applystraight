# server/ats/repository.ts

Implementation module in server/ats.

Source: [server/ats/repository.ts](../../server/ats/repository.ts). Snapshot SHA-256: `4036756cbc99c43b76c2cff07efe49d1e62fc598164995a93e2d5ebb7dca14a7`.

## Exports

- `boardId`
- `createBoardRepository`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| summary | 19 | `where: string` |
| dto | 21 | `function dto(row: Record&lt;string, unknown>): CompanyBoard` |
| boardId | 34 | `export function boardId(id: string)` |
| createBoardRepository | 38 | `export function createBoardRepository( pool: Pool, scope?: (client: PoolClient) => Promise&lt;void>, )` |
| get | 42 | `async function get(id: string)` |
| list | 51 | `async function list(params: URLSearchParams): Promise&lt;BoardList>` |
| bind | 97 | `value: unknown` |
| write | 160 | `async function write( actor: string, data: Partial&lt;BoardInput>, id?: string, version?: number, test?: ConnectionResult, )` |
| withTestLimit | 255 | `async function withTestLimit&lt;T>( actor: string, operation: (client: PoolClient) => Promise&lt;T>, extractionBoard?: string, ): Promise&lt;T>` |
| overview | 333 | `async function overview()` |

## Direct dependencies

- `pg`
- [server/pg-client.ts](../../server/pg-client.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)

## Importing modules

- [scripts/final-qa-load.mjs](../../scripts/final-qa-load.mjs)
- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [server/ats/extraction/service.ts](../../server/ats/extraction/service.ts)
- [server/ats/service.ts](../../server/ats/service.ts)
- [server/companies.ts](../../server/companies.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [server/normalization/service.ts](../../server/normalization/service.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/ats.spec.ts](../../tests/ats.spec.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)
- [tests/qa-phase-4-6.spec.ts](../../tests/qa-phase-4-6.spec.ts)
- [tests/synchronization.spec.ts](../../tests/synchronization.spec.ts)

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `public.companies`
- `public.company_boards`
- `public.job_ingestion_runs`
- `public.jobs`



## Validation and errors



Error identifiers: COMPANY_NOT_FOUND, EXTRACTION_CONCURRENCY_LIMIT, EXTRACTION_RATE_LIMIT, INVALID_ID, INVALID_QUERY, NOT_FOUND, STALE_VERSION, TEST_CONCURRENCY_LIMIT, TEST_RATE_LIMIT
