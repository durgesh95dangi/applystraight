# tests/admin-completion.spec.ts

Executable regression specification or fixture.

Source: [tests/admin-completion.spec.ts](../../tests/admin-completion.spec.ts). Snapshot SHA-256: `e6cbb88a55e606a3eafbe7d9393da0557bc69c33fc9862dced096c3ad51f822b`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| account | 29 | `async function account(context: BrowserContext, role = "admin")` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- `@playwright/test`
- `node:crypto`
- `pg`
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [tests/fixtures/providers.ts](../../tests/fixtures/providers.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.user`
- `public.admin_tasks`
- `public.companies`
- `public.company_import_batches`
- `public.jobs`
- `public.sync_runs`

- `/api/admin/`
- `/api/admin/companies/`
- `/api/admin/company-imports`
- `/api/admin/company-imports/`
- `/api/admin/company-imports/template`
- `/api/admin/exports/`
- `/api/admin/monitoring`
- `/api/admin/monitoring?from=2026-02-31`
- `/api/admin/settings`
- `/api/admin/users/`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`
- `/api/profile`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
