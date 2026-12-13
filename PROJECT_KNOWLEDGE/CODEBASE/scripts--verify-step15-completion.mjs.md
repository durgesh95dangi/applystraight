# scripts/verify-step15-completion.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs). Snapshot SHA-256: `9a4b785f343c4a2bd466a6d064b03fa0684eb58aa6a869d22c04754fda97858f`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createVerifiedUser | 55 | `async function createVerifiedUser(pool, email, name, role = "user")` |
| sha | 115 | `v` |
| insertCo | 141 | `name, slug, website, careers, industry, size, city, country, desc, status = "active", notes = "PRIVATE_ADMIN_NOTE"` |
| insertBoard | 225 | `coId, name, prov, ident, region, boardUrl, apiUrl` |
| insertRun | 271 | `coId, boardId, prov` |
| insertJob | 291 | `{       coId,       boardId,       runId,       prov,       extId,       title,       roleId,       catId,       workplace,       remoteElig = "unknown",       remoteCountries = [],       remoteRegions = [],       emp = "full_time",       sen = "senior",       applyUrl,       sourceStatus = "active",       vis = "published",       suppressed = false,       canonicalId = null,       blocked = false,       publishedAt = new Date("2026-12-01T12:00:00Z"),       locations = [],       salaries = [],       desc = cleanDesc,     }` |
| insertBatchJobs | 925 | `startIdx, count` |
| timeIt | 1038 | `fn` |

## Direct dependencies

- `node:assert/strict`
- `node:crypto`
- `node:fs/promises`
- `node:os`
- `node:path`
- `embedded-postgres`
- `pg`
- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [server/customer/cache.ts](../../server/customer/cache.ts)
- [server/customer/companies-directory.ts](../../server/customer/companies-directory.ts)
- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)
- [server/customer/public-service.ts](../../server/customer/public-service.ts)
- [server/customer/seo.ts](../../server/customer/seo.ts)
- [server/customer/service.ts](../../server/customer/service.ts)
- [server/jobs/management-reports.ts](../../server/jobs/management-reports.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/normalization/description.ts](../../server/normalization/description.ts)
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)
- [src/shared/customer.ts](../../src/shared/customer.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.admin_customer_metrics`
- `directapply_auth.schema_migrations`
- `directapply_auth.user`
- `public.companies`
- `public.company_boards`
- `public.job_effective_values`
- `public.job_ingestion_runs`
- `public.job_locations`
- `public.job_roles`
- `public.job_salary_ranges`
- `public.jobs`

- `/api/companies`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
