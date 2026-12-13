# server/normalization/classification.ts

Implementation module in server/normalization.

Source: [server/normalization/classification.ts](../../server/normalization/classification.ts). Snapshot SHA-256: `57f52e1434dd5d0db9b60f12c25fc3478299e7c6627c7071d07d8b4ffe062336`.

## Exports

- `normalizeTitle`
- `classifyRole`
- `classifySeniority`
- `normalizeDepartment`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| normalizeTitle | 4 | `export function normalizeTitle(original: string, rules: RuleEngine)` |
| classifyRole | 20 | `export function classifyRole( title: string, departments: string[], rules: RuleEngine, )` |
| classifySeniority | 64 | `export function classifySeniority(title: string, rules: RuleEngine)` |
| normalizeDepartment | 67 | `export function normalizeDepartment( values: string[], rules: RuleEngine, team = false, )` |

## Direct dependencies

- [server/normalization/rules.ts](../../server/normalization/rules.ts)
- [server/normalization/rules.ts](../../server/normalization/rules.ts)
- [server/normalization/description.ts](../../server/normalization/description.ts)

## Importing modules

- [server/normalization/engine.ts](../../server/normalization/engine.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
