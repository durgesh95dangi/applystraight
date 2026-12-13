# server/normalization/service.ts

Implementation module in server/normalization.

Source: [server/normalization/service.ts](../../server/normalization/service.ts). Snapshot SHA-256: `735f75be476c36b83695c52855c81a08a4de56a6c3d1f3eb5ed117f79257cd51`.

## Exports

- `playgroundInput`
- `createNormalizationService`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| playgroundInput | 15 | `export function playgroundInput(raw: unknown): NormalizationInput` |
| createNormalizationService | 71 | `export function createNormalizationService( pool: Pool, authorize: (request: Request) => Promise&lt;{ id: string }>, secret: string, )` |
| body | 79 | `async function body(request: Request)` |
| limit | 89 | `async function limit(actor: string)` |

## Direct dependencies

- `pg`
- [server/input.ts](../../server/input.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/normalization/locations.ts](../../server/normalization/locations.ts)
- [server/normalization/rules.ts](../../server/normalization/rules.ts)
- [server/normalization/temporary.ts](../../server/normalization/temporary.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/ats/extraction/service.ts](../../server/ats/extraction/service.ts)

## Importing modules

- [server/auth.ts](../../server/auth.ts)
- [tests/normalization.spec.ts](../../tests/normalization.spec.ts)

## Literal SQL and API references

- `directapply_auth.rateLimit`

- `/api/admin/normalization/configuration`
- `/api/admin/normalization/playground`
- `/api/admin/normalization/rules/test`

## Validation and errors



Error identifiers: INVALID_INPUT, INVALID_QUERY, INVALID_TITLE, NORMALIZATION_RATE_LIMIT, STALE_VERSION
