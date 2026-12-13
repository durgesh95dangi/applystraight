# scripts/verify-management-upgrade.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs). Snapshot SHA-256: `84166774507e7bdf4dcc785bb25fa7f78109bbbc8b0c8e5a692ffa1514c1dba6`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |

## Direct dependencies

- `node:assert/strict`
- `node:crypto`
- `node:fs/promises`
- `node:path`
- `node:os`
- `embedded-postgres`
- `pg`
- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [server/normalization/seed-db.ts](../../server/normalization/seed-db.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/content.ts](../../server/jobs/content.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.job_source_payloads`
- `directapply_auth.user`
- `public.jobs`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
