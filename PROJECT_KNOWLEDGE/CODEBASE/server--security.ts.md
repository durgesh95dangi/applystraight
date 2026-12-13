# server/security.ts

Implementation module in server.

Source: [server/security.ts](../../server/security.ts). Snapshot SHA-256: `ddda5e41c37ec81b72fcd5ec75d382f3065aa069aa6ab3b92f2c173217ed7043`.

## Exports

- `AccessError`
- `AuditEvent`
- `createAudit`
- `requestPath`
- `isAdminPath`
- `secureResponse`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createAudit | 27 | `export function createAudit(pool: Pool)` |
| requestPath | 42 | `export function requestPath(request: Request)` |
| isAdminPath | 50 | `export function isAdminPath(path: string)` |
| secureResponse | 54 | `export function secureResponse(response: Response)` |

## Direct dependencies

- `pg`

## Importing modules

- [scripts/dev.mjs](../../scripts/dev.mjs)
- [server/ats/extraction/service.ts](../../server/ats/extraction/service.ts)
- [server/ats/service.ts](../../server/ats/service.ts)
- [server/auth.ts](../../server/auth.ts)
- [server/authorization.ts](../../server/authorization.ts)
- [server/customer/service.ts](../../server/customer/service.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [server/web-runtime.mjs](../../server/web-runtime.mjs)
- [server/worker.ts](../../server/worker.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)

## Literal SQL and API references

- `directapply_auth.security_audit_log`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
