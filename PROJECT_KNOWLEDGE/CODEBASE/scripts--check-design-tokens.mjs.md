# scripts/check-design-tokens.mjs

Shared theme and accessible locally owned UI.

Source: [scripts/check-design-tokens.mjs](../../scripts/check-design-tokens.mjs). Snapshot SHA-256: `55944427e437a1d6608fc4c1ecd83bb51a7d668551c62bceafd1d4130689db2b`.

## Exports

- `auditStylesheet`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| withoutVariables | 10 | `function withoutVariables(value)` |
| auditStylesheet | 27 | `export function auditStylesheet(source, file, declaredTokens)` |
| main | 52 | `async function main()` |
| visit | 54 | `async function visit(dir)` |

## Direct dependencies

- `node:fs/promises`
- `node:path`
- `node:url`
- `postcss`

## Importing modules

- [tests/design-system.spec.ts](../../tests/design-system.spec.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
