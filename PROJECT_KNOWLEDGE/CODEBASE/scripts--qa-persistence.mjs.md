# scripts/qa-persistence.mjs

Operator, development or verification entry point; read side effects before execution.

Source: [scripts/qa-persistence.mjs](../../scripts/qa-persistence.mjs). Snapshot SHA-256: `a4e5544b4836eb1245050fb0f9af2fb11618928fad25ab1a35e76d6f8585ae37`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| request | 36 | `function request(path, data, cookie)` |

## Direct dependencies

- `node:assert/strict`
- `node:crypto`
- `node:fs/promises`
- `node:os`
- `node:path`
- `embedded-postgres`
- `pg`
- [server/auth.ts](../../server/auth.ts)
- [scripts/migrate.mjs](../../scripts/migrate.mjs)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.session`
- `directapply_auth.user`
- `public.profiles`

- `/api/admin/boards`
- `/api/admin/boards/`
- `/api/admin/companies`
- `/api/admin/companies/`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
