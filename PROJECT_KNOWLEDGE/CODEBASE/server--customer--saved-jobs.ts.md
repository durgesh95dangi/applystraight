# server/customer/saved-jobs.ts

Persistent bookmarks and unavailable-job states.

Source: [server/customer/saved-jobs.ts](../../server/customer/saved-jobs.ts). Snapshot SHA-256: `2b4b2e1bc39807ca3b4b667c5447316b47b9070b6fb3c8ada82d4247b73573e0`.

## Exports

- `createSavedJobsRepository`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| encodeSavedCursor | 26 | `function encodeSavedCursor(payload: SavedCursor): string` |
| decodeSavedCursor | 30 | `function decodeSavedCursor( raw: string \| null, expectedSort: SavedJobsQuery["sort"], ): SavedCursor \| null` |
| createSavedJobsRepository | 58 | `export function createSavedJobsRepository(pool: Pool)` |
| withCustomerTx | 59 | `async function withCustomerTx&lt;T>( userId: string, fn: (client: PoolClient) => Promise&lt;T>, ): Promise&lt;T>` |
| saveJob | 81 | `async function saveJob( user: AuthenticatedUser, jobIdOrSlug: string, ): Promise&lt;{ saved: true; job_id: string; saved_at: string }>` |
| unsaveJob | 138 | `async function unsaveJob( user: AuthenticatedUser, jobIdOrSlug: string, ): Promise&lt;{ saved: false; job_id: string }>` |
| getBatchSavedStatus | 157 | `async function getBatchSavedStatus( user: AuthenticatedUser, jobIds: string[], ): Promise&lt;{ saved_ids: string[] }>` |
| listSavedJobs | 186 | `async function listSavedJobs( user: AuthenticatedUser, query: SavedJobsQuery, ): Promise&lt;CustomerSavedJobsResponse>` |
| bind | 217 | `v: unknown` |

## Direct dependencies

- `pg`
- [server/authorization.ts](../../server/authorization.ts)
- [src/shared/customer.ts](../../src/shared/customer.ts)
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)
- [server/customer/eligibility.ts](../../server/customer/eligibility.ts)

## Importing modules

- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/customer/service.ts](../../server/customer/service.ts)

## Literal SQL and API references

- `public.companies`
- `public.job_categories`
- `public.job_effective_values`
- `public.job_roles`
- `public.jobs`
- `public.saved_jobs`



## Validation and errors



Error identifiers: INVALID_CURSOR, INVALID_JOB_ID
