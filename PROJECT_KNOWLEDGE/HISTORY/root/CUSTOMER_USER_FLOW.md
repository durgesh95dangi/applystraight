# Historical document: CUSTOMER_USER_FLOW.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](CUSTOMER_USER_FLOW.md.original.txt).

---

# Customer User Flow — Steps 13 & 14

## 1. Public Discovery & Landing
1. Visitor opens `/`, `/home`, `/explore`, `/companies`, `/privacy`, or `/terms`.
2. Guests on `/home` can immediately search jobs, view live **Recently discovered** opportunities from PostgreSQL (`/api/jobs/recent`), and browse dynamic **Popular job categories** populated from `/api/jobs/filters` alongside a non-blocking invitation to sign in or register.
3. Visiting protected customer paths (`/onboarding`, `/saved`, `/profile*`) without an authenticated verified session redirects to `/login?next=<encoded_path>`. External/protocol-relative `?next=` values are sanitized via `sanitizeCustomerRedirect` back to `/home`.

## 2. Registration, Email Verification & Sign-In
1. New user visits `/signup` (`Name`, `Email address`, `Password` min 12 chars, `Confirm password`), submits registration via Better Auth (`/api/auth/sign-up/email`).
2. PostgreSQL trigger `directapply_auth.create_profile()` atomically creates initial `profiles`, `customer_profiles` (`onboarding_status = 'not_started'`, `onboarding_current_step = 1`), and `customer_job_preferences` rows in the same transaction.
3. User opens the verification link (`/auth/callback#token=...`) and clicks **Verify email and continue**.
4. User signs in via `/login`:
   - `role === 'admin'` redirects to `/admin/dashboard`.
   - `onboarding_status !== 'completed'` redirects to `/onboarding`.
   - `onboarding_status === 'completed'` honors sanitized `?next` parameter or routes to `/home`.

## 3. Guided 6-Step Onboarding (Save & Resume)
1. **Step 1 — Target job roles:** Select `Open to any role` or search/pick up to 10 roles from active onboarding-enabled `job_roles` (or add a custom role text entry). Required before advancing past Step 1.
2. **Step 2 — Preferred locations:** Select `Worldwide or no geographic preference` or search/pick up to 10 countries (ISO list via `i18n-iso-countries`), regions, or cities (`job_effective_locations`). Optional (`Skip for now` available).
3. **Step 3 — Workplace preferences:** Multi-select `Remote`, `Hybrid`, `Onsite`, or exclusive `Flexible / No preference`.
4. **Step 4 — Employment preferences:** Multi-select `Full-time`, `Part-time`, `Contract`, `Temporary`, `Internship`, `Freelance`, or exclusive `No preference`.
5. **Step 5 — Experience level:** Single-select from `Student or intern`, `Entry-level`, `Junior`, `Mid-level`, `Senior`, `Lead`, `Staff`, `Principal`, `Manager`, `Director`, `Executive`, or `Open to all levels`.
6. **Step 6 — Review & Finish:** Summarizes all sections with direct per-section `Edit` buttons and `Back` navigation. Every `Continue`, `Back`, `Skip for now`, and section `Edit` action persists state via `PATCH /api/customer/onboarding`, updating `onboarding_status = 'in_progress'` and `onboarding_current_step`. Reloading resumes on the last saved step.
7. Clicking **Finish onboarding** calls `POST /api/customer/onboarding/complete`, transactionally saving preferences and setting `onboarding_status = 'completed'` and `onboarding_completed_at`, then redirects to `/home`.

## 4. Authenticated Home Discovery (`/home` — Step 14)
- **For You (`GET /api/customer/jobs/recommended`):** Displays deterministically ranked opportunities matching customer roles, locations, workplace, employment, experience level, and freshness with transparent `match_reasons` badges and `Load more matches` cursor pagination.
- **Broader & Uncertain Matches:** Explicitly separates roles in target categories or with unclear remote eligibility/workplace data so strict geographic exclusions (such as US-only remote for an India preference) never pollute confirmed matches.
- **Target Preferences & Role Shortcuts:** Displays clickable preferred role chips linking directly into filtered `/explore?role=<id>` searches alongside an **Edit preferences** link to `/profile/preferences` (which immediately updates `/home` recommendations cleanly without stale cache).
- **Recently Discovered:** Displays newly discovered eligible roles (`GET /api/jobs/recent`) and dynamic categories from PostgreSQL (`GET /api/jobs/filters`).

## 5. Public Search & Filtering (`/explore` — Step 14)
- **URL-Synchronized Discovery (`useSearchParams`):** Deep-linkable queries and multi-select filter state across reload/browser history.
- **Search & Live Suggestions:** Debounced keyword input with live typeahead (`GET /api/jobs/suggestions`: roles, aliases, companies, locations) supporting click selection and `Escape` dismissal.
- **Dynamic Filter Facets (`GET /api/jobs/filters`):** Categories, roles, countries, cities, workplace, employment, seniority, companies, discovered time window, and single-currency salary range filters (shown when structured salary data exists), with removable active filter chips and **Clear filters**.
- **Responsive Mobile Drawer & Desktop Sidebar:** Persistent filter sidebar (`>= 1024px`) and slide-up bottom filter `<Sheet>` (`< 1024px`) with pending Apply/Reset controls, active count badge, and `min-h-12` (`>= 45px`) mobile touch targets.
- **Direct Official Application:** Clicking **Apply on [Company] official site** opens the validated employer `apply_url` cleanly (`target="_blank" rel="noopener noreferrer"`).

## 6. Profile, Preferences & Account Settings
- **`/profile` (`ProfileOverviewPage`):** Displays identity card (`Avatar`, verified indicator, experience tier), saved profile fields (`current_job_title`, location), full saved preference badges, links to `/profile/edit`, `/profile/preferences`, `/profile/settings`, and **Sign out** confirmation modal (`ConfirmationDialog`).
- **`/profile/edit` (`ProfileEditPage`):** Edits `display_name`, optional `current_job_title`, `current_country_code` (ISO country `SelectField`), `current_city`, and `experience_level` via `PATCH /api/customer/profile`.
- **`/profile/preferences` (`PreferencesEditPage`):** Edits all roles, locations, workplace types, employment types, and experience tier via `PUT /api/customer/preferences`.
- **`/profile/settings` (`AccountSettingsPage`):** Shows verified email status, links to `/account/change-password` (`PasswordUpdate`), supports **Sign out** confirmation, and documents account deletion status (`GET /api/customer/account`).
- **`/forgot-password` -> `/auth/reset-password`:** Sends single-use password reset link via Better Auth and revokes active sessions on password reset.
