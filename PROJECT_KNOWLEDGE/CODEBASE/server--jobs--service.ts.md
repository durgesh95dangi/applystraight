# server/jobs/service.ts

Implementation module in server/jobs.

Source: [server/jobs/service.ts](../../server/jobs/service.ts). Snapshot SHA-256: `7dab71453d8927f8ddaca460614d20fba0c6b5ae89e33b5197c7109a13fa2a00`.

## Exports

- `createIngestionService`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| createIngestionService | 23 | `export function createIngestionService( pool: Pool, authorize: (request: Request) => Promise&lt;{ id: string }>, secret: string, fetcher?: AtsFetch, )` |
| respond | 38 | `run: IngestionRun` |

## Direct dependencies

- [server/jobs/admission.ts](../../server/jobs/admission.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [src/shared/jobs.ts](../../src/shared/jobs.ts)
- `pg`
- [src/shared/jobs.ts](../../src/shared/jobs.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [server/security.ts](../../server/security.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [src/shared/extraction.ts](../../src/shared/extraction.ts)
- [server/input.ts](../../server/input.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/ats/extraction/service.ts](../../server/ats/extraction/service.ts)
- [server/ats/http.ts](../../server/ats/http.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/normalization/temporary.ts](../../server/normalization/temporary.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)

## Importing modules

- [server/auth.ts](../../server/auth.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)
- [tests/job-management.spec.ts](../../tests/job-management.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)

## Literal SQL and API references

- `public.jobs`

- `/api/admin/ingestions`
- `/api/admin/jobs`

## Validation and errors



Error identifiers: INGESTION_FAILED, INTERACTIVE_LIMIT, INVALID_QUERY, PREVIEW_FAILED, SOURCE_FAILED
