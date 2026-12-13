# server/authorization.ts

Live administrator authorization and role protection.

Source: [server/authorization.ts](../../server/authorization.ts). Snapshot SHA-256: `0a602cddf383211311f2628352640be235435cc78891522bcc73bd8866d5af8b`.

## Exports

- `AuthenticatedUser`
- `createAuthorization`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createAuthorization | 22 | `export function createAuthorization(auth: SessionReader, pool: Pool)` |
| requireAuth | 23 | `async function requireAuth(headers: Headers): Promise&lt;AuthenticatedUser>` |
| requireAdmin | 50 | `async function requireAdmin(headers: Headers): Promise&lt;AuthenticatedUser>` |

## Direct dependencies

- `pg`
- [server/security.ts](../../server/security.ts)

## Importing modules

- [server/auth.ts](../../server/auth.ts)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/customer/public-service.ts](../../server/customer/public-service.ts)
- [server/customer/repository.ts](../../server/customer/repository.ts)
- [server/customer/service.ts](../../server/customer/service.ts)

## Literal SQL and API references

- `directapply_auth.session`
- `directapply_auth.user`



## Validation and errors

`requireAuth`, `requireAdmin`

Error identifiers: See delegated service/error types; no literal codes discovered.
