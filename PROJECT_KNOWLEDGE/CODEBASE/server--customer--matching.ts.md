# server/customer/matching.ts

Deterministic personalized recommendations.

Source: [server/customer/matching.ts](../../server/customer/matching.ts). Snapshot SHA-256: `d83fc29df1d3aa070793c50ff45a3a6cc0533c5a5f889aa9573f0b63500bf038`.

## Exports

- `loadCustomerMatchingConfig`
- `getPersonalizedRecommendations`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| matchesRemoteRegion | 178 | `function matchesRemoteRegion( jobRegions: string[], prefRegions: string[], prefCountries: string[], ): boolean` |
| normalizePhraseText | 195 | `function normalizePhraseText(value: string): string` |
| containsWordPhrase | 204 | `function containsWordPhrase(haystack: string, needle: string): boolean` |
| loadCustomerMatchingConfig | 211 | `export async function loadCustomerMatchingConfig(pool: Pool): Promise&lt;{ version: number; weights: CustomerMatchingWeights; }>` |
| getPersonalizedRecommendations | 234 | `export async function getPersonalizedRecommendations( pool: Pool, user: AuthenticatedUser, options?: { limit?: number; offset?: number }, ): Promise&lt;CustomerRecommendationsResponse>` |
| loadRecentFallback | 265 | `` |
| push | 385 | `val: unknown` |
| deterministicCompare | 847 | `a: CustomerJobCardItem, b: CustomerJobCardItem` |

## Direct dependencies

- `pg`
- [server/authorization.ts](../../server/authorization.ts)
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)
- [server/customer/eligibility.ts](../../server/customer/eligibility.ts)
- [server/customer/repository.ts](../../server/customer/repository.ts)
- [server/customer/search.ts](../../server/customer/search.ts)

## Importing modules

- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [server/customer/service.ts](../../server/customer/service.ts)

## Literal SQL and API references

- `public.companies`
- `public.customer_matching_settings`
- `public.job_categories`
- `public.job_effective_locations`
- `public.job_effective_values`
- `public.job_role_mappings`
- `public.job_roles`
- `public.jobs`
- `public.role_relationships`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
