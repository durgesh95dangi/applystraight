# server/normalization/description.ts

Implementation module in server/normalization.

Source: [server/normalization/description.ts](../../server/normalization/description.ts). Snapshot SHA-256: `493de60440e4114f2a4d9cad8ee77f5475f085e4cf9173df8faa91be0702df81`.

## Exports

- `sanitizeDescription`
- `decodeEntities`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| sanitizeDescription | 4 | `export function sanitizeDescription( html: string \| null \| undefined, text?: string \| null, )` |
| decodeEntities | 94 | `text: string` |

## Direct dependencies

- `sanitize-html`
- `entities`
- [server/normalization/values.ts](../../server/normalization/values.ts)

## Importing modules

- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/ats/extraction/mapping.ts](../../server/ats/extraction/mapping.ts)
- [server/intelligence/engine.ts](../../server/intelligence/engine.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-validation.ts](../../server/jobs/management-validation.ts)
- [server/normalization/classification.ts](../../server/normalization/classification.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [tests/normalization.spec.ts](../../tests/normalization.spec.ts)

## Literal SQL and API references





## Validation and errors

`sanitizeDescription`

Error identifiers: See delegated service/error types; no literal codes discovered.
