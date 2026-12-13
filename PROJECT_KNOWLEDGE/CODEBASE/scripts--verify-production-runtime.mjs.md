# scripts/verify-production-runtime.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/verify-production-runtime.mjs](../../scripts/verify-production-runtime.mjs). Snapshot SHA-256: `9934d7c2a4f4f0764235817ae6a0e208799fad78e6bc29cb601c7aef44de2be6`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| passed | 44 | `function passed(name)` |
| post | 175 | `async function post(path, body, cookie, requestOrigin = origin)` |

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
- [scripts/migrate.mjs](../../scripts/migrate.mjs)
- [server/web-runtime.mjs](../../server/web-runtime.mjs)
- [server/runtime-config.mjs](../../server/runtime-config.mjs)
- [scripts/provision-runtime-logins.mjs](../../scripts/provision-runtime-logins.mjs)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.user`
- `public.sync_workers`

- `/api/admin/companies`
- `/api/admin/jobs`
- `/api/auth/ok`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`
- `/api/customer/onboarding/complete`
- `/api/customer/profile`
- `/api/jobs?q=Standalone`

## Validation and errors



Error identifiers: VERIFICATION_FAILED
