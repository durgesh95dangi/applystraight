# src/lib/auth-client.ts

Implementation module in src/lib.

Source: [src/lib/auth-client.ts](../../src/lib/auth-client.ts). Snapshot SHA-256: `8eeaaf3fc9cd776cfbbaa28f4bc8c3dcf5287d8fed566e1608352aa95587f9b0`.

## Exports

- `authClient`
- `friendlyError`
- `signedInHome`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| friendlyError | 9 | `export function friendlyError(error: unknown)` |
| signedInHome | 30 | `export function signedInHome( user: { role?: string \| null } \| null \| undefined, )` |

## Direct dependencies

- `better-auth/react`
- `better-auth/client/plugins`

## Importing modules

- [src/admin/AdminLayout.tsx](../../src/admin/AdminLayout.tsx)
- [src/admin/AdminLogin.tsx](../../src/admin/AdminLogin.tsx)
- [src/App.tsx](../../src/App.tsx)
- [src/auth.tsx](../../src/auth.tsx)
- [src/lib/customer/session.tsx](../../src/lib/customer/session.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: EMAIL_NOT_VERIFIED, INVALID_EMAIL_OR_PASSWORD, INVALID_PASSWORD, INVALID_TOKEN
