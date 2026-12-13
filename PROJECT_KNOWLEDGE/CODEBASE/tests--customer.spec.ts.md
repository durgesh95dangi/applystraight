# tests/customer.spec.ts

Executable regression specification or fixture.

Source: [tests/customer.spec.ts](../../tests/customer.spec.ts). Snapshot SHA-256: `a02b8d7b605a0507f2fc3c0c6e8059fd17517f723bcf0ffe16fea92b768d2cf1`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| makePassword | 7 | `` |
| makeEmail | 8 | `` |
| waitIfRateLimited | 25 | `async function waitIfRateLimited(page: Page, action: () => Promise&lt;void>)` |
| openMailAndClick | 38 | `async function openMailAndClick(page: Page, email: string, subject: string)` |
| signUpAndVerify | 51 | `async function signUpAndVerify( page: Page, name: string, email: string, password: string, )` |
| signInCustomer | 75 | `async function signInCustomer(page: Page, email: string, password: string)` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- `@playwright/test`
- `node:crypto`
- `pg`

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`

- `/api/admin/session`
- `/api/customer/profile`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
