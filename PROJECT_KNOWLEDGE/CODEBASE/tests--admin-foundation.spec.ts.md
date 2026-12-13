# tests/admin-foundation.spec.ts

Executable regression specification or fixture.

Source: [tests/admin-foundation.spec.ts](../../tests/admin-foundation.spec.ts). Snapshot SHA-256: `a07f86a57072710efe66ab57eed681d8ab6cab886652304d4533342143be3f30`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| account | 25 | `async function account( context: BrowserContext, role: "admin" \| "user" = "admin", name = "Foundation Administrator", )` |
| navigate | 52 | `async function navigate(page: Page, title: string)` |
| luminance | 526 | `values: number[]` |
| parse | 538 | `value: string` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- `@playwright/test`
- `node:crypto`
- `pg`
- [src/admin/navigation.ts](../../src/admin/navigation.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.user`

- `/api/admin/dashboard`
- `/api/admin/session`
- `/api/admin/session?id=`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
