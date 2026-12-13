# server/customer/service.ts

Implementation module in server/customer.

Source: [server/customer/service.ts](../../server/customer/service.ts). Snapshot SHA-256: `0817a540e7a4616ed044f1d9298607f7f68dc33bbd852e58c3b594386cc07936`.

## Exports

- `createCustomerService`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createCustomerService | 14 | `export function createCustomerService( pool: Pool, authorize: (request: Request) => Promise&lt;AuthenticatedUser>, )` |

## Direct dependencies

- `pg`
- [server/authorization.ts](../../server/authorization.ts)
- [server/security.ts](../../server/security.ts)
- [server/input.ts](../../server/input.ts)
- [src/shared/customer.ts](../../src/shared/customer.ts)
- [server/customer/repository.ts](../../server/customer/repository.ts)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/customer/search.ts](../../server/customer/search.ts)

## Importing modules

- [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/auth.ts](../../server/auth.ts)

## Literal SQL and API references



- `/api/customer/account`
- `/api/customer/jobs/recommended`
- `/api/customer/onboarding`
- `/api/customer/onboarding/complete`
- `/api/customer/preferences`
- `/api/customer/profile`
- `/api/customer/session`
- `/api/customer/taxonomy/locations`
- `/api/customer/taxonomy/roles`

## Validation and errors



Error identifiers: INVALID_CURSOR, INVALID_JSON, INVALID_LIMIT
