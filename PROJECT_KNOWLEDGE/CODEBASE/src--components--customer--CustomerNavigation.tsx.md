# src/components/customer/CustomerNavigation.tsx

Implementation module in src/components/customer.

Source: [src/components/customer/CustomerNavigation.tsx](../../src/components/customer/CustomerNavigation.tsx). Snapshot SHA-256: `07a7e4aad5e2cd8993ac9b8140d0a29f5cbdb5aadffd5493ae430cd9cb0af98c`.

## Exports

- `CustomerHeader`
- `CustomerLayout`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| CustomerHeaderSearch | 35 | `function CustomerHeaderSearch({ className }: { className?: string })` |
| handlePointerDown | 119 | `function handlePointerDown(event: globalThis.MouseEvent)` |
| applySuggestion | 131 | `function applySuggestion(suggestion: CustomerSuggestion)` |
| CustomerHeader | 236 | `export function CustomerHeader({ session, onSignOut, showSearch = true, }: { session: CustomerOnboardingData \| null; onSignOut?: () => Promise&lt;void>; showSearch?: boolean; })` |
| CustomerLayout | 355 | `export function CustomerLayout({ session, onSignOut, hideNavigation = false, children, }: { session: CustomerOnboardingData \| null; onSignOut?: () => Promise&lt;void>; hideNavigation?: boolean; children: ReactNode; })` |

## Direct dependencies

- `lucide-react`
- `react`
- `react-router-dom`
- [src/components/ui/badge.tsx](../../src/components/ui/badge.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/dropdown-menu.tsx](../../src/components/ui/dropdown-menu.tsx)
- [src/components/ui/search-field.tsx](../../src/components/ui/search-field.tsx)
- [src/lib/customer/discovery.ts](../../src/lib/customer/discovery.ts)
- [src/lib/utils.ts](../../src/lib/utils.ts)
- [src/shared/customer.ts](../../src/shared/customer.ts)
- [src/shared/jobs-discovery.ts](../../src/shared/jobs-discovery.ts)
- [src/components/customer/Feedback.tsx](../../src/components/customer/Feedback.tsx)

## Importing modules

- [src/customer/CustomerApp.tsx](../../src/customer/CustomerApp.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
