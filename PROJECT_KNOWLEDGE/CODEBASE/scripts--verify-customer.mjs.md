# scripts/verify-customer.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs). Snapshot SHA-256: `2442930b08dd6ec31d391d96429cc501c29f1b50c8cfe03c9f205bbe6fc4fc1f`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createVerifiedUser | 37 | `async function createVerifiedUser(pool, email, name, role = "user")` |
| seedTaxonomyAndJobs | 48 | `async function seedTaxonomyAndJobs(pool, adminId)` |
| sha | 198 | `v` |

## Direct dependencies

- `node:assert/strict`
- `node:crypto`
- `node:fs/promises`
- `node:os`
- `node:path`
- `embedded-postgres`
- `pg`
- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [server/customer/repository.ts](../../server/customer/repository.ts)
- [server/customer/service.ts](../../server/customer/service.ts)
- [src/shared/customer.ts](../../src/shared/customer.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.user`
- `public.companies`
- `public.company_boards`
- `public.job_categories`
- `public.job_effective_locations`
- `public.job_effective_values`
- `public.job_ingestion_runs`
- `public.job_roles`
- `public.jobs`

- `/api/customer/profile`
- `/api/customer/session`
- `/api/customer/unknown`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
