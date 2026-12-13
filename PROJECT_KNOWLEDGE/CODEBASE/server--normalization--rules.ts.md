# server/normalization/rules.ts

Implementation module in server/normalization.

Source: [server/normalization/rules.ts](../../server/normalization/rules.ts). Snapshot SHA-256: `19da8d4adf2631ccd37dc574eed43c718b849d12984dc583bae3ac3a2211f0d0`.

## Exports

- `fold`
- `restrictedRegex`
- `validateRule`
- `RuleEngine`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| fold | 11 | `text: string` |
| restrictedRegex | 13 | `export function restrictedRegex(pattern: string)` |
| validateRule | 37 | `export function validateRule(rule: NormalizationRule, snapshot: RuleSnapshot)` |
| replace | 269 | `replace(rule: NormalizationRule, text: string)` |
| matches | 283 | `matches(category: RuleCategory, input: string)` |
| resolve | 299 | `resolve(category: RuleCategory, input: string)` |

## Direct dependencies

- `re2js`
- [src/shared/normalization.ts](../../src/shared/normalization.ts)

## Importing modules

- [server/normalization/classification.ts](../../server/normalization/classification.ts)
- [server/normalization/classification.ts](../../server/normalization/classification.ts)
- [server/normalization/employment.ts](../../server/normalization/employment.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/normalization/locations.ts](../../server/normalization/locations.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/normalization/service.ts](../../server/normalization/service.ts)
- [tests/normalization.spec.ts](../../tests/normalization.spec.ts)

## Literal SQL and API references





## Validation and errors

`validateRule`

Error identifiers: INVALID_OUTPUT, INVALID_PATTERN, INVALID_RULE, RULE_CONFLICT, RULE_LIMIT
