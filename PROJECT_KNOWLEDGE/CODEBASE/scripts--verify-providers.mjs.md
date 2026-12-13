# scripts/verify-providers.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs). Snapshot SHA-256: `d0beacd300fc49399581fbcfd8f7bab5ca79dcd0c6a9362b4117fdb4c9b64214`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| ingest | 188 | `async function ingest()` |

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
- [server/ats/tester.ts](../../server/ats/tester.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [server/ats/extraction/engine.ts](../../server/ats/extraction/engine.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [tests/fixtures/providers.ts](../../tests/fixtures/providers.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.user`
- `public.jobs`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
