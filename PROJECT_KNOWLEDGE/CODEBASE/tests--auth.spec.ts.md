# tests/auth.spec.ts

Executable regression specification or fixture.

Source: [tests/auth.spec.ts](../../tests/auth.spec.ts). Snapshot SHA-256: `ed08864f4ac79f1d4e9afa1ad758f6955138864cba05f59eb3c45fee7f1cfa98`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| password | 6 | `` |
| address | 7 | `` |
| openMail | 9 | `async function openMail(page: Page, email: string, subject: string)` |
| submitEmail | 19 | `async function submitEmail(page: Page, route: string, email: string)` |
| signIn | 25 | `async function signIn(page: Page, email: string, pass: string)` |
| newPassword | 46 | `async function newPassword(page: Page, value: string)` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- `@playwright/test`
- `node:crypto`

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references



- `/api/auth/get-session`
- `/api/auth/sign-up/email`
- `/api/profile`
- `/api/profile?id=`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
