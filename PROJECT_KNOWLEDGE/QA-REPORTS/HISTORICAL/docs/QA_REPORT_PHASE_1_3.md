# Historical document: docs/QA_REPORT_PHASE_1_3.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](QA_REPORT_PHASE_1_3.md.original.txt).

---

# Steps 1 to 3 QA report

**Decision: CONDITIONAL GO for Step 4 development on the existing Vite and Cloudflare Worker stack.** The local foundation passes its verification gates. Public production release is not certified: the deployed application's credentials, TLS/domain configuration, real email delivery and hosted administrator workflow still require release verification.

Date: 29 November 2026. All writes used disposable PostgreSQL clusters and synthetic accounts. Hosted Supabase checks were read-only. No real customer or administrator was created, promoted, demoted or modified. No Step 4 feature, new dependency or production migration was introduced during this phase.

## Executive summary

- **28 of 28 tracker categories verified in the local QA scope.** This percentage describes the checklist below, not a certification of untested live infrastructure.
- **42 of 42 automated cases passed**, with zero failures, skips, flaky cases or retries in the final run. Duration: 107.245 seconds across desktop Chromium and Pixel 7 mobile emulation.
- The emitted production Worker passed a separate real-runtime check against isolated PostgreSQL, including all admin module paths and missing-secret failure behavior. Resend delivery was simulated.
- Type checking, linting, production build, Wrangler dry run and dependency consistency passed. `npm audit --json` reported zero known vulnerabilities at this audit snapshot.
- No unresolved P0 or P1 code defects were found within the tested foundation. Session revalidation, contrast, asset loading and outdated test assumptions were corrected and verified.

The repository is React/Vite with React Router and a Cloudflare Worker, not Next.js. Accordingly, Next.js server actions and hydration behavior are not present to test. Existing server authorization and direct guard calls were verified. A framework migration remains a separate architectural decision; this audit does not certify a Next.js implementation.

## Verification tracker

| Number | Category                          | Result                             | Evidence                                                                                                                            |
| ------ | --------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1      | Project configuration             | Verified locally                   | Dependency tree, strict TypeScript, startup, Vite/Worker configuration and route inventory                                          |
| 2      | PostgreSQL connectivity           | Verified                           | Real local read/write flows, restricted runtime role, pool cleanup and read-only hosted SQL                                         |
| 3      | Database schema and migrations    | Verified                           | Fresh migration, preservation upgrade, repeat execution and hosted application migration history                                    |
| 4      | Better Auth functionality         | Verified                           | Signup, verification/resend, duplicate identity, valid/invalid login, refresh, recovery, change and logout                          |
| 5      | Environment and secrets           | Verified locally                   | Ignored environment files, placeholder inventory, server-secret build canaries and missing-binding denial; live bindings unverified |
| 6      | Production build                  | Verified                           | TypeScript/Vite build and Wrangler Worker dry run                                                                                   |
| 7      | Admin and user roles              | Verified                           | User-only defaults and exact operator assignment/revocation with isolated accounts                                                  |
| 8      | Admin login and logout            | Verified                           | Real UI login, customer rejection, invalid password and logout replay denial                                                        |
| 9      | Protected admin routes            | Verified                           | All nine pages tested as anonymous, customer and administrator; encoded-path check                                                  |
| 10     | Protected APIs and server actions | Verified for existing entry points | Administrative APIs, plugin endpoint denial and direct server guards; server actions are not implemented                            |
| 11     | Privilege escalation prevention   | Verified                           | Signup/update payload manipulation, plugin restrictions, database trigger and restricted database role                              |
| 12     | Session expiration and revocation | Verified                           | Expiry, logout replay, ban, demotion and changed-role session invalidation                                                          |
| 13     | Security configuration            | Verified locally                   | HTTPS cookie attributes, origins/CSRF, limits, private audit grants/RLS and generic errors                                          |
| 14     | Admin layout                      | Verified                           | Shared persistent header/sidebar, login/public separation and refresh persistence                                                   |
| 15     | Sidebar and navigation            | Verified                           | All links, active states, collapse persistence, tooltips, mobile drawer and browser back/forward                                    |
| 16     | Header and account menu           | Verified                           | Real name/email/role, account settings, initials, breadcrumbs and keyboard dropdown behavior                                        |
| 17     | Dashboard                         | Verified                           | Four unavailable metrics, honest activity/provider/synchronization states and functioning shortcuts                                 |
| 18     | Placeholder pages                 | Verified                           | All eight future modules, consistent descriptions and independent server protection                                                 |
| 19     | Responsive design                 | Verified                           | 1920, 1440, 1280, 1024, 768 and 390px; extra 320px overflow check                                                                   |
| 20     | Accessibility                     | Verified within stated coverage    | Labels, focus visibility/restoration, dialog trapping, Escape, titles and sampled light/dark text contrast                          |
| 21     | Loading and error states          | Verified                           | Delayed verification hides protected content; generic 503 handling, retry and denied/revoked states                                 |
| 22     | End-to-end user workflow          | Verified                           | Registration through verified account, profile access, password change/recovery and logout                                          |
| 23     | End-to-end admin workflow         | Verified                           | Explicit role grant, login, all modules, collapse/refresh/mobile interactions and logout                                            |
| 24     | Regression testing                | Verified                           | Existing six account regressions retained and passed with current admin security tests                                              |
| 25     | Critical bug fixes                | Verified                           | No unresolved P0/P1 findings; confirmed P2/P3 findings below fixed and checked                                                      |
| 26     | TypeScript and linting            | Verified                           | Strict type check and configured TypeScript/Prettier lint command                                                                   |
| 27     | QA report                         | Complete                           | This report, reproducible commands, saved results and known limitations                                                             |
| 28     | GO / NO GO decision               | Complete                           | Conditional development GO; live release gates remain open                                                                          |

Checklist totals: Step 1 **6/6**, Step 2 **7/7**, Step 3 **8/8**, final integration **7/7**.

## Automated phase results

Cases are assigned once by their primary test file to avoid double counting cross-phase coverage.

| Phase                   | Cases | Passed | Failed | Skipped or blocked local cases | Primary files                                      |
| ----------------------- | ----- | ------ | ------ | ------------------------------ | -------------------------------------------------- |
| Step 1 foundation       | 14    | 14     | 0      | 0                              | auth.spec.ts, project.spec.ts, qa-security.spec.ts |
| Step 2 admin security   | 12    | 12     | 0      | 0                              | admin.spec.ts                                      |
| Step 3 admin foundation | 16    | 16     | 0      | 0                              | admin-foundation.spec.ts                           |
| Total                   | 42    | 42     | 0      | 0                              | Desktop and mobile projects                        |

The separate Worker smoke script, dependency audit, dependency-tree validation, compiler, linter and packaging checks are additional gates and are not counted as Playwright cases. Live release checks in the limitations section remain blocked or unperformed; they are not silently counted as successful local tests. No separate unit-test runner is configured; the current suite provides service, database, API, build and browser integration coverage through Playwright.

The four configuration cases were also rerun successfully after making their build-canary output independent of a pre-existing dist directory. They are the same four unique cases, not additional cases in the total.

### Baseline and retesting

The initial existing suite passed 16/18 cases. Two cases used the old minimal dashboard's identity/logout selectors; the new interface exposes those controls through its account menu. The tests were updated to exercise the actual dropdown and logout path.

The first dedicated foundation run passed 6/7 desktop cases and confirmed duplicate session requests on simultaneous focus/visibility events. That regression passed after correction. Contrast calculations also identified the footer issue below. An early bundle scan treated a public upstream getter name as a secret; the final scanner checks actual generated private values instead. The final clean 42-case run passed without retries.

## Bug report

### QA01 Session revalidation and reading position

- **Phase / severity:** Step 3, P2.
- **Reproduce:** Sign in as a test administrator, open the dashboard, scroll and dispatch focus plus visibility-change events together.
- **Expected:** One authoritative session check, stable page content and preserved reading position.
- **Actual:** The regression recorded two session API requests. Inspection also showed route focus/scroll effects depending on newly returned user objects, which could disturb reading during background refresh.
- **Root cause:** Independent listeners started concurrent checks; refresh replaced content with loading UI, and navigation focus effects also responded to identity refreshes.
- **Fix:** Coalesce in-flight verification; retain an already verified page during background checks; keep new pathnames gated; focus/scroll once per pathname/hash.
- **Verification:** The regression now asserts one request and retained scroll position after the response. Revoked sessions still clear access and redirect; new route content is not rendered before verification.

### QA02 Muted text contrast

- **Phase / severity:** Step 3, P2.
- **Reproduce:** Compare the original muted footer text, #68766e, with its #f6f8f6 background.
- **Expected:** At least 4.5:1 for normal-sized text.
- **Actual:** Calculated contrast was 4.47:1.
- **Root cause:** The inherited muted color was slightly too light on the admin canvas.
- **Fix:** Use #637067 for the scoped light admin muted token.
- **Verification:** Footer contrast is 4.87:1; sampled page, card, empty-state, badge and synchronization text passes 4.5:1 in light and dark styling.

### QA03 Public pages included the admin interface bundle

- **Phase / severity:** Step 3, P3 performance.
- **Reproduce:** Build with the admin application imported synchronously from the public application entry point.
- **Expected:** Public pages load their own entry; administration code loads when an admin route is opened.
- **Actual:** The public JavaScript entry included admin navigation, dialogs and dashboard code and measured 480.22 KB.
- **Root cause:** Static import of AdminApp.
- **Fix:** Lazy-load AdminApp behind a non-sensitive Suspense state; retain the existing server security boundary.
- **Verification:** Public JavaScript entry is 357.78 KB, with a separate 124.79 KB admin chunk. Production-bundle tests verify that admin dashboard copy is absent from the public entry and present in the deferred chunk.

### QA04 Existing dashboard regression selectors

- **Phase / severity:** Step 2/3 test maintenance, P2.
- **Reproduce:** Run the old minimal-dashboard test after identity and logout move into the account dropdown.
- **Expected:** The test opens the account menu, verifies real identity and signs out through the menu item.
- **Actual:** Two baseline cases failed looking for a permanently visible email address.
- **Root cause:** Test selectors still described the previous UI.
- **Fix:** Open the real account menu, scope identity assertions to it and use the Sign out menu item.
- **Verification:** Both desktop/mobile login, expiry, ban, logout-replay and demotion workflows pass.

### QA05 Static secret-scan false positive

- **Phase / severity:** Step 1 QA harness, P3; not a credential-exposure finding.
- **Reproduce:** Reject every occurrence of the identifier BETTER_AUTH_SECRET in bundled browser code.
- **Expected:** Detect private credential values or server modules rather than public variable names.
- **Actual:** The scanner matched Better Auth's upstream browser environment getter name.
- **Root cause:** A symbol-name scan could not distinguish metadata from a secret value.
- **Fix:** Retain server-only module/configuration checks and build isolated temporary bundles with generated private secret, database URL and mail-key canaries. Assert that those values are absent.
- **Verification:** Both build-canary cases pass. Real credentials were neither printed nor written into these tests.

## Technical verification

### PostgreSQL and migrations

Local tests execute actual read/write operations using embedded PostgreSQL. API execution uses the restricted directapply_server role; separate fixture/operator pools handle only disposable test identities. The forward migration preserves existing identity IDs, profiles and sessions, supports repeat execution and revokes sessions on explicit role changes. Runtime role changes and audit reads are denied. Pool checks show no waiting requests, released idle connections and zero connections after pool shutdown; offline-database requests return generic 503 JSON.

Read-only hosted verification confirmed better_auth_v1 and admin_security_v1, the expected auth/profile/audit tables, browser denial for the private schema and audit table, and separation of runtime and role-manager privileges. Exact final hosted counts were zero Better Auth users, zero profiles, zero admins and zero managed Supabase Auth users, unchanged by QA. The legacy Supabase profile trigger is detached. Supabase's vendor-managed auth schema is separate from the application's Better Auth store and was not removed or recreated.

The named directapply_worker login was absent. This does not identify whatever login an external deployment might use. A dedicated production runtime login with directapply_server only, no role-manager membership and verified TLS configuration remains a release gate.

### Authentication and security

Verified controls include registration/default roles, duplicate-account preservation, email confirmation/resend, valid and invalid sign-in, refresh persistence, password change, reset-token reuse rejection, reset/session revocation and logout. Every administrative route has the expected anonymous/customer/admin outcome. Better Auth administrative operations remain disabled even for admins until a future management feature explicitly enables them.

The suite also covers manipulated role bodies, invalid/signed-cookie tampering, current-role checks, bans, expiry, demotion, encoded admin paths, cross-origin and missing-Origin mutations, password throttling and audit redaction. Hostile name text is rendered as text; a SQL-like input remains literal data; an injected profile/session query cannot select another identity; an external callback URL is rejected. These are targeted regression checks and source review, not a complete penetration test or proof against every injection variant.

HTTPS session cookies are HttpOnly, Secure and SameSite=Lax. Loopback HTTP intentionally omits Secure. Private API/document responses use no-store behavior. The production Worker denies private requests when required secrets are absent while still serving public assets.

Environment files and generated artifacts are ignored. Public environment entries contain URL/publishable-key settings, with no VITE-prefixed server-secret variable. Build-canary tests prove private values are not substituted into browser JavaScript. The production bindings themselves were not inspected or certified.

### UI responsive and accessibility results

All nine workspaces, four dashboard shortcuts, browser back/forward, protected refresh, active navigation and persistent header/sidebar passed. Customer and login routes do not contain the admin shell. The dashboard reports unavailable metrics and unconfigured providers without fabricated job, synchronization or company statistics. No ATS request, metric table or operational data service was added.

Screenshots and geometry checks cover 1920, 1440, 1280, 1024, 768 and 390px. No horizontal overflow was found, including an additional 320px check. Account menus remain inside the viewport. Desktop/tablet navigation and mobile modal navigation pass. Keyboard tests cover focus visibility, dropdown ArrowDown/Escape behavior, focus restoration, dialog Tab trapping, close controls and tooltips. Sampled normal-text contrast passes in light/dark styling. Expected labels and icon names are present. Normal navigation emits no application console errors or warnings in the tested flow.

No Next.js hydration occurs in this client-rendered application. Firefox, Safari, physical mobile devices, screen-reader operation, browser zoom/high-contrast modes and comprehensive WCAG certification were not tested.

### Performance and dependencies

- Eighteen local navigation samples, including mobile drawer interaction: **27–184 ms**, median **114.5 ms**. These are development-machine interaction measurements, not production latency promises.
- Public entry: **357.78 KB raw / 115.09 KB gzip**. Deferred admin chunk: **124.79 KB raw / 39.65 KB gzip**. Public raw entry is approximately 25.5% smaller than the synchronous Step 3 build.
- Focus/visibility revalidation is coalesced to one request. Current-role database checks remain intact; no authorization query was removed to improve timings.
- Listener cleanup and request aborts were reviewed; finite pool lifecycle checks passed. Sustained load, concurrency limits and long-running memory profiles were not measured.
- `npm ls --depth=0` passed without dependency conflicts. `npm audit --json` returned **0 known vulnerabilities**. No dependencies were added or removed.
- Production build and Worker dry run completed without application build warnings. The test runner's NO_COLOR/FORCE_COLOR notice is an environment message, not a browser application error.

## Change summary

### Step 3 files created

- src/admin/AdminLayout.tsx and AdminLogin.tsx
- src/admin/Dashboard.tsx and SettingsPage.tsx
- src/admin/navigation.ts and session.ts
- src/admin/admin.css
- src/admin/components/AdminAccountMenu.tsx
- src/admin/components/AdminHeader.tsx with Breadcrumbs
- src/admin/components/AdminNavigation.tsx
- src/admin/components/AdminSidebar.tsx with the mobile drawer
- src/admin/components/Page.tsx with page headers, cards, states and placeholders
- docs/ADMIN_FOUNDATION.md

### QA files created or modified

New tests: tests/admin-foundation.spec.ts, tests/project.spec.ts and tests/qa-security.spec.ts. Existing tests/admin.spec.ts now follows the account-menu UI. scripts/test-worker.mjs covers every admin module and missing configuration. src/admin/session.ts, AdminLayout.tsx and admin.css contain the confirmed revalidation/contrast fixes; src/App.tsx lazy-loads admin routes; src/admin/AdminApp.tsx defines the protected nested routes. README.md, ARCHITECTURE.md, TASKS.md and docs/ADMIN_SECURITY.md describe the current implementation.

Dependencies added/removed: **none**. Production database migrations or real account changes during Step 3/QA: **none**. All business modules remain placeholders.

## Reproduction and evidence

```sh
npm run deploy:check
npm run typecheck
npm run lint
npm test
node scripts/test-worker.mjs
npm audit --json
npm ls --depth=0
```

The browser bundle tests create their own temporary production build, so npm test does not require a pre-existing dist directory. Run deploy:check before invoking the Worker script directly because that script consumes the emitted production assets. Tests use isolated ports 5174/55434/8026; Worker verification uses a separate cluster on 55435. Network permission for loopback is required in a restricted sandbox. None of these commands publishes an application; deploy:check is a packaging dry run.

The final full run also used list, JSON and HTML reporters. Saved evidence is in `.local-checks/qa-results.json` and `playwright-report/index.html`. Viewport screenshots were also preserved in `.local-checks/qa-evidence/` before targeted rechecks. Navigation timings are attached to the JSON/HTML report. These generated paths are ignored by Git and may be replaced by later test runs.

## Open release gates and known limitations

| Check                                                      | Status                      | Required next action                                                                                            |
| ---------------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Public hosted application and final HTTPS/domain callbacks | Not verified                | Deploy the tested build to the intended environment, then run a hosted smoke test                               |
| Real Resend verification/recovery delivery                 | Not verified                | Use a controlled mailbox and configured production sender/key; local mail and the Worker test simulate delivery |
| Deployed database login, least privilege and TLS           | Not verified                | Confirm a dedicated runtime identity, correct project, no role-manager/owner privilege and verified TLS         |
| Actual owner's administrator assignment                    | Intentionally not performed | Confirm the exact existing account and follow the operator runbook                                              |
| Administrator MFA                                          | Intentionally deferred      | Known security limitation required by current scope; not an implementation failure                              |
| Audit retention and external monitoring                    | Not configured              | Define retention and off-device monitoring before sustained production use                                      |
| Next.js implementation                                     | Not present                 | Existing Vite/Worker architecture preserved; any migration needs separate approval                              |

## Final decision

**CONDITIONAL GO — Ready to proceed to Step 4 development on the existing architecture, with the documented release limitations.** All 28 local verification categories and all 42 automated cases pass, and no blocking code defect remains in the tested scope. The application is **not cleared for public production release** until the three live release gates above are verified. Step 4 has not been started.
