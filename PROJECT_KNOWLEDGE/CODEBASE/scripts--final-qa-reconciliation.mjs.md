# scripts/final-qa-reconciliation.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/final-qa-reconciliation.mjs](../../scripts/final-qa-reconciliation.mjs). Snapshot SHA-256: `ce5fada0b645d9aa088d012395ce0f4d27878a169dfca1445f250d8f60f79f92`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| hash | 36 | `x` |
| stableValue | 40 | `x` |
| comparable | 52 | `x` |
| check | 178 | `field, source, extracted, norm, database, displayed, pass, reason` |

## Direct dependencies

- `node:util`
- `node:assert/strict`
- `node:fs/promises`
- `node:path`
- `node:crypto`
- `pg`
- `@playwright/test`
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.job_source_payloads`
- `public.companies`
- `public.company_boards`
- `public.job_effective_values`
- `public.job_ingestion_runs`
- `public.jobs`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
