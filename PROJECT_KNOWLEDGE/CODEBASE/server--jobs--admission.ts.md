# server/jobs/admission.ts

Implementation module in server/jobs.

Source: [server/jobs/admission.ts](../../server/jobs/admission.ts). Snapshot SHA-256: `e4a5a4c93542bdbd06ceb79608a22cc86cf2a583bae1beb9ee94a29abb571dd4`.

## Exports

- `publicationWindowDecision`
- `createAdmissionPolicy`
- `AdmissionPolicy`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| publicationWindowDecision | 6 | `export function publicationWindowDecision(value: unknown, now: number)` |
| partValue | 17 | `key: string` |
| createAdmissionPolicy | 32 | `export function createAdmissionPolicy(config: IntelligenceConfig)` |
| decide | 52 | `decide(source: NormalizationInput, company: string, now: number)` |

## Direct dependencies

- [src/shared/intelligence.ts](../../src/shared/intelligence.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [server/intelligence/engine.ts](../../server/intelligence/engine.ts)
- [server/normalization/values.ts](../../server/normalization/values.ts)

## Importing modules

- [server/ats/extraction/engine.ts](../../server/ats/extraction/engine.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
