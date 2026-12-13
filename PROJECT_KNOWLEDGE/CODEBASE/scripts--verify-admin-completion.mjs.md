# scripts/verify-admin-completion.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs). Snapshot SHA-256: `9aa6aeb2a44b53f57487434ded6f1b071b48092c5055a797d7375eb93f2ad29e`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| count | 48 | `pool` |
| check | 56 | `name, fn` |
| mockFetch | 61 | `endpoint` |
| liveFetch | 119 | `input, init` |
| upload | 134 | `async function upload(csv, name = "companies.csv")` |
| preview | 137 | `async function preview(id)` |
| finish | 148 | `async function finish(id, preferences = {})` |
| scrapeImportedCompanies | 172 | `async function scrapeImportedCompanies(batchId)` |

## Direct dependencies

- [server/sync/company-schedules.ts](../../server/sync/company-schedules.ts)
- [server/sync/service.ts](../../server/sync/service.ts)
- `node:assert/strict`
- `node:crypto`
- `node:fs/promises`
- `node:os`
- `node:path`
- `embedded-postgres`
- `pg`
- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [server/imports/repository.ts](../../server/imports/repository.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/imports/csv.ts](../../server/imports/csv.ts)
- [src/shared/imports.ts](../../src/shared/imports.ts)
- [src/shared/admin.ts](../../src/shared/admin.ts)
- [tests/fixtures/providers.ts](../../tests/fixtures/providers.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.security_audit_log`
- `directapply_auth.user`
- `public.admin_tasks`
- `public.companies`
- `public.company_boards`
- `public.company_import_batches`
- `public.company_import_rows`
- `public.jobs`
- `public.operational_alerts`
- `public.qa_import_outcome`
- `public.sync_board_settings`
- `public.sync_events`
- `public.sync_runs`
- `public.sync_workers`

- `/api/admin/companies/`

## Validation and errors



Error identifiers: CONFIRM_REQUIRED, INVALID_CSV_FILE, INVALID_HEADERS, INVALID_SELECTION, VALIDATION_FAILED
