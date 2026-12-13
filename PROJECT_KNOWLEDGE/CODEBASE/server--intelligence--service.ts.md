# server/intelligence/service.ts

Implementation module in server/intelligence.

Source: [server/intelligence/service.ts](../../server/intelligence/service.ts). Snapshot SHA-256: `2dec6ad31fcf276e6b28e1c6d1845a4a5bd4330568744c3db493aea468dbbb90`.

## Exports

- `classificationInput`
- `createIntelligenceService`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| ids | 26 | `function ids(value: unknown)` |
| classificationInput | 36 | `export function classificationInput( raw: Record&lt;string, unknown>, ): ClassificationInput` |
| createIntelligenceService | 60 | `export function createIntelligenceService( pool: Pool, authorize: (request: Request) => Promise&lt;{ id: string }>, )` |
| body | 71 | `async function body()` |

## Direct dependencies

- `pg`
- [server/input.ts](../../server/input.ts)
- [src/shared/intelligence.ts](../../src/shared/intelligence.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/intelligence/engine.ts](../../server/intelligence/engine.ts)
- [server/intelligence/csv.ts](../../server/intelligence/csv.ts)
- [server/intelligence/merge.ts](../../server/intelligence/merge.ts)
- [server/intelligence/matching.ts](../../server/intelligence/matching.ts)

## Importing modules

- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [server/auth.ts](../../server/auth.ts)

## Literal SQL and API references

- `public.classification_logs`
- `public.classification_overrides`
- `public.classification_settings`
- `public.classification_tasks`
- `public.customer_matching_settings`
- `public.job_classifications`
- `public.jobs`

- `/api/admin/intelligence`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
