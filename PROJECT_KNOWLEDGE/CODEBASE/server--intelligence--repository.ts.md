# server/intelligence/repository.ts

Implementation module in server/intelligence.

Source: [server/intelligence/repository.ts](../../server/intelligence/repository.ts). Snapshot SHA-256: `1be7b8144d292a749ab5243755a8f831bfb2285101fe89b9fc13165b015441f1`.

## Exports

- `invalid`
- `pageNumber`
- `loadConfiguration`
- `intelligenceAudit`
- `bumpVersion`
- `transaction`
- `validatedData`
- `writeRecord`
- `createIntelligenceRepository`
- `enqueue`
- `processJob`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| invalid | 22 | `export function invalid(message: string, status = 400): never` |
| pageNumber | 25 | `export function pageNumber(value: unknown)` |
| loadConfiguration | 31 | `export async function loadConfiguration( db: Queryable, ): Promise&lt;IntelligenceConfig>` |
| intelligenceAudit | 63 | `export async function intelligenceAudit( db: Queryable, actor: string \| null, event: string, entity: string \| null, details: unknown = {}, jobId: string \| null = null, )` |
| bumpVersion | 76 | `export async function bumpVersion( db: Queryable, actor: string, matchingOnly = false, )` |
| transaction | 125 | `export async function transaction&lt;T>( pool: Pool, actor: string, run: (db: PoolClient) => Promise&lt;T>, version?: unknown, ): Promise&lt;T>` |
| number | 186 | `function number(value: unknown, min: number, max: number, label: string)` |
| validatedData | 196 | `export function validatedData( kind: IntelligenceKind, body: Record&lt;string, unknown>, existing?: IntelligenceRow, ): Record&lt;string, unknown>` |
| writeRecord | 327 | `export async function writeRecord( db: PoolClient, kind: IntelligenceKind, body: Record&lt;string, unknown>, actor: string, id?: string, )` |
| collect | 404 | `node: Record&lt;string, unknown>` |
| createIntelligenceRepository | 460 | `export function createIntelligenceRepository(pool: Pool)` |
| configuration | 461 | `async function configuration()` |
| write | 464 | `async function write( kind: IntelligenceKind, body: Record&lt;string, unknown>, actor: string, id?: string, )` |
| list | 483 | `async function list(kind: IntelligenceKind, params: URLSearchParams)` |
| detail | 543 | `async function detail(kind: IntelligenceKind, id: string)` |
| remove | 575 | `async function remove( kind: IntelligenceKind, id: string, actor: string, version: unknown, )` |
| overview | 617 | `async function overview()` |
| review | 653 | `async function review(params: URLSearchParams)` |
| override | 681 | `async function override( jobIds: string[], body: Record&lt;string, unknown>, actor: string, )` |
| reprocess | 753 | `async function reprocess(ids: string[], actor: string)` |
| scopeWhere | 762 | `function scopeWhere(scope: Record&lt;string, unknown>)` |
| impact | 781 | `async function impact(scope: Record&lt;string, unknown>, db: Queryable = pool)` |
| backfill | 791 | `async function backfill( scope: Record&lt;string, unknown>, expected: unknown, actor: string, )` |
| batches | 823 | `async function batches()` |
| enqueue | 845 | `export async function enqueue(db: Queryable, id: string)` |
| processJob | 851 | `export async function processJob( db: PoolClient, jobId: string, config: IntelligenceConfig, force = false, )` |
| applyOverride | 970 | `function applyOverride( result: ClassificationResult, override: Record&lt;string, any>, config: IntelligenceConfig, )` |

## Direct dependencies

- `node:crypto`
- `pg`
- [src/shared/companies.ts](../../src/shared/companies.ts)
- [src/shared/intelligence.ts](../../src/shared/intelligence.ts)
- [server/intelligence/engine.ts](../../server/intelligence/engine.ts)

## Importing modules

- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [server/intelligence/csv.ts](../../server/intelligence/csv.ts)
- [server/intelligence/matching.ts](../../server/intelligence/matching.ts)
- [server/intelligence/merge.ts](../../server/intelligence/merge.ts)
- [server/intelligence/service.ts](../../server/intelligence/service.ts)
- [server/intelligence/worker.ts](../../server/intelligence/worker.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)

## Literal SQL and API references

- `directapply_auth.user`
- `public.classification_batch_jobs`
- `public.classification_batches`
- `public.classification_logs`
- `public.classification_overrides`
- `public.classification_settings`
- `public.classification_tasks`
- `public.companies`
- `public.job_categories`
- `public.job_classifications`
- `public.job_departments`
- `public.job_overrides`
- `public.job_role_mappings`
- `public.job_roles`
- `public.job_skills`
- `public.jobs`
- `public.normalization_rule_versions`
- `public.role_aliases`
- `public.role_families`
- `public.role_relationships`
- `public.role_skills`
- `public.skills`



## Validation and errors

`invalid`, `validatedData`

Error identifiers: See delegated service/error types; no literal codes discovered.
