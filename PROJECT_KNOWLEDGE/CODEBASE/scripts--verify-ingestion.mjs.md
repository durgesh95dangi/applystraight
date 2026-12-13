# scripts/verify-ingestion.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs). Snapshot SHA-256: `db60dd1621cf4fdaa0fde148e8870d08ad2fcba2ff30698f4b4a41a1a667b528`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| boardFor | 84 | `async function boardFor(label, companyId)` |
| ingest | 117 | `async function ingest(board, inputs, summary)` |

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
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/ats/extraction/engine.ts](../../server/ats/extraction/engine.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.user`
- `public.job_effective_values`
- `public.job_locations`
- `public.jobs`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
