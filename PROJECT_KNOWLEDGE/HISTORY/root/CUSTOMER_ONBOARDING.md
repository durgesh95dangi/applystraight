# Historical document: CUSTOMER_ONBOARDING.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](CUSTOMER_ONBOARDING.md.original.txt).

---

# Customer Onboarding — Step 13

## Overview

`OnboardingPage` (`src/customer/OnboardingPage.tsx`) guides newly verified customers (`role = 'user'`) through a 6-step preference wizard at `/onboarding`, saving progress step-by-step in PostgreSQL so users can resume from any step across reloads or logins.

## Routing & Gate Behavior

- On customer sign-in (`/login`), if `profile.onboarding_status !== 'completed'`, the user is routed to `/onboarding`.
- Navigating to `/onboarding` renders `ProtectedCustomer` with `hideNavigation={true}` so mobile bottom tabs and desktop nav links remain hidden during onboarding.
- If a user who already completed onboarding navigates manually to `/onboarding`, an informational alert offers one-click return to `/home` while still permitting review/updates.

## Step Specification & API Persistence

Every `Continue`, `Back`, `Skip for now`, and Review `Edit` action calls `PATCH /api/customer/onboarding` with the current form snapshot and target `onboarding_current_step` (`1..6`). The server transitions `onboarding_status` from `'not_started'` to `'in_progress'` (while preserving `'completed'` if already finished) inside `withCustomerTx(user.id)`.

| Step | Question & Controls | Taxonomy / Values | Validation & Behavior |
| --- | --- | --- | --- |
| 1 | **What kind of job are you looking for?** (`SearchableCombobox`, `MultiSelect`, category `SelectField`, `Open to any role` checkbox) | `job_roles` filtered by `is_enabled AND onboarding_enabled`, `job_categories`, or custom title (`<= 120` chars) | Requires `open_to_any_role = true` or `1..10` roles to advance past Step 1 or complete |
| 2 | **Where would you like to work?** (`SearchableCombobox`, `MultiSelect`, `Worldwide or no geographic preference` checkbox) | ISO 3166-1 countries via `i18n-iso-countries`, plus active `job_effective_locations` cities/regions | Optional; up to 10 locations; supports Skip |
| 3 | **How would you prefer to work?** (`PreferenceSelector`, multi-select) | `remote`, `hybrid`, `onsite`, or exclusive `flexible` | Optional; selecting `flexible` clears specific types and vice versa |
| 4 | **What type of employment are you looking for?** (`PreferenceSelector`, multi-select) | `full_time`, `part_time`, `contract`, `temporary`, `internship`, `freelance`, or exclusive `no_preference` | Optional; supports Skip |
| 5 | **What is your experience level?** (`PreferenceSelector`, single-select) | `internship`, `entry`, `junior`, `mid`, `senior`, `lead`, `staff`, `principal`, `manager`, `director`, `executive`, `open` | Defaults to `open` (`Open to all levels`); supports Skip |
| 6 | **Review your preferences** | Read-only summary cards with per-section `Edit` buttons -> jump to steps `1..5` | Clicking **Finish onboarding** calls `POST /api/customer/onboarding/complete`, setting `onboarding_status = 'completed'`, `onboarding_current_step = 6`, and `onboarding_completed_at`, then navigates to `/home` |

## Validation Rules (`src/shared/customer.ts`)

- `validatePreferencesUpdate(raw, allowStep)` rejects invalid country codes (`^[A-Z]{2}$`), invalid workplace/employment/experience enums, duplicate normalized/custom roles, mixed normalized + custom payload on one role row, empty/overlong custom roles (`> 120` chars), >10 roles/locations, and non-boolean flags with `400 CustomerError`.
- Custom roles remain distinct (`normalized_role_id = null`, `custom_role_text = '...'`) and do not mutate the shared administrator `job_roles` catalog.
