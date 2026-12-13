# server/normalization/values.ts

Implementation module in server/normalization.

Source: [server/normalization/values.ts](../../server/normalization/values.ts). Snapshot SHA-256: `8cf639c3211f48d9939150b4467a6e1395df15f664489c497da735b78cc45790`.

## Exports

- `validateUrl`
- `validateTimestamp`
- `normalizeSalary`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| validateUrl | 5 | `export function validateUrl(value: unknown)` |
| validateTimestamp | 20 | `export function validateTimestamp(value: unknown)` |
| normalizeSalary | 76 | `export function normalizeSalary(input: NormalizationInput)` |

## Direct dependencies

- [src/shared/normalization.ts](../../src/shared/normalization.ts)

## Importing modules

- [server/ats/extraction/ashby.ts](../../server/ats/extraction/ashby.ts)
- [server/ats/extraction/bamboohr.ts](../../server/ats/extraction/bamboohr.ts)
- [server/ats/extraction/mapping.ts](../../server/ats/extraction/mapping.ts)
- [server/ats/extraction/oracle.ts](../../server/ats/extraction/oracle.ts)
- [server/ats/extraction/recruitee.ts](../../server/ats/extraction/recruitee.ts)
- [server/ats/extraction/smartrecruiters.ts](../../server/ats/extraction/smartrecruiters.ts)
- [server/ats/extraction/successfactors.ts](../../server/ats/extraction/successfactors.ts)
- [server/ats/extraction/teamtailor.ts](../../server/ats/extraction/teamtailor.ts)
- [server/jobs/admission.ts](../../server/jobs/admission.ts)
- [server/jobs/content.ts](../../server/jobs/content.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-validation.ts](../../server/jobs/management-validation.ts)
- [server/normalization/description.ts](../../server/normalization/description.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [tests/normalization.spec.ts](../../tests/normalization.spec.ts)

## Literal SQL and API references





## Validation and errors

`validateUrl`, `validateTimestamp`

Error identifiers: See delegated service/error types; no literal codes discovered.
