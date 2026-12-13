# server/jobs/management-reports.ts

Customer reports and administrator review.

Source: [server/jobs/management-reports.ts](../../server/jobs/management-reports.ts). Snapshot SHA-256: `ed72fe1c0ca18b3f0190d0f3d67177cc5bb01a57aab72d00599be787dbedcd28`.

## Exports

- `createJobReportsAdmin`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| toAdminReportItem | 13 | `function toAdminReportItem(row: Record&lt;string, any>): AdminJobReportItem` |
| createJobReportsAdmin | 40 | `export function createJobReportsAdmin(pool: Pool)` |
| list | 41 | `async function list( params: URLSearchParams, ): Promise&lt;AdminJobReportsResponse>` |
| bind | 103 | `v: unknown` |
| act | 181 | `async function act( actorId: string, reportId: string, rawBody: unknown, ): Promise&lt;AdminJobReportItem>` |

## Direct dependencies

- `pg`
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [src/shared/customer.ts](../../src/shared/customer.ts)
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)

## Importing modules

- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/jobs/management-service.ts](../../server/jobs/management-service.ts)

## Literal SQL and API references

- `directapply_auth.user`
- `public.companies`
- `public.job_activity_logs`
- `public.job_effective_values`
- `public.job_reports`
- `public.jobs`



## Validation and errors



Error identifiers: INVALID_ID, INVALID_JOB_ID, INVALID_QUERY, INVALID_REASON, INVALID_STATUS, NOT_FOUND, STALE_VERSION
