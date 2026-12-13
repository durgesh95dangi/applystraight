# server/jobs/queries.ts

Implementation module in server/jobs.

Source: [server/jobs/queries.ts](../../server/jobs/queries.ts). Snapshot SHA-256: `b6312ed55f050166d5b979680950dca2627af8717f182d7b47a92f02ee2eaa19`.

## Exports

- `uuid`
- `createJobQueries`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| uuid | 9 | `value: string` |
| invalid | 11 | `` |
| createJobQueries | 18 | `export function createJobQueries(pool: Pool)` |
| parameters | 19 | `function parameters(params: URLSearchParams, history = false)` |
| history | 53 | `async function history(params: URLSearchParams)` |
| statistics | 84 | `async function statistics(company?: string): Promise&lt;JobStatistics>` |
| list | 87 | `async function list(params: URLSearchParams): Promise&lt;StoredJobsList>` |

## Direct dependencies

- `pg`
- [src/shared/jobs.ts](../../src/shared/jobs.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)

## Importing modules

- [scripts/final-qa-load.mjs](../../scripts/final-qa-load.mjs)
- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [server/companies.ts](../../server/companies.ts)
- [server/jobs/duplicate-management.ts](../../server/jobs/duplicate-management.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/management-reports.ts](../../server/jobs/management-reports.ts)
- [server/jobs/management-service.ts](../../server/jobs/management-service.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)

## Literal SQL and API references

- `directapply_auth.user`
- `public.companies`
- `public.company_boards`
- `public.job_ingestion_runs`



## Validation and errors



Error identifiers: INVALID_QUERY
