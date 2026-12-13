# Historical document: docs/QA_REPORT_CUSTOMER_STEP_13.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](QA_REPORT_CUSTOMER_STEP_13.md.original.txt).

---

# Customer Step 13 QA Report — 5 December 2026

**Status: Complete locally. Decision: GO for Step 14 customer job discovery development.**

All Customer Step 13 implementation, security, responsive layout, database isolation, Worker runtime, and verified regression gates pass after the final code change. Hosted Cloudflare/Supabase production deployment remains separate release work.

Architecture, user flows, design system, onboarding, and database contracts: [Customer Architecture](../../../HISTORY/root/CUSTOMER_APPLICATION_ARCHITECTURE.md), [User Flow](../../../HISTORY/root/CUSTOMER_USER_FLOW.md), [Customer Design System](../../../HISTORY/root/CUSTOMER_DESIGN_SYSTEM.md), [Onboarding](../../../HISTORY/root/CUSTOMER_ONBOARDING.md), and [Customer Schema](../../../HISTORY/root/CUSTOMER_PREFERENCES_SCHEMA.md).

## Executed Verification After Final Code Change

| Suite / Check | Result | Scope & Evidence |
| --- | --- | --- |
| `node scripts/verify-customer.mjs` | **Passed (7/7 groups)** | Disposable PostgreSQL (`directapply_server` non-superuser RLS), idempotent `customer_foundation_v1` migration replay, validation/redirect sanitization, onboarding save/resume/complete transactions, cross-user RLS row isolation, `is_customer_eligible` projection gating (excludes hidden, closed, admin-blocked, and inactive-company jobs; excludes internal/raw fields), role/location taxonomy search, HTTP `/api/customer/*` endpoints (`401` on `/profile`, `200 { authenticated: false }` on guest `/session`) |
| `npx playwright test tests/customer.spec.ts` | **6 passed, 0 failed** | Desktop Chrome + Mobile Pixel 7: public routes, `/robots.txt`, `/sitemap.xml`, protected route redirects, open-redirect blocking, mandatory 32-step journey (register, verify email via local inbox, onboarding steps 1–6, back/reload resume from PostgreSQL, complete -> `/home`), profile edit & preferences persistence, admin `403` isolation, cross-user isolation, sign-out modal, password recovery, Personas B–D flexibility, 320/360/768/1024/1440/1920px zero horizontal overflow, >=44px mobile nav tap targets, zero console/page errors |
| `npm run test:worker` | **Passed** | `tsc -b`, `vite build` (`994ms`, separated `CustomerApp` 68.24 kB chunk), Miniflare Cloudflare Worker security suite (admin route denial, HTTPS cookies, Origin checks, role enforcement) |
| Bundle isolation check (`dist/assets/CustomerApp-*.js`) | **Passed** | Confirmed `CustomerApp-DBz3K3wL.js` (`68,211` bytes) contains zero `/api/admin` references |
| `npx playwright test tests/auth.spec.ts tests/auth-design.spec.ts tests/qa-security.spec.ts tests/design-system.spec.ts tests/project.spec.ts` | **21 passed, 0 failed, 1 skip** | 1 intentional desktop-only skip (`auth-design.spec.ts` on mobile); preserves Better Auth registration, password reset/change, design-token AST/CSS enforcement, secret boundaries |
| `npx playwright test tests/admin-foundation.spec.ts tests/desktop-admin.spec.ts tests/companies.spec.ts tests/ats.spec.ts tests/job-management.spec.ts` | **80 passed, 0 failed, 8 skips** | 8 intentional desktop-only skips (`desktop-admin.spec.ts` on mobile); preserves admin navigation, companies, ATS integrations, and job management |
| `npx playwright test tests/admin-completion.spec.ts tests/intelligence.spec.ts` | **24 passed, 0 failed** | Preserves Step 12 bulk imports/monitoring/alerts/audit and Step 13 Job Intelligence |
| `npm run lint` | **Passed (0 violations)** | `npm run ui:check` (42 components checked, 22 shared shadcn families), `eslint src`, `scripts/check-design-tokens.mjs`, `tsc --noEmit --noUnusedLocals --noUnusedParameters`, `prettier --check` |

## Defects Identified & Fixed During Verification

1. **Guest Session Console `401` Noise:** Calling `/api/customer/profile` directly on unauthenticated public routes logged browser `401 (Unauthorized)` console messages. Fixed by adding read-only `GET /api/customer/session` returning `{ authenticated: false }` when unauthenticated while keeping `/api/customer/profile` and all preference/account routes strictly `401`-gated.
2. **Tablet `768px` Header Overflow:** Showing full desktop text labels and user display name inside `CustomerHeader` at `768px` (`md:` breakpoint) caused `scrollWidth > innerWidth`. Fixed by using `hidden lg:inline` on header avatar display name, `whitespace-nowrap`, and responsive link padding (`px-2 lg:px-3`), verified cleanly at `768x1024` with zero overflow.
3. **Onboarding Landmark Semantics & Mobile Touch Target Height:** Upgraded step headings in `OnboardingPage` to semantic `<h1>` and increased mobile bottom navigation item minimum height to `min-h-12` (`48px`), verified via Playwright bounding-box checks.

## Known Scope Exclusions & Remaining Release Gates

- Intentionally deferred beyond Step 13: Step 14 personalized search/ranking feed, Step 15 interactive bookmarking & public company directory queries, resume upload/parsing, AI APIs, MFA/2FA, and self-service account deletion (blocked pending retention policy approval).
- Remaining deployment gates (non-code): Apply `supabase/migrations/20261205020000_customer_foundation.sql` to hosted PostgreSQL via `scripts/migrate.mjs`, verify live Resend email delivery/domain DNS, and verify production Worker environment secrets.
