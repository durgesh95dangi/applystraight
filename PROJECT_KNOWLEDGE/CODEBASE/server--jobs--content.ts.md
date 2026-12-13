# server/jobs/content.ts

Implementation module in server/jobs.

Source: [server/jobs/content.ts](../../server/jobs/content.ts). Snapshot SHA-256: `63d7fa54e0ac22341c249b17b5bf9e7055e3c95cac5850cde2a7e0cc56c6b421`.

## Exports

- `canonical`
- `digest`
- `mergeSource`
- `hashes`
- `validateJobForStorage`
- `acceptedInput`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| canonical | 29 | `export function canonical(value: unknown): string` |
| digest | 44 | `value: unknown` |
| mergeSource | 46 | `export function mergeSource( previous: NormalizationInput \| undefined, incoming: NormalizationInput, ): NormalizationInput` |
| hashes | 70 | `export function hashes(source: NormalizationInput, job: NormalizedJob)` |
| validateJobForStorage | 115 | `export function validateJobForStorage( job: NormalizedJob, source: NormalizationInput, company: string, board: string, provider: string, )` |
| acceptedInput | 170 | `export function acceptedInput(source: NormalizationInput)` |

## Direct dependencies

- `node:crypto`
- [src/shared/jobs.ts](../../src/shared/jobs.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [server/normalization/values.ts](../../server/normalization/values.ts)

## Importing modules

- [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)

## Literal SQL and API references





## Validation and errors

`validateJobForStorage`

Error identifiers: INVALID_JOB, INVALID_SALARY, PAYLOAD_LIMIT
