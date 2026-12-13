# src/customer/OnboardingPage.tsx

Customer onboarding, preferences and profile.

Source: [src/customer/OnboardingPage.tsx](../../src/customer/OnboardingPage.tsx). Snapshot SHA-256: `e9da5406751e14c8b8cc4d47604254239f5ec14fe363292f07a6245bdb7114e2`.

## Exports

- `OnboardingPage`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| OnboardingPage | 58 | `export default function OnboardingPage()` |
| buildPayload | 178 | `function buildPayload(nextStep: number)` |
| saveAndGo | 201 | `async function saveAndGo(nextStep: number)` |
| finish | 228 | `async function finish()` |
| toggleRole | 275 | `function toggleRole(opt: ComboboxOption)` |
| addCustomRole | 299 | `function addCustomRole(customText: string)` |
| toggleLocation | 319 | `function toggleLocation(opt: ComboboxOption)` |
| toggleWorkplace | 348 | `function toggleWorkplace(val: CustomerWorkplaceType)` |
| toggleEmployment | 360 | `function toggleEmployment(val: CustomerEmploymentType)` |

## Direct dependencies

- `lucide-react`
- `react`
- `react-router-dom`
- [src/components/ui/alert.tsx](../../src/components/ui/alert.tsx)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/card.tsx](../../src/components/ui/card.tsx)
- [src/components/ui/checkbox.tsx](../../src/components/ui/checkbox.tsx)
- [src/components/ui/choice-card.tsx](../../src/components/ui/choice-card.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/select-field.tsx](../../src/components/ui/select-field.tsx)
- [src/components/customer/OnboardingControls.tsx](../../src/components/customer/OnboardingControls.tsx)
- [src/components/customer/PageHeader.tsx](../../src/components/customer/PageHeader.tsx)
- [src/components/customer/Formatting.tsx](../../src/components/customer/Formatting.tsx)
- [src/lib/customer/api.ts](../../src/lib/customer/api.ts)
- [src/lib/customer/seo.ts](../../src/lib/customer/seo.ts)
- [src/lib/customer/session.tsx](../../src/lib/customer/session.tsx)
- [src/shared/customer.ts](../../src/shared/customer.ts)

## Importing modules

- [src/customer/CustomerApp.tsx](../../src/customer/CustomerApp.tsx)

## Literal SQL and API references



- `/api/customer/onboarding`
- `/api/customer/onboarding/complete`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
