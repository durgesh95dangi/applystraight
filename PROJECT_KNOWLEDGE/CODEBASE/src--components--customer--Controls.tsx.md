# src/components/customer/Controls.tsx

Implementation module in src/components/customer.

Source: [src/components/customer/Controls.tsx](../../src/components/customer/Controls.tsx). Snapshot SHA-256: `800770435d9d183fb041d290b23dc1fc63bca2425b8a17129e585ede0cb4ebbf`.

## Exports

- `SearchInput`
- `useUrlSyncedQuery`
- `FilterChip`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| SearchInput | 6 | `export function SearchInput({ value, onChange, placeholder = "Search…", label, id, disabled = false, className, }: { value: string; onChange: (next: string) => void; placeholder?: string; label: string; id?: string; disabled?: boolean; className?: string; })` |
| useUrlSyncedQuery | 40 | `export function useUrlSyncedQuery( urlQuery: string, onCommit: (normalizedQuery: string) => void, debounceMs = 260, )` |
| FilterChip | 77 | `export function FilterChip({ label, selected = false, onClick, onRemove, disabled = false, }: { label: string; selected?: boolean; onClick?: () => void; onRemove?: () => void; disabled?: boolean; })` |

## Direct dependencies

- `react`
- `lucide-react`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/search-field.tsx](../../src/components/ui/search-field.tsx)

## Importing modules

- [src/components/customer/OnboardingControls.tsx](../../src/components/customer/OnboardingControls.tsx)
- [src/customer/CompaniesPages.tsx](../../src/customer/CompaniesPages.tsx)
- [src/customer/CustomerHomePage.tsx](../../src/customer/CustomerHomePage.tsx)
- [src/customer/ExplorePage.tsx](../../src/customer/ExplorePage.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
