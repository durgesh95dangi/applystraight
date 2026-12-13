# server/jobs/management.ts

Manual jobs, publication, overrides and closure.

Source: [server/jobs/management.ts](../../server/jobs/management.ts). Snapshot SHA-256: `553aa4833b5afdfcf38a1e768490f45e7e584a12cb121840376f31ca06cbf882`.

## Exports

- `managementVersion`
- `jobActivity`
- `createJobManagement`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| managementVersion | 34 | `export function managementVersion(value: unknown)` |
| jobActivity | 39 | `export async function jobActivity( client: PoolClient, id: string, actor: string, action: string, previous: Record&lt;string, unknown>, next: Record&lt;string, unknown>, why?: string, )` |
| summary | 48 | `data: Record&lt;string, unknown>` |
| createJobManagement | 74 | `export function createJobManagement(pool: Pool)` |
| transaction | 76 | `async function transaction&lt;T>( actor: string, operation: (client: PoolClient, snapshot: RuleSnapshot) => Promise&lt;T>, )` |
| locked | 105 | `async function locked(client: PoolClient, id: string, version: unknown)` |
| saveNormalized | 122 | `async function saveNormalized( client: PoolClient, id: string, input: NormalizationInput, job: NormalizedJob, old?: JobRow, )` |
| replaceOverrides | 164 | `async function replaceOverrides( client: PoolClient, id: string, actor: string, selections: Partial&lt;Record&lt;OverrideField, unknown>>, why: string, source: ReturnType&lt;typeof normalizedSource>, replaceAll = false, )` |
| potentialMatches | 230 | `async function potentialMatches( client: PoolClient, company: string, job: NormalizedJob, exclude?: string, )` |
| manual | 252 | `async function manual(actor: string, raw: unknown, id?: string)` |
| overrides | 403 | `async function overrides(actor: string, id: string, raw: unknown)` |
| overrideDecision | 422 | `async function overrideDecision( actor: string, id: string, overrideId: string, raw: unknown, )` |
| visibilityAction | 477 | `async function visibilityAction( client: PoolClient, id: string, action: string, )` |
| action | 511 | `async function action(actor: string, id: string, raw: unknown)` |
| reviewIssue | 624 | `async function reviewIssue( actor: string, id: string, issueId: string, raw: unknown, )` |
| normalizeManual | 685 | `async function normalizeManual(raw: unknown)` |

## Direct dependencies

- `node:crypto`
- `pg`
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [src/shared/job-management.ts](../../src/shared/job-management.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/jobs/content.ts](../../server/jobs/content.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-validation.ts](../../server/jobs/management-validation.ts)
- [server/jobs/queries.ts](../../server/jobs/queries.ts)

## Importing modules

- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-job-management.mjs](../../scripts/verify-job-management.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [server/jobs/duplicate-management.ts](../../server/jobs/duplicate-management.ts)
- [server/jobs/management-service.ts](../../server/jobs/management-service.ts)
- [tests/intelligence.spec.ts](../../tests/intelligence.spec.ts)

## Literal SQL and API references

- `directapply_auth.job_source_payloads`
- `public.companies`
- `public.job_activity_logs`
- `public.job_effective_values`
- `public.job_overrides`
- `public.job_review_issues`
- `public.jobs`
- `public.normalization_rule_versions`



## Validation and errors



Error identifiers: INVALID_ID, INVALID_VERSION, LIFECYCLE_ACTION_REQUIRED, NOT_FOUND, OVERRIDE_REVIEW_REQUIRED, STALE_VERSION
