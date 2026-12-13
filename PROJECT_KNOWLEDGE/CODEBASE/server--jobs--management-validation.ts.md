# server/jobs/management-validation.ts

Implementation module in server/jobs.

Source: [server/jobs/management-validation.ts](../../server/jobs/management-validation.ts). Snapshot SHA-256: `851acffd8db284bbe60504e3c8cf013374d8925a8ec07b3d8aa4fb762c499c79`.

## Exports

- `fail`
- `text`
- `reason`
- `object`
- `allow`
- `validateSelections`
- `manualInput`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| fail | 15 | `message: string, code = "INVALID_INPUT", status = 400` |
| text | 22 | `export function text( value: unknown, max: number, required = false, ): string \| null` |
| reason | 40 | `export function reason(value: unknown)` |
| object | 45 | `export function object(value: unknown): Record&lt;string, unknown>` |
| allow | 50 | `export function allow(value: Record&lt;string, unknown>, keys: string[])` |
| enumeration | 54 | `function enumeration(value: unknown, values: readonly string[])` |
| strings | 59 | `function strings(value: unknown, max = 30)` |
| validateSelections | 64 | `export function validateSelections( value: unknown, snapshot: RuleSnapshot, ): Partial&lt;Record&lt;OverrideField, unknown>>` |
| manualInput | 220 | `export function manualInput( value: unknown, company: string, ): NormalizationInput` |

## Direct dependencies

- [src/shared/jobs.ts](../../src/shared/jobs.ts)
- [src/shared/job-management.ts](../../src/shared/job-management.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [server/normalization/description.ts](../../server/normalization/description.ts)
- [server/normalization/values.ts](../../server/normalization/values.ts)
- [server/normalization/locations.ts](../../server/normalization/locations.ts)

## Importing modules

- [server/jobs/duplicate-management.ts](../../server/jobs/duplicate-management.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/management-service.ts](../../server/jobs/management-service.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)

## Literal SQL and API references





## Validation and errors

`validateSelections`

Error identifiers: INVALID_INPUT
