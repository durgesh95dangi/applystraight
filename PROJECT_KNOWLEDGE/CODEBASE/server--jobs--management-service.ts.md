# server/jobs/management-service.ts

Implementation module in server/jobs.

Source: [server/jobs/management-service.ts](../../server/jobs/management-service.ts). Snapshot SHA-256: `b6b7ee8caa0e94384dddccbb8d1b2bbd4a4cbb7c654e555b24a04df171ee5741`.

## Exports

- `createJobManagementService`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createJobManagementService | 10 | `export function createJobManagementService( pool: Pool, authorize: (request: Request) => Promise&lt;{ id: string }>, )` |
| limit | 18 | `async function limit(actor: string)` |

## Direct dependencies

- `pg`
- [server/input.ts](../../server/input.ts)
- [src/shared/jobs.ts](../../src/shared/jobs.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/duplicate-management.ts](../../server/jobs/duplicate-management.ts)
- [server/jobs/management-reports.ts](../../server/jobs/management-reports.ts)
- [server/jobs/management-validation.ts](../../server/jobs/management-validation.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)

## Importing modules

- [server/auth.ts](../../server/auth.ts)

## Literal SQL and API references

- `directapply_auth.job_source_payloads`
- `directapply_auth.rateLimit`

- `/api/admin/jobs`
- `/api/admin/jobs/bulk`
- `/api/admin/jobs/duplicates`
- `/api/admin/jobs/normalize`
- `/api/admin/jobs/reports`
- `/api/admin/jobs/statistics`

## Validation and errors



Error identifiers: BATCH_LIMIT, NOT_FOUND, OPERATION_FAILED, RATE_LIMIT
