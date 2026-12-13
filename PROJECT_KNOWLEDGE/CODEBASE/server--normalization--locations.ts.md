# server/normalization/locations.ts

Implementation module in server/normalization.

Source: [server/normalization/locations.ts](../../server/normalization/locations.ts). Snapshot SHA-256: `bc53940cdf9e19419dcff046ea77169e1b656c2457887b676973dfdcea15f733`.

## Exports

- `GEO_DATASET`
- `country`
- `normalizeLocations`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| country | 25 | `export function country(input: string, rules?: RuleEngine)` |
| normalizeLocations | 32 | `export function normalizeLocations( values: string[], rules: RuleEngine, structured: NonNullable&lt; import("../../src/shared/normalization.ts").NormalizationInput["structured_locations"] > = [], )` |

## Direct dependencies

- `i18n-iso-countries/langs/en.json`
- `i18n-iso-countries/codes.json`
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [server/normalization/rules.ts](../../server/normalization/rules.ts)

## Importing modules

- [server/jobs/management-validation.ts](../../server/jobs/management-validation.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/normalization/service.ts](../../server/normalization/service.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
