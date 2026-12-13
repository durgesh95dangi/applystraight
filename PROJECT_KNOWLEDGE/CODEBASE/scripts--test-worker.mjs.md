# scripts/test-worker.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/test-worker.mjs](../../scripts/test-worker.mjs). Snapshot SHA-256: `5250054f54b5669723326b52575c9374bb9145cbe26e1ebf56126a631e49fea3`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| fetch | 130 | `path, data, cookie` |
| login | 195 | `async function login()` |
| extract | 406 | `` |

## Direct dependencies

- `node:assert/strict`
- `node:crypto`
- `node:fs/promises`
- `node:os`
- `node:path`
- `node:child_process`
- `node:util`
- `embedded-postgres`
- `pg`
- `miniflare`
- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [tests/fixtures/providers.ts](../../tests/fixtures/providers.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.user`

- `/api/admin/`
- `/api/admin/ats/test`
- `/api/admin/boards`
- `/api/admin/boards/`
- `/api/admin/companies`
- `/api/admin/dashboard`
- `/api/admin/ingestions`
- `/api/admin/intelligence/configuration`
- `/api/admin/intelligence/matching`
- `/api/admin/intelligence/test`
- `/api/admin/jobs`
- `/api/admin/normalization/configuration`
- `/api/admin/normalization/extractions/`
- `/api/admin/normalization/playground`
- `/api/admin/session`
- `/api/auth/admin/list-users`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`
- `/api/auth/verify-email?token=`
- `/api/companies`
- `/api/customer/account`
- `/api/customer/jobs/recommended`
- `/api/customer/onboarding`
- `/api/customer/onboarding/complete`
- `/api/customer/profile`
- `/api/customer/session`
- `/api/customer/taxonomy/locations?q=United`
- `/api/customer/taxonomy/roles?q=Product`
- `/api/jobs`
- `/api/jobs/filters`
- `/api/jobs/recent`
- `/api/jobs/suggestions?q=Worker`
- `/api/jobs?q=Worker+Manual`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
