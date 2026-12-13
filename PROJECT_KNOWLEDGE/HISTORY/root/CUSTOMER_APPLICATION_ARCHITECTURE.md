# Historical document: CUSTOMER_APPLICATION_ARCHITECTURE.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](CUSTOMER_APPLICATION_ARCHITECTURE.md.original.txt).

---

# Customer Application Architecture — Step 13

The DirectApply customer application shares the existing React 19, TypeScript, Vite, Better Auth, PostgreSQL, and Cloudflare Worker infrastructure alongside the administrator application without mixing routes, bundles, or privilege boundaries.

## Route & Bundle Separation

| Surface | Entry / Lazy Boundary | Routes | Access Model |
| --- | --- | --- | --- |
| Public & Landing | `src/App.tsx` | `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/auth/*` | Public (guest or authenticated) |
| Public Discovery Foundation | `src/customer/CustomerApp.tsx` (`PublicOrCustomer`) | `/explore`, `/companies`, `/privacy`, `/terms` | Public layout (`CustomerLayout`) |
| Protected Customer | `src/customer/CustomerApp.tsx` (`ProtectedCustomer`) | `/onboarding`, `/home`, `/saved`, `/profile`, `/profile/edit`, `/profile/preferences`, `/profile/settings` | Verified session required; redirects to `/login?next=...` |
| Shared Auth Account | `src/App.tsx` | `/account`, `/account/change-password` | Verified session required |
| Administrator (Isolated) | `src/admin/AdminApp.tsx` | `/admin/*` | Administrator role only (`403` for customers) |

Production code splitting keeps the customer bundle (`CustomerApp`) separate from `AdminApp` (`AdminApp` contains all `/api/admin` client calls; `CustomerApp` contains zero `/api/admin` imports or API calls).

## Layout & Navigation Architecture

- **Desktop Top Navigation (`DesktopNavigation`, `>= 768px`):** Sticky header (`CustomerHeader`) with brand logo (`directapply.`), 5 single-line primary navigation items (`Home`, `Explore Jobs`, `Companies`, `Saved Jobs`, `Profile`), and account dropdown (`Avatar`, profile/preferences/settings links, sign out confirmation).
- **Mobile Bottom Navigation (`MobileBottomNavigation`, `< 768px`):** Fixed 5-column bottom navigation bar (`Home`, `Explore`, `Companies`, `Saved`, `Profile`) with `min-h-12` (`48px`) thumb targets and active `aria-current="page"` state.
- **Immersive Focus Routes:** `/onboarding` passes `hideNavigation` to `CustomerLayout` so the step wizard renders distraction-free without desktop links or the mobile bottom bar.

## Backend Services & Data Flow

- **API Router:** `server/auth.ts` mounts `customerApi` (`server/customer/service.ts`) under `/api/customer` and `/api/customer/*` inside `secureResponse(...)` with `Cache-Control: no-store`, same-origin `checkOrigin(request)` on mutations, and Better Auth session + email verification enforcement (`authorization.requireAuth`).
- **Session Bootstrap:** `CustomerSessionProvider` (`src/lib/customer/session.tsx`) queries `GET /api/customer/session`, which returns `{ authenticated: false }` (`200`) to unauthenticated guests without console error noise while strict endpoints (`/api/customer/profile`, `/preferences`, `/onboarding`, `/onboarding/complete`, `/account`, `/taxonomy/*`) continue returning `401 Unauthorized` when unauthenticated.
- **Repository & RLS Isolation:** `server/customer/repository.ts` wraps customer queries in `withCustomerTx(user.id, ...)` setting transaction-local `select set_config('directapply.customer_id', $1, true)` so PostgreSQL RLS policies isolate all customer rows per user under the `directapply_server` non-superuser role.
- **Public Job & Company Projections:** `getEligibleJobsProjection` and `getEligibleCompaniesProjection` read exclusively from `jobs` (`is_customer_eligible = true`), `companies` (`status = 'active'`), and `job_effective_values`, explicitly omitting internal notes, overrides, review reasons, raw source payloads, ATS configurations, and worker logs.
- **Crawl & SEO Assets:** `public/robots.txt` allows `/`, `/explore`, `/companies`, `/privacy`, and `/terms`, and disallows `/admin`, `/api`, `/onboarding`, `/home`, `/saved`, and `/profile`; `public/sitemap.xml` lists public landing and legal URLs; `useCustomerDocumentMeta` manages document `<title>`, `<meta name="description">`, and `noindex` on authenticated pages.

## Scope Boundaries (Step 13)

- Step 13 delivers foundation routes, authentication wrappers, guided onboarding, preferences persistence, profile/account views, reusable UI primitives (`JobCard`, `CompanyCard`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `SearchInput`, `FilterChip`, `ConfirmationDialog`, `OnboardingProgress`, `SearchableCombobox`, `MultiSelect`, `PreferenceSelector`), and server-side public projection helpers.
- Complete Step 14 personalized search/ranking, Step 15 interactive saved-job mutations/company directory browsing, external AI/LLM APIs, resume parsing, MFA/2FA, and self-service account deletion remain deferred to their dedicated milestones.
