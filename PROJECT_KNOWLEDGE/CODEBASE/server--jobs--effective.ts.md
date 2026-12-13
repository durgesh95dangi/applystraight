# server/jobs/effective.ts

Implementation module in server/jobs.

Source: [server/jobs/effective.ts](../../server/jobs/effective.ts). Snapshot SHA-256: `96d3a166959e62cbfedec765770132939aad54fe32e4ff59c363c921c6977a99`.

## Exports

- `JobRow`
- `customerEligibility`
- `loadJobSources`
- `normalizedSource`
- `resolveEffectiveJob`
- `publicationErrors`
- `validateJobForPublication`
- `refreshEffectiveJobs`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| loadJobSources | 15 | `export async function loadJobSources( client: Pick&lt;PoolClient, "query">, ids: string[], ): Promise&lt;JobRow[]>` |
| normalizedSource | 37 | `export function normalizedSource(row: JobRow): EffectiveData` |
| resolveEffectiveJob | 49 | `export function resolveEffectiveJob( source: EffectiveData, overrides: JobOverride[], ): EffectiveData` |
| publicationErrors | 62 | `export function publicationErrors(row: JobRow, data: EffectiveData)` |
| validateJobForPublication | 82 | `export function validateJobForPublication(row: JobRow, data: EffectiveData)` |
| refreshEffectiveJobs | 88 | `export async function refreshEffectiveJobs(client: PoolClient, ids: string[])` |
| addIssue | 153 | `key: string, severity: string, message: string, evidence: unknown` |

## Direct dependencies

- `pg`
- [src/shared/job-management.ts](../../src/shared/job-management.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [server/normalization/description.ts](../../server/normalization/description.ts)
- [server/normalization/quality.ts](../../server/normalization/quality.ts)
- [server/normalization/values.ts](../../server/normalization/values.ts)
- [server/jobs/content.ts](../../server/jobs/content.ts)

## Importing modules

- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/jobs/duplicate-management.ts](../../server/jobs/duplicate-management.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)

## Literal SQL and API references

- `public.companies`
- `public.company_boards`
- `public.job_categories`
- `public.job_departments`
- `public.job_duplicate_candidates`
- `public.job_effective_locations`
- `public.job_effective_values`
- `public.job_locations`
- `public.job_overrides`
- `public.job_review_issues`
- `public.job_roles`
- `public.job_salary_ranges`
- `public.jobs`



## Validation and errors

`validateJobForPublication`

Error identifiers: See delegated service/error types; no literal codes discovered.
