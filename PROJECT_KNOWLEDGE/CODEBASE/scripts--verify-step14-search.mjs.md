# scripts/verify-step14-search.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs). Snapshot SHA-256: `692a48d913d8440e344b6eb2d8bcffa99d0a921ceb571335b95febfd56f2f41c`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| sha | 43 | `v` |
| assertNoAdminKeys | 54 | `function assertNoAdminKeys(obj)` |
| createUser | 64 | `async function createUser(pool, email, name, role = "user")` |
| seedTaxonomy | 75 | `async function seedTaxonomy(pool, adminId)` |
| insertJob | 171 | `async function insertJob(pool, adminId, spec)` |
| createCompany | 443 | `async function createCompany(name, slug, status = "active")` |
| createBoard | 485 | `async function createBoard(companyId, boardName, provider, slug)` |
| insertBoardJob | 561 | `spec` |
| asAdminTx | 1077 | `async function asAdminTx(fn)` |
| measure | 1234 | `async function measure(fn)` |

## Direct dependencies

- `node:assert/strict`
- `node:crypto`
- `node:fs/promises`
- `node:os`
- `node:path`
- `node:perf_hooks`
- `embedded-postgres`
- `pg`
- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [server/customer/repository.ts](../../server/customer/repository.ts)
- [server/customer/public-service.ts](../../server/customer/public-service.ts)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/customer/search.ts](../../server/customer/search.ts)
- [server/customer/cache.ts](../../server/customer/cache.ts)
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.schema_migrations`
- `directapply_auth.user`
- `public.companies`
- `public.company_boards`
- `public.job_categories`
- `public.job_departments`
- `public.job_effective_locations`
- `public.job_effective_values`
- `public.job_review_issues`
- `public.job_role_mappings`
- `public.job_roles`
- `public.job_salary_ranges`
- `public.jobs`
- `public.role_aliases`
- `public.role_relationships`

- `/api/jobs`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
