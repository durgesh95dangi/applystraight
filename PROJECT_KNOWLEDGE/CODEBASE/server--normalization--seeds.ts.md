# server/normalization/seeds.ts

Implementation module in server/normalization.

Source: [server/normalization/seeds.ts](../../server/normalization/seeds.ts). Snapshot SHA-256: `ca33927c6149ed61e2c09e34338fcbd9803754de10bd98941d469b36b644aee0`.

## Exports

- `ENGINE_VERSION`
- `slug`
- `initialSnapshot`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| slug | 143 | `text: string` |
| add | 168 | `function add( category: NormalizationRule["category"], pattern: string, value: Record&lt;string, unknown>, priority = 100, match_type: NormalizationRule["match_type"] = "phrase", )` |
| initialSnapshot | 321 | `export function initialSnapshot(): RuleSnapshot` |

## Direct dependencies

- [src/shared/normalization.ts](../../src/shared/normalization.ts)

## Importing modules

- [scripts/benchmark-normalization.mjs](../../scripts/benchmark-normalization.mjs)
- [server/intelligence/seed-db.ts](../../server/intelligence/seed-db.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/normalization/seed-db.ts](../../server/normalization/seed-db.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)
- [tests/normalization.spec.ts](../../tests/normalization.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
