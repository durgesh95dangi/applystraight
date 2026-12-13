# server/jobs/management-queries.ts

Implementation module in server/jobs.

Source: [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts). Snapshot SHA-256: `6a4e3ce500c94cf49d1444014af19ea98a887fd2c61d466f0d8f6b15f1b3c83f`.

## Exports

- `createManagementQueries`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| dto | 22 | `function dto(row: Record&lt;string, any>)` |
| createManagementQueries | 38 | `export function createManagementQueries(pool: Pool)` |
| activity | 40 | `async function activity(id?: string, page = 1)` |
| overrides | 53 | `async function overrides(id: string, page = 1)` |
| statistics | 63 | `async function statistics(company?: string): Promise&lt;JobCounts>` |
| list | 104 | `async function list(params: URLSearchParams): Promise&lt;ManagedJobsList>` |
| bind | 160 | `value: unknown` |
| detail | 386 | `async function detail(id: string): Promise&lt;JobDetail>` |
| duplicates | 462 | `async function duplicates(params: URLSearchParams)` |
| bind | 480 | `v: unknown` |

## Direct dependencies

- `pg`
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/shared/job-management.ts](../../src/shared/job-management.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-validation.ts](../../server/jobs/management-validation.ts)

## Importing modules

- [scripts/verify-job-management.mjs](../../scripts/verify-job-management.mjs)
- [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs)
- [server/jobs/management-service.ts](../../server/jobs/management-service.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)

## Literal SQL and API references

- `directapply_auth.job_source_payloads`
- `directapply_auth.user`
- `public.companies`
- `public.company_boards`
- `public.job_activity_logs`
- `public.job_categories`
- `public.job_duplicate_candidates`
- `public.job_effective_locations`
- `public.job_effective_values`
- `public.job_overrides`
- `public.job_review_issues`
- `public.job_roles`
- `public.jobs`



## Validation and errors



Error identifiers: INVALID_QUERY, NOT_FOUND
