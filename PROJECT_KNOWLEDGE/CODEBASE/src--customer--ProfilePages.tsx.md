# src/customer/ProfilePages.tsx

Implementation module in src/customer.

Source: [src/customer/ProfilePages.tsx](../../src/customer/ProfilePages.tsx). Snapshot SHA-256: `a9f11cf9796f709448f618175bf1d46357e38367c5b149d34a0bd9dc6f311195`.

## Exports

- `ProfileOverviewPage`
- `ProfileEditPage`
- `PreferencesEditPage`
- `AccountSettingsPage`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| ProfileOverviewPage | 68 | `export function ProfileOverviewPage()` |
| handleSignOut | 92 | `async function handleSignOut()` |
| ProfileEditPage | 281 | `export function ProfileEditPage()` |
| submit | 307 | `async function submit(e: FormEvent)` |
| PreferencesEditPage | 471 | `export function PreferencesEditPage()` |
| toggleRole | 570 | `function toggleRole(opt: ComboboxOption)` |
| addCustomRole | 593 | `function addCustomRole(customText: string)` |
| toggleLocation | 614 | `function toggleLocation(opt: ComboboxOption)` |
| save | 643 | `async function save(e: FormEvent)` |
| AccountSettingsPage | 900 | `export function AccountSettingsPage()` |
| handleSignOut | 934 | `async function handleSignOut()` |

## Direct dependencies

- `lucide-react`
- `react`
- `react-router-dom`
- `i18n-iso-countries/langs/en.json`
- [src/components/ui/alert.tsx](../../src/components/ui/alert.tsx)
- [src/components/ui/badge.tsx](../../src/components/ui/badge.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/card.tsx](../../src/components/ui/card.tsx)
- [src/components/ui/checkbox.tsx](../../src/components/ui/checkbox.tsx)
- [src/components/ui/choice-card.tsx](../../src/components/ui/choice-card.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/customer/ConfirmationDialog.tsx](../../src/components/customer/ConfirmationDialog.tsx)
- [src/components/customer/Feedback.tsx](../../src/components/customer/Feedback.tsx)
- [src/components/customer/Formatting.tsx](../../src/components/customer/Formatting.tsx)
- [src/components/customer/OnboardingControls.tsx](../../src/components/customer/OnboardingControls.tsx)
- [src/components/customer/PageHeader.tsx](../../src/components/customer/PageHeader.tsx)
- [src/lib/customer/api.ts](../../src/lib/customer/api.ts)
- [src/lib/customer/seo.ts](../../src/lib/customer/seo.ts)
- [src/lib/customer/session.tsx](../../src/lib/customer/session.tsx)
- [src/shared/customer.ts](../../src/shared/customer.ts)
- `react`

## Importing modules

- [src/customer/CustomerApp.tsx](../../src/customer/CustomerApp.tsx)

## Literal SQL and API references



- `/api/customer/account`
- `/api/customer/preferences`
- `/api/customer/profile`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
