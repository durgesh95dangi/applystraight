# src/components/customer/JobCard.tsx

Implementation module in src/components/customer.

Source: [src/components/customer/JobCard.tsx](../../src/components/customer/JobCard.tsx). Snapshot SHA-256: `2f1dfecb02495a5a680efe20b2bf57b4960e3c2143fc7c2c0f1de780c910a7f2`.

## Exports

- `JobCard`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| JobCard | 24 | `export function JobCard({ job, sourceContext = "unknown", density = "comfortable", }: { job: CustomerPublicJob \| CustomerJobCardItem; sourceContext?: ApplicationSourceContext; density?: "comfortable" \| "compact"; })` |
| showDetails | 47 | `function showDetails(event: MouseEvent&lt;HTMLAnchorElement>)` |

## Direct dependencies

- `lucide-react`
- `react`
- `react-router-dom`
- [src/components/ui/badge.tsx](../../src/components/ui/badge.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/card.tsx](../../src/components/ui/card.tsx)
- [src/lib/customer/discovery.ts](../../src/lib/customer/discovery.ts)
- [src/lib/utils.ts](../../src/lib/utils.ts)
- [src/shared/customer.ts](../../src/shared/customer.ts)
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)
- [src/components/customer/Feedback.tsx](../../src/components/customer/Feedback.tsx)
- [src/components/customer/JobDetailsContext.ts](../../src/components/customer/JobDetailsContext.ts)
- [src/components/customer/Formatting.tsx](../../src/components/customer/Formatting.tsx)

## Importing modules

- [src/customer/CompaniesPages.tsx](../../src/customer/CompaniesPages.tsx)
- [src/customer/CustomerHomePage.tsx](../../src/customer/CustomerHomePage.tsx)
- [src/customer/ExplorePage.tsx](../../src/customer/ExplorePage.tsx)
- [src/customer/JobDetailPage.tsx](../../src/customer/JobDetailPage.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
