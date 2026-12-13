# server/companies.ts

Administrator navigation and dashboard.

Source: [server/companies.ts](../../server/companies.ts). Snapshot SHA-256: `e26c072e06d66bd34219b66a1272fdf15a07022e021b92b46f224e830717beeb`.

## Exports

- `createCompanyServices`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| validId | 8 | `function validId(id: string)` |
| createCompanyServices | 14 | `export function createCompanyServices( pool: Pool, authorize: (request: Request) => Promise&lt;{ id: string }>, )` |

## Direct dependencies

- `pg`
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [server/input.ts](../../server/input.ts)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)
- [server/sync/repository.ts](../../server/sync/repository.ts)

## Importing modules

- [server/auth.ts](../../server/auth.ts)

## Literal SQL and API references

- `directapply_auth.admin_audit_events`
- `directapply_auth.admin_customer_metrics`
- `directapply_auth.recent_extractions`
- `public.company_import_batches`
- `public.monitoring_snapshots`
- `public.operational_alerts`

- `/api/admin/companies`
- `/api/admin/dashboard`

## Validation and errors

`validId`

Error identifiers: INVALID_ID, VALIDATION_FAILED
