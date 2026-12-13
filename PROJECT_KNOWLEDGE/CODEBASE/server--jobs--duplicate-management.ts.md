# server/jobs/duplicate-management.ts

Duplicate candidates and reversible suppression.

Source: [server/jobs/duplicate-management.ts](../../server/jobs/duplicate-management.ts). Snapshot SHA-256: `f26e17cc82e43c3a65e2df41cf36769ccc93c321cd3ac8967c41b5792b09679d`.

## Exports

- `createDuplicateManagement`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createDuplicateManagement | 6 | `export function createDuplicateManagement(pool: Pool)` |

## Direct dependencies

- `pg`
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-validation.ts](../../server/jobs/management-validation.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)

## Importing modules

- [server/jobs/management-service.ts](../../server/jobs/management-service.ts)

## Literal SQL and API references

- `public.job_duplicate_candidates`
- `public.jobs`



## Validation and errors



Error identifiers: GROUP_LIMIT, NOT_FOUND, STALE_VERSION
