# server/customer/search.ts

Guest search, filters, suggestions and recent jobs.

Source: [server/customer/search.ts](../../server/customer/search.ts). Snapshot SHA-256: `aa58508f2b5f96eafdc9519739cd97188f48dfa867d48e1c2d6d67c56481c568`.

## Exports

- `PreparedSearchQuery`
- `prepareSearchQuery`
- `recordCustomerSearchEvent`
- `searchPublicJobs`
- `getPublicFilterFacets`
- `getPublicSuggestions`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| singularize | 42 | `function singularize(word: string): string` |
| prepareSearchQuery | 66 | `export function prepareSearchQuery( rawQuery: string, ): PreparedSearchQuery \| null` |
| escapeLike | 105 | `val: string` |
| encodeCursor | 129 | `function encodeCursor(payload: DecodedCursor): string` |
| decodeCursor | 133 | `function decodeCursor( cursor: string \| null, expectedSort: CustomerSortOption, ): DecodedCursor \| null` |
| formatLabel | 171 | `function formatLabel(value: string): string` |
| recordCustomerSearchEvent | 186 | `export async function recordCustomerSearchEvent( pool: Pool, params: { eventType: \| "search_performed" \| "filters_applied" \| "no_result_search" \| "recommendation_viewed" \| "preference_updated"; userId?: string \| null; filterMeta: Record&lt;string, unknown>; resultCount: number; }, ): Promise&lt;void>` |
| searchPublicJobs | 216 | `export async function searchPublicJobs( pool: Pool, filters: CustomerSearchFilters, options?: { userId?: string \| null; logAnalytics?: boolean }, ): Promise&lt;CustomerFeedResponse>` |
| push | 300 | `val: unknown` |
| getPublicFilterFacets | 838 | `export async function getPublicFilterFacets( pool: Pool, ): Promise&lt;CustomerFilterFacets>` |
| getPublicSuggestions | 1084 | `export async function getPublicSuggestions( pool: Pool, rawQuery: string, ): Promise&lt;CustomerSuggestion[]>` |

## Direct dependencies

- `pg`
- [src/shared/customer.ts](../../src/shared/customer.ts)
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)
- [server/customer/cache.ts](../../server/customer/cache.ts)
- [server/customer/eligibility.ts](../../server/customer/eligibility.ts)

## Importing modules

- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/customer/public-service.ts](../../server/customer/public-service.ts)
- [server/customer/service.ts](../../server/customer/service.ts)

## Literal SQL and API references

- `public.companies`
- `public.customer_search_events`
- `public.job_categories`
- `public.job_departments`
- `public.job_effective_locations`
- `public.job_effective_values`
- `public.job_role_mappings`
- `public.job_roles`
- `public.job_salary_ranges`
- `public.jobs`
- `public.role_aliases`



## Validation and errors



Error identifiers: INVALID_CURSOR
