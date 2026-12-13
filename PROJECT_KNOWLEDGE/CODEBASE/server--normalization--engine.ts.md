# server/normalization/engine.ts

Deterministic normalization and versioned rules.

Source: [server/normalization/engine.ts](../../server/normalization/engine.ts). Snapshot SHA-256: `c0c5462831a2757c0e111b7d4496d9bd605f8de45995da25b65535985e86b936`.

## Exports

- `Normalizer`
- `publicBatch`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| normalizeJob | 41 | `normalizeJob( input: NormalizationInput, options: { mode?: "production" \| "playground"; now?: string } = {}, ): NormalizedJob` |
| metadata | 58 | `name: RegExp` |
| record | 182 | `field: string, source: string, evidence: string \| null, ids: string[] = []` |
| normalizeJobs | 349 | `normalizeJobs( inputs: NormalizationInput[], options: { mode?: "production" \| "playground"; now?: string; maxJobs?: number; } = {}, )` |
| publicBatch | 383 | `export function publicBatch( result: ReturnType&lt;Normalizer["normalizeJobs"]>, ): NormalizationBatch` |
| clip | 393 | `value: string \| null, max: number` |

## Direct dependencies

- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [server/normalization/rules.ts](../../server/normalization/rules.ts)
- [server/normalization/classification.ts](../../server/normalization/classification.ts)
- [server/normalization/locations.ts](../../server/normalization/locations.ts)
- [server/normalization/employment.ts](../../server/normalization/employment.ts)
- [server/normalization/description.ts](../../server/normalization/description.ts)
- [server/normalization/values.ts](../../server/normalization/values.ts)
- [server/normalization/quality.ts](../../server/normalization/quality.ts)
- [server/normalization/seeds.ts](../../server/normalization/seeds.ts)

## Importing modules

- [scripts/benchmark-normalization.mjs](../../scripts/benchmark-normalization.mjs)
- [scripts/final-qa-load.mjs](../../scripts/final-qa-load.mjs)
- [scripts/final-qa-reconciliation.mjs](../../scripts/final-qa-reconciliation.mjs)
- [scripts/final-qa-source-samples.mjs](../../scripts/final-qa-source-samples.mjs)
- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [server/normalization/service.ts](../../server/normalization/service.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)
- [tests/normalization.spec.ts](../../tests/normalization.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: BATCH_LIMIT, INVALID_CLOCK
