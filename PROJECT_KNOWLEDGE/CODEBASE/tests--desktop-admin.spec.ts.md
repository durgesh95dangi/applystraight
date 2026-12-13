# tests/desktop-admin.spec.ts

Executable regression specification or fixture.

Source: [tests/desktop-admin.spec.ts](../../tests/desktop-admin.spec.ts). Snapshot SHA-256: `9e5ce8d1403c925528331ed0505b1e8e6bbde751070f2c0b9e5ac8a6d8e9649d`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| login | 23 | `async function login(context: BrowserContext)` |
| company | 45 | `async function company( context: BrowserContext, name: string, status = "active", )` |
| watch | 193 | `r: any` |
| positions | 413 | `` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- [tests/helpers/select.ts](../../tests/helpers/select.ts)
- `@playwright/test`
- `node:crypto`
- [src/admin/navigation.ts](../../src/admin/navigation.ts)
- `pg`

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.user`

- `/api/admin/boards`
- `/api/admin/companies`
- `/api/admin/companies/bulk`
- `/api/admin/jobs`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
