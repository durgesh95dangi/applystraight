# server/ats/service.ts

Provider detection, board setup and connection testing.

Source: [server/ats/service.ts](../../server/ats/service.ts). Snapshot SHA-256: `781ce47b78d4bb1ce1ec701b4ab763bae610a24e3f93c7e6ed1c0c462a3531cb`.

## Exports

- `createBoardServices`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createBoardServices | 17 | `export function createBoardServices( pool: Pool, authorize: (request: Request) => Promise&lt;{ id: string }>, secret: string, fetcher?: AtsFetch, )` |
| input | 32 | `async function input(request: Request)` |

## Direct dependencies

- `pg`
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [server/ats/career-discovery.ts](../../server/ats/career-discovery.ts)
- [server/input.ts](../../server/input.ts)
- [server/security.ts](../../server/security.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/ats/tester.ts](../../server/ats/tester.ts)
- [server/ats/receipt.ts](../../server/ats/receipt.ts)
- [server/ats/extraction/service.ts](../../server/ats/extraction/service.ts)
- [server/normalization/temporary.ts](../../server/normalization/temporary.ts)

## Importing modules

- [server/auth.ts](../../server/auth.ts)

## Literal SQL and API references

- `public.companies`

- `/api/admin/ats/discover`
- `/api/admin/ats/test`
- `/api/admin/boards`

## Validation and errors



Error identifiers: INVALID_INPUT, NOT_FOUND, STALE_VERSION
