# server/companies/repository.ts

Company creation, editing, filters and versioning.

Source: [server/companies/repository.ts](../../server/companies/repository.ts). Snapshot SHA-256: `fe5f0f6ce62f83e87e108a43e077675b82e67208bc5a49660dd60d4f0086d0de`.

## Exports

- `createCompanyRepository`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| dto | 17 | `function dto(row: Record&lt;string, unknown>): Company` |
| validId | 25 | `function validId(id: string)` |
| createCompanyRepository | 31 | `export function createCompanyRepository( pool: Pool, scope?: (client: PoolClient) => Promise&lt;void>, )` |
| get | 35 | `async function get(id: string): Promise&lt;CompanyDetailsData>` |
| write | 50 | `async function write( actor: string, data: Partial&lt;CompanyInput>, id?: string, version?: number, schedule?: unknown, )` |
| list | 152 | `async function list(params: URLSearchParams): Promise&lt;CompanyList>` |
| bind | 213 | `value: unknown` |
| dashboard | 305 | `async function dashboard()` |

## Direct dependencies

- `pg`
- `node:crypto`
- [server/sync/company-schedules.ts](../../server/sync/company-schedules.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/shared/companies.ts](../../src/shared/companies.ts)

## Importing modules

- [scripts/final-qa-load.mjs](../../scripts/final-qa-load.mjs)
- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-job-management.mjs](../../scripts/verify-job-management.mjs)
- [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/companies.ts](../../server/companies.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [tests/intelligence.spec.ts](../../tests/intelligence.spec.ts)
- [tests/synchronization.spec.ts](../../tests/synchronization.spec.ts)

## Literal SQL and API references

- `directapply_auth.daily_job_window_start`
- `public.companies`
- `public.company_boards`
- `public.jobs`
- `public.sync_runs`



## Validation and errors

`validId`

Error identifiers: INVALID_ID, INVALID_INPUT, INVALID_QUERY, NOT_FOUND, STALE_VERSION
