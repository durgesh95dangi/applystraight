# server/intelligence/matching.ts

Implementation module in server/intelligence.

Source: [server/intelligence/matching.ts](../../server/intelligence/matching.ts). Snapshot SHA-256: `2c00d4bdad92b2271be9268cfa401e627029bface9610fa91aaa8a9128cfd8b7`.

## Exports

- `MatchingPreferences`
- `findMatchingJobs`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| findMatchingJobs | 16 | `export async function findMatchingJobs( pool: Pool, config: IntelligenceConfig, preferences: MatchingPreferences, )` |

## Direct dependencies

- `pg`
- [src/shared/intelligence.ts](../../src/shared/intelligence.ts)
- [server/intelligence/engine.ts](../../server/intelligence/engine.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)

## Importing modules

- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [server/intelligence/service.ts](../../server/intelligence/service.ts)

## Literal SQL and API references

- `public.companies`
- `public.job_classifications`
- `public.job_effective_locations`
- `public.job_effective_values`
- `public.job_role_mappings`
- `public.job_skills`
- `public.jobs`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
