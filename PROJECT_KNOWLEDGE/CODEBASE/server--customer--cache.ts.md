# server/customer/cache.ts

Implementation module in server/customer.

Source: [server/customer/cache.ts](../../server/customer/cache.ts). Snapshot SHA-256: `fa02b95bbf2de79e7335e5e50aa1d5ce3e54737f8eda840ccbd7d30d1c23ac36`.

## Exports

- `getPublicDiscoveryCache`
- `setPublicDiscoveryCache`
- `invalidatePublicDiscoveryCache`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| getPublicDiscoveryCache | 15 | `export function getPublicDiscoveryCache&lt;T>(key: string): T \| null` |
| setPublicDiscoveryCache | 26 | `export function setPublicDiscoveryCache&lt;T>( key: string, value: T, ttlMs = CACHE_TTL_MS, ): void` |
| invalidatePublicDiscoveryCache | 40 | `export function invalidatePublicDiscoveryCache(): void` |

## Direct dependencies



## Importing modules

- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/auth.ts](../../server/auth.ts)
- [server/customer/companies-directory.ts](../../server/customer/companies-directory.ts)
- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)
- [server/customer/search.ts](../../server/customer/search.ts)
- [server/customer/seo.ts](../../server/customer/seo.ts)

## Literal SQL and API references





## Validation and errors

`invalidatePublicDiscoveryCache`

Error identifiers: See delegated service/error types; no literal codes discovered.
