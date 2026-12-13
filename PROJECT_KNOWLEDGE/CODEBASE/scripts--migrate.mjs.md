# scripts/migrate.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/migrate.mjs](../../scripts/migrate.mjs). Snapshot SHA-256: `74a021e252a21295fa5c08c6dc101ac1b82ba93fe1c7d3cdc51df57bbb2a453a`.

## Exports

- `migrate`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| migrate | 12 | `export async function migrate(pool)` |

## Direct dependencies

- `node:fs/promises`
- `node:crypto`
- `node:os`
- `node:path`
- `node:url`
- `pg`
- `pg-boss`
- [server/normalization/seed-db.ts](../../server/normalization/seed-db.ts)
- [server/intelligence/seed-db.ts](../../server/intelligence/seed-db.ts)
- [server/runtime-config.mjs](../../server/runtime-config.mjs)

## Importing modules

- [scripts/dev.mjs](../../scripts/dev.mjs)
- [scripts/final-qa-load.mjs](../../scripts/final-qa-load.mjs)
- [scripts/qa-persistence.mjs](../../scripts/qa-persistence.mjs)
- [scripts/test-worker.mjs](../../scripts/test-worker.mjs)
- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs)
- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-job-management.mjs](../../scripts/verify-job-management.mjs)
- [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs)
- [scripts/verify-production-runtime.mjs](../../scripts/verify-production-runtime.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)

## Literal SQL and API references

- `directapply_auth.schema_migrations`
- `directapply_queue.create_queue`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
