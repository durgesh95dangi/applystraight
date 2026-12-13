# server/ats/extraction/bamboohr.ts

Implementation module in server/ats/extraction.

Source: [server/ats/extraction/bamboohr.ts](../../server/ats/extraction/bamboohr.ts). Snapshot SHA-256: `918f11a2044cd78c24103ba8e14d613054b93fdf6692ee02c01469db631519c4`.

## Exports

- `bamboohr`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| recordId | 17 | `function recordId(value: SourceObject)` |
| readEnvelope | 31 | `readEnvelope(value, http)` |
| enrich | 36 | `async enrich(records, board, context)` |
| map | 74 | `map(value, board, at)` |

## Direct dependencies

- [src/shared/ats.ts](../../src/shared/ats.ts)
- [server/ats/http.ts](../../server/ats/http.ts)
- [server/normalization/values.ts](../../server/normalization/values.ts)
- [server/ats/extraction/types.ts](../../server/ats/extraction/types.ts)
- [server/ats/extraction/mapping.ts](../../server/ats/extraction/mapping.ts)

## Importing modules

- [server/ats/extraction/engine.ts](../../server/ats/extraction/engine.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: INVALID_RESPONSE
