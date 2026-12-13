# Complete user flows

The flows below identify entry, prerequisites, contracts, state changes and failure recovery. [The diagram index](DIAGRAMS/00-INDEX.md) includes separate editable diagrams for all critical administrator, customer and background journeys.

## Administrator workflows

| Objective / entry | Preconditions and action | System and data | Success / failure |
| --- | --- | --- | --- |
| Sign in: /admin/login | Verified administrator email/password | Better Auth sign-in then GET /api/admin/session; live session/role join | Dashboard; regular-user admin-login session is signed out with a recovery link |
| Create/edit company | Administrator; version for edits | CompanyForm → companies API → validateCompany → company/schedule transaction | Detail/list updates; duplicate/domain/version errors stay actionable |
| Configure ATS | Active company and verified provider ownership | BoardForm → candidate test → actor-bound receipt → board config | Connected board; config changes invalidate proof; 401/403/404/429/timeouts are typed |
| Fetch/normalize/import | Connected eligible board and current config version | extractJobs → private preview → Normalizer → guarded ingestion | Stable jobs/results; preview expiry/rule-version conflict requires re-preview |
| Manual job | Real company and validated input | JobForm → normalizeManual → duplicate warning → manual storage | Draft/review; no invented ATS ID |
| Publish/hide/restore/close | Current job version and reason | Management action → transaction → refreshEffectiveJobs and audit | Public projection changes or state/version conflict |
| Correct effective fields | Permitted typed fields | Persistent active overrides; source unchanged; later sync reapplies overrides | Customer sees effective data; explicit remove restores source-derived field |
| Review duplicates | Candidate and canonical decision | Sorted locks, explicit reversible canonical link | Suppression preserved across source import; conflict rolls back |
| Schedule / Sync Now | Active company; enabled connected boards; automation settings | Company schedule or manual POST creates durable intents → pg-boss → worker | History shows queued/running/completed/retry; pause/anomaly blocks unsafe processing |
| CSV company import | Bounded CSV and column mapping | Upload → validate → exclude rows → explicit confirmation → admin-operations chunks | Per-row results and export; retry failed eligible work without unconditional scraping |
| Monitor / alerts | Administrator | Sampled health, queue/freshness/quality, in-app alert acknowledgment | Observe recovery; acknowledging is not repairing underlying failure |
| Users / reports | Authorized user action or report version and reason | Live role enforcement, last-admin guard, review metadata and append-only audit | Updated account/report; forbidden or stale actions rejected |

## Customer workflows

| Objective / entry | Preconditions and action | System and data | Success / failure |
| --- | --- | --- | --- |
| Guest discovery /explore | None | Public search, validated filters, active eligibility | Safe cards; empty/error state with filter/reset/retry |
| Sign up or sign in /signup, /login | Any email (or Google when configured) | /signup comes after the onboarding questions: a visitor who has not answered them is sent to /onboarding/name first. Same code flow for new and returning people: email → 6-digit code at /verify (10 min, 5 tries, resend after 60 s) → Better Auth email-OTP sign-in creates a verified user if new | Server returns the next screen (onboarding step or the safe `next`/`/explore`); wrong/expired/locked code and rate limits show plain messages |
| Password recovery (older password accounts) | Request reset and validate token | Mail callback fragments, Better Auth reset, session revocation | New sign-in; invalid/expired reset cannot authenticate |
| Onboard /onboarding/name → role → preferences, then /signup | Signed-out visitor (answers kept in the browser and saved to the account right after the code or Google sign-in), or a signed-in customer whose onboarding is not done (each answer saved at once) | One screen each with a 3-step progress bar; name skipped when the account already has one (Google); role = one popular chip or search or free text; preferences (cities, remote/hybrid/office, level) can be skipped; PATCH /api/customer/onboarding/step only moves forward | Lands on /explore "Jobs for you" with "Jobs for {role} in {city}"; guard returns unfinished people to their step and keeps finished people out of onboarding |
| Recommended /home | Own preferences | getPersonalizedRecommendations, bounded eligible candidates and exact/broader groups | Reasoned ranking; explicit geographic conflicts excluded; flexible persona gets recent feed behavior |
| Search /explore | Guest or customer | Narrow header search debounces text into /explore URL state; autocomplete suggestions can apply role/company/country/city filters; parseCustomerSearchParams → PostgreSQL | Results update while typing, sort/page/load-more are preserved, and workplace/advanced filters share the popover surface; malformed parameters fail validation |
| Detail /jobs/:slug | Public eligible job | Safe full description, canonical slug, company, source salary and dates | Official external application; 410 closed or 404 hidden/ineligible |
| Apply | Valid official URL | Open employer URL; bounded click event | Employer owns application; event never proves submission |
| Save /saved | Verified account; guest prompt otherwise | Shared SavedJobsProvider → own saved_jobs; pending_save can continue after onboarding | Persistent bookmark; closed/hidden references show unavailable; retry failed request |
| Browse companies | Guest or customer | Directory filters → active public company projection → company-specific eligible jobs | Company profile or 404; no inactive private company data |
| Share | Public detail | Copy canonical public URL or display copy fallback | No private token URL included |
| Report | Valid listing, bounded guest/user rate | submitCustomerJobReport → pending report → administrator review | Safe confirmation; duplicate/rate rejection where applicable |
| Update preferences/profile | Own verified account | Validated PUT/PATCH with ownership-scoped PostgreSQL state | Future recommendations change; cannot edit another user's private state |
| Logout/settings | Existing own session | Better Auth session revocation; account/session controls | Guest view and private-route redirect; no self-assigned role |

Related APIs are fully catalogued in [08](08-INTERNAL-API-REFERENCE.md); exact stage files/functions are mapped in [04](04-CODEBASE-MAP.md). Each asynchronous path additionally passes through the task/worker tables in [17](17-WORKERS-SYNCHRONIZATION.md).


```mermaid
flowchart TB
 card["Save button"]:::ui --> auth{Authenticated?}:::service
 auth -->|No| dialog["Guest prompt - login - onboarding - pending_save"]:::ui
 dialog --> save["Validated save"]:::service
 auth -->|Yes| save
 save --> db[(saved_jobs unique user and job)]:::db
 db --> state["Shared bookmark state and /saved"]:::ui
 state --> unavailable["Closed or hidden listing preserves reference"]:::error
 state --> remove["DELETE own bookmark"]:::service
 remove --> db
 classDef ui fill:#e7f0ff,stroke:#4d7ec4,color:#111;
 classDef service fill:#f0e8fc,stroke:#8d72ab,color:#111;
 classDef external fill:#fff0e1,stroke:#bc8650,color:#111;
 classDef db fill:#e4f3e8,stroke:#62a47c,color:#111;
 classDef worker fill:#fff4d5,stroke:#c2a45b,color:#111;
 classDef error fill:#fbe7e7,stroke:#bd6b6b,color:#111;
 classDef infra fill:#eceff2,stroke:#87929d,color:#111;
```
