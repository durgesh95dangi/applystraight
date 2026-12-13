# scripts/verify-intelligence.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs). Snapshot SHA-256: `f73a7f88a73f87747f5c8f0b482b1fb1f5381d7ffbc24bfaa3177d5b6e0b95bb`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| change | 174 | `kind, data, id` |
| makeBoard | 541 | `async function makeBoard(provider, identifier, companyId = company.id)` |
| ingest | 571 | `async function ingest(board, inputs)` |

## Direct dependencies

- `node:assert/strict`
- `node:crypto`
- `node:fs/promises`
- `node:os`
- `node:path`
- `embedded-postgres`
- `pg`
- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/intelligence/engine.ts](../../server/intelligence/engine.ts)
- [tests/fixtures/intelligence-labels.ts](../../tests/fixtures/intelligence-labels.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/intelligence/csv.ts](../../server/intelligence/csv.ts)
- [server/intelligence/merge.ts](../../server/intelligence/merge.ts)
- [server/ats/extraction/engine.ts](../../server/ats/extraction/engine.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [server/intelligence/seed-db.ts](../../server/intelligence/seed-db.ts)
- [server/imports/csv.ts](../../server/imports/csv.ts)
- [server/intelligence/service.ts](../../server/intelligence/service.ts)
- [server/intelligence/matching.ts](../../server/intelligence/matching.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.qa_classification_failure`
- `directapply_auth.rateLimit`
- `directapply_auth.user`
- `directapply_queue.job`
- `directapply_queue.queue`
- `public.classification_logs`
- `public.classification_overrides`
- `public.classification_tasks`
- `public.job_categories`
- `public.job_classifications`
- `public.job_role_mappings`
- `public.job_skills`
- `public.jobs`

- `/api/admin/intelligence/configuration`
- `/api/admin/intelligence/release-override`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
