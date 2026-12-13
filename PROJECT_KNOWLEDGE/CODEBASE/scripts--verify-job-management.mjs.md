# scripts/verify-job-management.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/verify-job-management.mjs](../../scripts/verify-job-management.mjs). Snapshot SHA-256: `6c5fcec67db660c8c37b7b1020513f156457e4be2ca6af12d094f88cb0221640`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| columns | 86 | `table` |

## Direct dependencies

- `node:assert/strict`
- `node:crypto`
- `node:fs/promises`
- `node:os`
- `node:path`
- `embedded-postgres`
- `pg`
- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.user`
- `public.job_effective_locations`
- `public.job_effective_values`
- `public.job_locations`
- `public.jobs`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
