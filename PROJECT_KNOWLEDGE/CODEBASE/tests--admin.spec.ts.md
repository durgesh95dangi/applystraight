# tests/admin.spec.ts

Executable regression specification or fixture.

Source: [tests/admin.spec.ts](../../tests/admin.spec.ts). Snapshot SHA-256: `85b6f7f2d29b99b1cd402ac08c1f4e180afab8b0326fa4e4a92bf4afe7543066`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| signIn | 32 | `async function signIn( context: BrowserContext, email: string, password: string, )` |
| register | 51 | `async function register( context: BrowserContext, role: "admin" \| "user" = "user", )` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- `@playwright/test`
- `node:crypto`
- `pg`
- `node:fs/promises`
- `node:child_process`
- `node:util`
- [server/auth.ts](../../server/auth.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.security_audit_log`
- `directapply_auth.session`
- `directapply_auth.user`
- `public.profiles`

- `/api/admin/future`
- `/api/admin/session`
- `/api/auth/admin/create-user`
- `/api/auth/admin/impersonate-user`
- `/api/auth/admin/list-users`
- `/api/auth/admin/set-role`
- `/api/auth/admin/update-user`
- `/api/auth/sign-in/email`
- `/api/auth/sign-out`
- `/api/auth/sign-up/email`
- `/api/auth/update-user`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
