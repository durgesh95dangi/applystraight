# src/components/customer/OnboardingControls.tsx

Implementation module in src/components/customer.

Source: [src/components/customer/OnboardingControls.tsx](../../src/components/customer/OnboardingControls.tsx). Snapshot SHA-256: `6a93ccbc979005fe0f93dc9af5620895bfcc5cef39d07b2400eed3bf512cfbf4`.

## Exports

- `OnboardingProgress`
- `ComboboxOption`
- `SearchableCombobox`
- `MultiSelect`
- `PreferenceOption`
- `PreferenceSelector`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| OnboardingProgress | 9 | `export function OnboardingProgress({ currentStep, totalSteps, stepTitle, }: { currentStep: number; totalSteps: number; stepTitle: string; })` |
| SearchableCombobox | 55 | `export function SearchableCombobox({ label, query, onQueryChange, placeholder, options, selectedKeys, onSelect, loading = false, emptyText = "No matching options found.", allowCustomLabel, onAddCustom, disabled = false, }: { label: string; query: string; onQueryChange: (q: string) => void; placeholder: string; options: ComboboxOption[]; selectedKeys: Set&lt;string>; onSelect: (option: ComboboxOption) => void; loading?: boolean; emptyText?: string; allowCustomLabel?: string; onAddCustom?: (value: string) => void; disabled?: boolean; })` |
| MultiSelect | 177 | `export function MultiSelect({ selectedItems, onRemove, emptyMessage, maxItems, }: { selectedItems: { key: string; label: string }[]; onRemove: (key: string) => void; emptyMessage: string; maxItems?: number; })` |
| PreferenceSelector | 220 | `export function PreferenceSelector&lt;T extends string>({ options, selected, onToggle, multiple = true, legend, children, }: { options: PreferenceOption&lt;T>[]; selected: T[]; onToggle: (value: T) => void; multiple?: boolean; legend: string; children?: ReactNode; })` |

## Direct dependencies

- `lucide-react`
- `react`
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/choice-card.tsx](../../src/components/ui/choice-card.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/lib/utils.ts](../../src/lib/utils.ts)
- [src/components/customer/Controls.tsx](../../src/components/customer/Controls.tsx)

## Importing modules

- [src/customer/OnboardingPage.tsx](../../src/customer/OnboardingPage.tsx)
- [src/customer/ProfilePages.tsx](../../src/customer/ProfilePages.tsx)

## Literal SQL and API references





## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
