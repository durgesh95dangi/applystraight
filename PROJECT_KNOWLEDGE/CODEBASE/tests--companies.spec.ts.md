# tests/companies.spec.ts

Executable regression specification or fixture.

Source: [tests/companies.spec.ts](../../tests/companies.spec.ts). Snapshot SHA-256: `d5fc701bbc3d8a00dfdd8311c5338dbd7589af0f2f5d04f82a7070ae13a5dda3`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| account | 33 | `async function account(context: BrowserContext, role = "admin")` |
| create | 56 | `async function create( request: APIRequestContext, data: Record&lt;string, unknown> = {}, )` |
| patch | 71 | `request: APIRequestContext, company: Company, data: Record&lt;string, unknown>` |
| list | 283 | `query: string` |
| forbidden | 635 | `async function forbidden(sql: string, code: string)` |
| get | 797 | `get(target, key)` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- `@playwright/test`
- `node:crypto`
- `pg`
- [server/auth.ts](../../server/auth.ts)
- `node:child_process`
- `node:util`
- [src/shared/companies.ts](../../src/shared/companies.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.schema_migrations`
- `directapply_auth.security_audit_log`
- `directapply_auth.user`
- `public.companies`

- `/api/admin/companies`
- `/api/admin/companies/not-a-uuid`
- `/api/admin/dashboard`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`
- `/api/companies`

## Validation and errors



Error identifiers: COMPANY_NOT_FOUND, STALE_VERSION
