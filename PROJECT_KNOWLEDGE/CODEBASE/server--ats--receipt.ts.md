# server/ats/receipt.ts

Implementation module in server/ats.

Source: [server/ats/receipt.ts](../../server/ats/receipt.ts). Snapshot SHA-256: `abd36db0292a6d454eeb0eea766ea1caae664adedd62a132581cb5a19e9ca319`.

## Exports

- `connectionReceipts`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| connectionReceipts | 8 | `export function connectionReceipts(secret: string)` |
| sign | 9 | `payload: string` |
| issue | 14 | `issue(actor: string, config: BoardConfig, result: ConnectionResult)` |
| read | 25 | `read( token: unknown, actor: string, config: BoardConfig, ): ConnectionResult \| undefined` |

## Direct dependencies

- `node:crypto`
- [src/shared/ats.ts](../../src/shared/ats.ts)

## Importing modules

- [server/ats/service.ts](../../server/ats/service.ts)
- [tests/ats.spec.ts](../../tests/ats.spec.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: INVALID_VERIFICATION
