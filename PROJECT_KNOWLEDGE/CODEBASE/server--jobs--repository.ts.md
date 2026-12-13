# server/jobs/repository.ts

Transactional storage and stable-source deduplication.

Source: [server/jobs/repository.ts](../../server/jobs/repository.ts). Snapshot SHA-256: `a902555933923565683df35a8e75bc69d5318e4dfaec6328e4ce7022f98c9802`.

## Exports

- `sourceColumns`
- `Prepared`
- `saveSourceRelationships`
- `detectDuplicateCandidates`
- `createJobRepository`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| zero | 31 | `` |
| saveSourceRelationships | 125 | `export async function saveSourceRelationships( client: PoolClient, prepared: Prepared[], )` |
| detectDuplicateCandidates | 232 | `export async function detectDuplicateCandidates( client: PoolClient, ids: string[], )` |
| createJobRepository | 247 | `export function createJobRepository(pool: Pool)` |
| progress | 248 | `async function progress( client: PoolClient, context: RunContext, counts: Counts, normalizedCount: number, )` |
| ingestChunk | 276 | `async function ingestChunk( context: RunContext, sources: NormalizationInput[], normalizer: Normalizer, policy: AdmissionPolicy, ): Promise&lt;void>` |
| ingestJobs | 522 | `async function ingestJobs( context: RunContext, sources: NormalizationInput[], normalizer: Normalizer, reauthorize: () => Promise&lt;void> = async () => {}, ): Promise&lt;void>` |
| safe | 558 | `async function safe( context: RunContext, sources: NormalizationInput[], normalizer: Normalizer, policy: AdmissionPolicy, ): Promise&lt;void>` |

## Direct dependencies

- `node:crypto`
- `pg`
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [src/shared/jobs.ts](../../src/shared/jobs.ts)
- [server/jobs/admission.ts](../../server/jobs/admission.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/jobs/content.ts](../../server/jobs/content.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)

## Importing modules

- [scripts/final-qa-load.mjs](../../scripts/final-qa-load.mjs)
- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)

## Literal SQL and API references

- `directapply_auth.assert_sync_lease`
- `directapply_auth.job_source_payloads`
- `public.companies`
- `public.company_boards`
- `public.job_activity_logs`
- `public.job_duplicate_candidates`
- `public.job_ingestion_runs`
- `public.jobs`
- `public.normalization_rule_versions`
- `public.sync_job_results`
- `public.sync_runs`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
