# server/normalization/employment.ts

Implementation module in server/normalization.

Source: [server/normalization/employment.ts](../../server/normalization/employment.ts). Snapshot SHA-256: `1e8253575881b95f132de98dc6fa4af061cb29fffa59b57fbe8dc47f353354e9`.

## Exports

- `normalizeEmploymentType`
- `normalizeWorkplaceType`
- `normalizeRemoteEligibility`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| normalizeEmploymentType | 9 | `export function normalizeEmploymentType( raw: string \| null \| undefined, rules: RuleEngine, )` |
| normalizeWorkplaceType | 31 | `export function normalizeWorkplaceType( input: NormalizationInput, description: string, rules: RuleEngine, )` |
| normalizeRemoteEligibility | 102 | `export function normalizeRemoteEligibility( input: NormalizationInput, workplace: Workplace, locations: NormalizedLocation[], rules: RuleEngine, )` |

## Direct dependencies

- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [server/normalization/rules.ts](../../server/normalization/rules.ts)

## Importing modules

- [server/normalization/engine.ts](../../server/normalization/engine.ts)

## Literal SQL and API references





## Validation and errors

`normalizeRemoteEligibility`

Error identifiers: See delegated service/error types; no literal codes discovered.
