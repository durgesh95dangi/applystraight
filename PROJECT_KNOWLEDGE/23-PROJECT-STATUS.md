# Project implementation and release status

## 2 January 2027 · Fixes from Durga's test as a new user

Live 2 January 2027 13:29 UTC, release `20270102132130-b53f98cd4772`. It also holds the SAP career sites, the Rippling API, the 30-day job deletion and the new logo from other chats, joined with release `20270102084825-dd7c2c9c1dbd`. Roles were retagged the same hour (38,858 jobs). Checked on the live site as a visitor. Not checked live: signed-in accounts and a real sign-in code. Open: about 3,900 open jobs with a clear tech title have no enabled role (Business Analyst, IT project managers, SAP and ERP), so they are not shown; Durga has to decide. Not checked: a real LinkedIn example for the homepage (none was found, so the example is one of our own jobs). Playwright: the sign-up, customer, payment and public page tests pass, except 4 in `customer-discovery.spec.ts`. 39 admin and import tests on desktop and `npm run test:runtime` (401 instead of 202) fail the same way on the release that was live before. See the [changelog](28-CHANGELOG.md).

## 30 December 2026 · SAP career sites by domain

Live 2 January 2027 13:29 UTC, release `20270102132130-b53f98cd4772`. See the [changelog](28-CHANGELOG.md).

## 28 December 2026 · Admin forgot password at /forgot

Live 28 December 2026, release `20261228035257-ff7acaeb98b8`. See the [changelog](28-CHANGELOG.md). Checked on the live site as a visitor: `/`, `/explore`, `/pricing`, `/jobs/product-designer`, `/admin/login` and `/forgot` answer 200, and `/forgot` shows the reset form. Not checked live: a real reset email. Failing before and after this change: `tests/customer-discovery.spec.ts` (4 tests) and "Company names are public" in `tests/billing.spec.ts` on mobile.

## 27 December 2026 · Short job page without Premium, all-time job number, new icons

Live 27 December 2026 05:14 UTC, release `20261227050112-b35d21abed02`. See the [changelog](28-CHANGELOG.md). Checked on the live site as a visitor: 13 pages answer 200, job pages are locked without JobPosting data, no sample testimonials, no `/__preview`. Not checked live: signed-in and paying accounts. Server disk after the clean-up: 80% full, see [Deployment](21-DEPLOYMENT-INFRASTRUCTURE.md).

## 26 December 2026 · Job pages and company pages for search engines

Live 26 December 2026, release `20261226141838-41b1ef90f8ea`. Waiting for Durga: Search Console owner access (the Google Indexing API key is not needed any more: job pages carry no JobPosting data). See [Public pages](SEO-PUBLIC-PAGES.md).

## 26 December 2026 · Homepage hero, 7-day free trial without a card, no $1 week

Live 26 December 2026, release `20261226141838-41b1ef90f8ea`. See the [changelog](28-CHANGELOG.md) and [Payments](PAYMENTS-DODO.md). The button text is only true with the trial, so never roll back one without the other.

## 24 December 2026 · One design system for the whole app

Live 24 December 2026, release `20261224072729-13b45eba5447`. See the [changelog](28-CHANGELOG.md) and the [design system](19-DESIGN-SYSTEM.md).

## 23 December 2026 · New design for the pages before sign-in

Live 24 December 2026, release `20261224072729-13b45eba5447`. See the [changelog](28-CHANGELOG.md).

## 23 December 2026 · Fixes from the test of the live site

Live 24 December 2026, release `20261224072729-13b45eba5447`. See the [changelog](28-CHANGELOG.md). Includes the four changes Durga approved the same day: the pricing line, the picked plan kept through sign-up, no postal address on the pricing page, and the cookie question.

## 2 January 2027 · SEO, GEO and AEO plan

Built and tested locally, not live. Waiting for Durga's yes to push and release, and for Search Console and Bing access. See [Public pages](SEO-PUBLIC-PAGES.md).

## 23 December 2026 · SEO gaps and homepage links

Live 23 December 2026 09:29 UTC, release `20261223091858-6570f4d409bb`. See [Public pages](SEO-PUBLIC-PAGES.md).

## 23 December 2026 · Two plans, public role pages, answer pages, 2-day apply rule

Live since 23 December 2026 05:29 UTC, release `20261223051608-28124eb10120`. Premium was $14.99 a month, or $1 for the first week, then $5 a week (changed 26 December, above). See [Public pages](SEO-PUBLIC-PAGES.md) and [Payments](PAYMENTS-DODO.md). Waiting for Durga: a real India checkout of the weekly plan, and Search Console and Bing setup. The "early alerts" and "advanced matching" lines are removed because no code does either. Not built: the monthly hiring reports (they need real January and February data), the Indexing API (needs credentials) and storing where a sign-up came from (needs a migration).

## 22 December 2026 · Board status model; Capgemini provider removed

Built, not committed. Boards show one status: Not verified, Verified, Connected or Disconnected; each method row shows one of the same words (disconnected only when every page fetched in 24 hours failed). The `capgemini` provider is removed from code and blocked by checks. Deleting the Capgemini company's own rows from the local database is waiting for Durga's confirmation. See [Extraction methods](EXTRACTION-METHODS.md#board-and-method-status-22-december-2026).

## 22 December 2026 · HTML page (custom) method and run recipes

Built, not committed. Careers pages that list jobs in their HTML can be added without code (JobPosting data or selectors, robots.txt obeyed, no headless browser). Every method's run logic is written down and shown on /admin/methods. Newest-first custom boards stop paging once they reach jobs already seen. Limits: pages that build their list with JavaScript and have no JobPosting data can't be read; built-in providers still read their whole list.

## 22 December 2026 · JSON API (custom) method

Built, not committed. Any careers page backed by an open JSON API can be added from the admin form without code; Capgemini runs on it through a preset. Next: an "HTML page (custom)" method for pages without an API, and opening SAP SuccessFactors and Oracle Recruiting to any employer. See [Extraction methods](EXTRACTION-METHODS.md).

Snapshot date: 11 December 2026. Git HEAD is unavailable in this checkout; source hashes/timestamps identify inspected files. Existing historical documents contain phase-relative claims and must not override this current inventory.

| Phase                             | Scope / evidence                                                          | Status and remaining work                                                                                                                                                                                                                                                                                                    |
| --------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1                                 | React/Vite, PostgreSQL, ordered migrations; clean install/build evidence  | Implemented and verified locally for recorded commands; hosting unverified                                                                                                                                                                                                                                                   |
| 2                                 | Better Auth and administrator guards; auth/admin suites                   | Implemented with regression coverage; no MFA; production email/secret setup unverified                                                                                                                                                                                                                                       |
| 3                                 | Admin layout, dashboard, navigation                                       | Implemented with browser evidence                                                                                                                                                                                                                                                                                            |
| 4                                 | Companies and schedule-aware writes                                       | Implemented and locally verified; anonymous active-company public-profile contract reviewed, company suite 10 passed across desktop/mobile                                                                                                                                                                                   |
| 5–6                               | ATS config/Greenhouse extraction                                          | Implemented; historical live company verification retained; no new live claim                                                                                                                                                                                                                                                |
| 7                                 | Deterministic normalization/versioned rules                               | Implemented and covered by dedicated tests                                                                                                                                                                                                                                                                                   |
| 8                                 | Storage, identity, child relations and deduplication                      | Implemented; schema introspected and historical ingestion tests preserved                                                                                                                                                                                                                                                    |
| 9                                 | Management, effective overrides, publication and duplicate review         | Implemented with local regression coverage                                                                                                                                                                                                                                                                                   |
| 10                                | Lever Global/EU and Ashby                                                 | Implemented; historical source verification, controlled provider tests                                                                                                                                                                                                                                                       |
| 11                                | Persistent pg-boss queue, Node worker/scheduler and lifecycle             | Implemented locally; production host reliability/capacity unverified                                                                                                                                                                                                                                                         |
| 12                                | CSV import, monitoring, in-app alerts, users/audit/settings               | Implemented locally; external alert delivery not configured                                                                                                                                                                                                                                                                  |
| Additional job-intelligence phase | Taxonomy, aliases, relationships, skills, rules, classification/backfills | Implemented; shares number 13 in earlier admin material, distinct from customer Step 13                                                                                                                                                                                                                                      |
| Customer 13                       | Auth, six-step onboarding, profiles/preferences and shell                 | Implemented with dedicated local evidence                                                                                                                                                                                                                                                                                    |
| 14                                | Search, facets, filters, recommendations, responsive discovery layout     | Implemented; Explore uses live facets, filters, recommendations and pagination with one full-width job row per result at all screen sizes; UI uses the shared Satoshi font (Fontshare CDN) and type scale tokens                                                                                                                                                 |
| 15                                | Job/company details, saved jobs, reports, click events and SEO            | Implemented and verified locally (`verify-step15-completion.mjs` `1k–100k`, Worker runtime, Node runtime, desktop+mobile E2E); no real beta participation claimed                                                                                                                                                            |
| 16                                | Final QA and production preparation                                       | Standalone Node frontend/API (`npm start`) and core PostgreSQL path locally verified (17 runtime checks, `34` sync checks, `20` customer+project E2E resolving `QA-003`, `249` non-customer regression specs with `9` expected skips, `0` failures). Docker/CI/backups/restore/production launch remain absent or unverified |
| 17                                | Centralized knowledge and handover                                        | This documentation task; final validation report establishes its scope                                                                                                                                                                                                                                                       |

## 14 December 2026 · 100 remote companies and new ATS methods

Workday, Rippling, Gem and Greenhouse EU methods are built and checked locally (not deployed). 80 of the 100 companies from the Notion plan are ready to import from `outputs/remote-100/remote-100-import.csv`, then set to once a day with `outputs/remote-100/remote-100-daily-schedule.sql`. 20 need methods not built yet (iCIMS, Phenom, Manatal, general Oracle, HTML career pages) or have no usable board; see `outputs/remote-100/remote-100-skipped.csv`.

Update 22 December 2026: a live run of the app's own fetcher showed Rippling (Cloudflare challenge) and most Cloudflare-fronted Workday tenants (429) block it, including 6 of the 7 Workday boards and the Rippling board in the remote-100 import. Gem and non-Cloudflare Workday (Salesforce wd12) work. Status of the Rippling method: implemented but not working against live boards from a server client. See the 22 December changelog entry and `outputs/ats-live-check/`.

Update 30 December 2026: the Rippling method now reads `api.rippling.com` and works from the app's fetcher on this PC (Root 13 jobs, Rippling 425). Not committed or deployed; not yet checked from the live server.

## Known issues and debt

See [QA-REPORTS/KNOWN-ISSUES.md](QA-REPORTS/KNOWN-ISSUES.md) for exact evidence and safe next steps. Important boundaries: process-local discovery caching is not a distributed invalidation system; backup/restore cannot be operated from a nonexistent script; no public production origin is established; missing Git history limits historical rationale/version references.

The knowledge-base work documented the inspected implementation and QA evidence. The local PostgreSQL independence task separately removed unused provider configuration, relocated active migrations, added an independence check and preserved the existing local database. It did not migrate a remote service or deploy infrastructure.

## Local PostgreSQL independence — 9 December 2026

Application code already used Better Auth, direct `pg` queries and Node workers rather than Supabase APIs. Removed unused `VITE_SUPABASE_URL`/publishable-key entries, archived the legacy provider-specific profile migration, relocated all active SQL migrations to `database/migrations`, and updated migration/test readers. Persistent PostgreSQL data and generated local keys remain in the same user-local directory. `npm run db:check` verifies source independence and SHA-256 integrity for all relocated SQL. See [migration report](POSTGRESQL-INDEPENDENCE.md).

The preservation run compares current table row counts to the pre-change inventory and creates a private `pg_dump -Fc` archive validated by `pg_restore --list`. Browser regression and package checks are recorded in the report when each command completes.

## Standalone hosting and company access review — 9 December 2026

`npm start` now serves built frontend assets (with static security headers) and backend APIs on one Node server. The database remains core PostgreSQL with existing migrations, functions, RLS and pg-boss queues. Added unified `postgresUrlConfiguration` (`_FILE` support across web, migration, provisioning, worker, scheduler, health, seeding and admin-role CLIs), fixed `QA-003` mobile guest search race (`src/customer/ExplorePage.tsx`), `saved_jobs` least-privilege `ON CONFLICT DO NOTHING` (`server/customer/saved-jobs.ts`), and deterministic `pg-boss` crash recovery supervision (`scripts/verify-sync-edges.mjs`). Runtime verification passes (`17` checks including Step 15 SEO/saved/reports and `_FILE` secrets), sync passes (`34` checks), Customer + Project E2E passes (`20` checks), non-customer Playwright regressions pass (`249` passed, `9` skips, `0` failures), dependency/SQL independence and lint pass. See [Phase 15 QA](QA-REPORTS/QA_REPORT_PHASE_15.md) and [single-server runbook](STANDALONE-POSTGRESQL.md). No persistent development data was reset and no remote service or deployment was changed.

## Administrator to customer role matching — 9 December 2026

Admin role aliases/rules already write stable standardized role IDs that customer onboarding uses. The gap was existing jobs retaining the old classification version after admin configuration changed. `createClassificationWorker` now sweeps active jobs with missing/stale classifications in bounded batches, coordinated with `FOR UPDATE SKIP LOCKED`; it discovers per configuration version and resumes from remaining stale jobs after process restart. Customer matching reads the resulting job role mappings. Admin UI feedback now explains background processing. Published and customer-eligible checks remain required. An isolated integration check creates an unclassified job, configures an admin alias, verifies reclassification, publishes it, and confirms the customer matching service returns it for the selected role. See [role matching QA](QA-REPORTS/QA_REPORT_ADMIN_CUSTOMER_ROLE_MATCHING.md).

The local admin taxonomy now has a configured `UI/UX Designer` role with four additional title aliases and an enabled title classification rule. Fifty existing active title candidates were reprocessed: 33 assigned to UI/UX Designer, 15 left unclassified for review, and 2 assigned to other roles. All 50 remain draft and customer-ineligible pending administrator publication.

Jobs opens one searchable feed at /explore. The default feed places up to eight personalized matches first and deduplicates cards by job ID. /home redirects to the feed and preserves search parameters. Profile is under Account. Text inputs, textareas and select fields use the shared white field surface.

## 10 December 2026 · Customer job card density

Customer job listing cards now use a single full-width column in Explore, recommendations and related-job lists. The title appears above the company name. Location, posting/discovery time and employment type remain as key facts. Salary was later removed from listing cards in the Explore listing update below. Extra tags, match badges and descriptions were removed; mobile action buttons stack at full width and the gap before the actions was reduced.

## 10 December 2026 · Admin job count investigation

Confirmed the admin list has no 20-row cap (default page size 25; supported sizes 10/25/50/100). PostgreSQL and the public jobs API each returned 20. In the last 15 minutes, 102 of 106 sync runs completed, but the 3,162 observed source rows produced zero new/updated jobs and 3,161 admission-policy exclusions (posting-date window or enabled-role classification). The two import-enabled roles remain UI/UX Designer and Product Designer. There are 6,405 enabled company schedules. Local worker health was healthy (one active worker, zero expired attempts). Twenty older/manual-sync tasks were retrying at attempt 3 due NOT_FOUND (15), TIMEOUT (3), or RESPONSE_TOO_LARGE (2); scheduled syncs continued. See [troubleshooting](25-TROUBLESHOOTING.md).

## 10 December 2026 · Full ATS sweep in progress

Queued every eligible board through the existing durable sync repository: 6,367 connected boards across 6,365 active companies with enabled schedules. Twenty already-active tasks were reused; 6,347 additional board tasks were queued, with zero enqueue errors. The worker processes up to the configured global concurrency of three and keeps the fixed 9 AM Asia/Kolkata admission window plus the enabled UI/UX Designer and Product Designer roles. In the first five minutes, 75 recent sync runs completed, 3 were running and 6,310 were in backlog; worker health reported zero expired attempts. That initial batch interval created/updated zero jobs. This sweep is still running; do not report it complete until the queue drains and final import/exclusion totals are captured.

Follow-up after one more minute: 186 sync runs completed in the preceding 10 minutes, one was running, 6,226 were in backlog and 19 were retrying. Worker health remained healthy with zero expired attempts. The jobs table still had 20 eligible records; the completed syncs in that interval had not produced new or updated records. The bulk sweep remains in progress.

Latest sweep snapshot: 6,526 sync runs were started within 45 minutes; 965 completed, 6 were partial and none failed. They observed 18,963 source rows: 0 new jobs, 0 updated jobs, 2 unchanged, 18,961 admission exclusions and 8 role-review exclusions. The queue had 5,553 pending, 12 retrying and 2 running. The database still had 20 customer-eligible jobs. Admission exclusions are not currently persisted with separate date-versus-role reason totals; avoid claiming all were date exclusions. The worker remained healthy with zero expired attempts. Continue monitoring until all eligible boards have a terminal sync result, then record final totals.

## ATS import window · 9 December 2026

Scheduled and administrator imports admit unseen board identities only with a source publication timestamp in the last 24 hours. Existing identities continue through update and reopening checks. PostgreSQL ingestion, prior-record preservation, controlled synchronization and the Workers runtime were verified in isolated environments. The controlled synchronization harness passed 34 checks. The combined desktop ingestion, provider and synchronization run passed 34 of 35 tests. One Lever admin browser test timed out locating the ATS board filter after import. The local restart was verified on 10 December, as recorded below.
The Lever admin browser test passed on its isolated rerun.

## 10 December 2026 · Role-based ATS imports

Verified on local PostgreSQL that UI/UX Designer and Product Designer are the only import-enabled roles. Both the API and worker processes started after the implementation changed. The API health endpoint returned OK and worker health reported one active worker and zero expired attempts. TypeScript passed, all 19 desktop ingestion tests passed, and the controlled synchronization verifier passed 35 checks.

## Career source setup, 10 December 2026

Eight researched employer sources are configured locally. Twelve requested employer-wide integrations remain unverified or unsupported, including the broader Accenture search. The local API returned HTTP 200 and worker health passed. Both were running before the Oracle adapter was added. Reloading that adapter in the long-running services remains pending. [20-employer source and coverage report](QA-REPORTS/SERVICE-EMPLOYER-CAREER-SOURCES.md).

## 10 December 2026 · Fixed daily job window

Admission, customer discovery, and cleanup now share a fixed daily cycle. At 9 AM Asia/Kolkata, cleanup removes jobs first seen before that cutoff. This explains the reported count decreasing from around 900 to 16 after the daily reset.

## 10 December 2026 · Capgemini India and US country feeds

Implemented country-specific Capgemini Careers support for India (`in-en`) and the US (`us-en`). The pages have distinct official URL paths but use the same public JSON API. Live API checks returned 930 India and 599 US results; 20 desktop ATS/extraction tests and TypeScript passed. Additive PostgreSQL migrations for both routes are applied locally. The existing Capgemini company has SuccessFactors and Workable boards; neither country-feed board is currently saved. Posting date remains unavailable from this feed, so unseen records will be excluded under the existing 24-hour rule until a trustworthy date is exposed.

## 10 December 2026 · Rule-based automatic publication

Changed the local global synchronization publication policy from `draft` to `auto` through the synchronization settings repository. Verified global version 7 and that the Ashby and Greenhouse boards on the inspected records inherit the global policy. Automatic publication is already implemented after sync reconciliation and applies to newly created jobs only when they remain active, publication-valid, unblocked, not duplicate-suppressed, and not administrator-edited. The initial policy change did not retroactively promote existing drafts. In the follow-up, all 20 active Product Designer jobs passed the enabled-role and publication checks and were published through the normal audited management path. All 20 are now customer-eligible; `GET /api/jobs` returned HTTP 200 with 20 jobs. Worker health reported one active worker and zero expired attempts. The current local database has zero customer profiles, so personalized `For You` results for a particular account cannot be verified in this database.

## 10 December 2026 · Top 100 company plan intake

Completed the user-authorized import of all 100 companies in the supplied Top 100 tech hiring plan. The batch processed 100/100 rows with no row failures: 39 company records created, 61 reused without overwriting existing company fields, 29 ATS boards created, and 54 boards reused. The 83 boards correspond to supported plan sources after preserving five existing board-owner relationships. Seventeen company-only records remain: 12 provider gaps (Workday 7, Eightfold 2, Amazon API 1, Google Careers API 1, Kraken 1) and five board-ownership conflicts (Waymo, Reddit, Notion, Intercom, Lambda). Of the 83 boards, 81 currently verify connected; Palantir/Lever and Saronic/Ashby have `RESPONSE_TOO_LARGE` and remain in retry. There are 97 enabled schedules among these companies. No post-import sync run had started at the evidence snapshot, so the plan's reported job counts have not been fetched locally. See [Top 100 intake QA](QA-REPORTS/TOP-100-TECH-HIRING-IMPORT.md).

## Company registry sorting and counts — 10 December 2026

Added fixed-window “Jobs found (24h)” and total tracked ATS job counts to the admin company list, along with name and count-based ascending/descending sorts. Counts use non-manual jobs and the existing 09:00 Asia/Kolkata daily cutoff. The company browser/API regression suite passed 10 tests across desktop and mobile. `npm run build` passed.

## ATS response sizing and selective detail reads

Lever connection checks validate one page of up to 50 records. Extraction requests 50 records per page and continues within its existing time and byte budgets. Greenhouse scheduled sync and direct imports read a lightweight list and fetch full details for tracked jobs and new jobs inside the fixed 09:00 IST window. Ashby continues to use its publication date with the shared admission policy. Bluelight returned HTTP 200 with 50 records in the connection check. A full extraction returned 1,100 records before the 60-second deadline and was marked partial. HP returned and accounted for 26 lightweight records in one request during a live read without tracked IDs or in-window postings.

Verification passed for the build, typecheck, and controlled worker suite. Across the desktop regression run and provider rerun, all 52 ATS, extraction, ingestion, and provider cases passed. Six focused mobile cases passed. The two affected diagrams were rendered and their source hashes updated.

## 10 December 2026 · Admin and customer design refresh

Refined shared colors, page headings, cards and table labels across admin and customer. The dashboard uses responsive metrics and a clearer active navigation state. Customer discovery groups search and filters in one panel, with compact job cards and result counts beside the listings. The ATS form uses the shared disclosure control for manual setup.

The shared UI and token audits passed. Browser checks covered the design reference, admin contrast, ATS configuration, guest discovery, and dashboard fit. Dashboard verification covered 320, 390, 768, 1280, 1440 and 1920 pixel widths. Guest discovery passed on desktop and mobile.

## Customer job cards and responsive details sheet

Customer job cards now open their existing public job detail in an overlay. The title and View details both open it without navigating away from the listing. Direct job URLs continue to render full pages and retain the existing metadata path.

The build and design audits passed. All four customer completion cases passed across the desktop and mobile regression runs. Live checks covered 320, 390, 768, 1024 and 1440 px, plus focus return, full-page navigation and the fixed Apply action while scrolling the sheet.

## 11 December 2026 · Satoshi typography

Satoshi replaces Syne as the only sans family, loaded from the Fontshare CDN, with a token-based type scale (see 19-DESIGN-SYSTEM.md). Implemented but unverified in a browser.

## 11 December 2026 · Full-width customer job rows and shared Syne font

Explore now renders personalized matches and remaining search results using the same full-width one-job-per-row layout on desktop, tablet and mobile. The shared sans/serif theme uses Syne from Google Fonts; monospaced values retain a system monospace stack. The admin sidebar navigation scrollbar indicator is hidden while its existing scrolling remains available.

## 11 December 2026 · Administrator run-now actions

Added a play action on active company rows to queue that company’s enabled, connected ATS boards. Each provider on the dashboard ATS list has a play action that queues all enabled, connected boards for that provider across active companies. Provider-wide requests are rate-limited to one per administrator/provider per minute; the existing worker queue and concurrency process the jobs in the background. The company row and ATS buttons report queue counts or request errors. The production build passed and all 57 knowledge-base diagrams rendered successfully. No sync run was initiated as part of the UI change.

## 11 December 2026 · Customer account and filter alignment

Added a visible chevron beside the signed-in customer name to make the existing account dropdown discoverable. Explore quick-filter pills now use the same 44px height as workplace and More filters, retaining their pill and rectangular shapes. TypeScript and the production build passed; browser QA was not performed.

## 11 December 2026 · Consistent Explore control radius

Applied the shared medium corner radius to Explore quick-filter buttons, matching the workplace and More dropdown triggers. TypeScript and the production build passed; browser QA was not performed.

## 11 December 2026 · Compact cascading Explore filters

Replaced desktop quick-filter chips and the large filter grid with a compact Filter menu, category submenus and searchable long option lists. Kept sorting in its own dropdown. The mobile filter sheet now uses compact multi-select dropdowns for facet groups, with search for large lists and existing apply/reset behavior. Filter selections still update the URL-backed search. TypeScript and production build passed; desktop menu and a searchable submenu were visually checked in the local app. Mobile visual QA and automated browser tests were not performed.

## 11 December 2026 · Explore listing details and header alignment

The desktop Explore heading and its subtitle now share a row with Filter and Sort. Chromium verified one desktop row at 1024 and 1440 px, a stacked layout at 320, 390 and 768 px, and no horizontal overflow at those widths. For a job with published pay, the salary appeared in job details and was absent from its listing card. The minimum salary submenu opened. The production build passed.

## 11 December 2026 · Customer search and filter controls

Added a responsive job-search field to the customer header, routed into existing URL-backed Explore search. Removed Jobs and Companies links from desktop, mobile, and account navigation; their routes remain reachable through job and company links. Workplace and advanced filters now use matching popover surfaces on desktop. Job rows place View details and Apply beside the title, followed by company identity and the existing available metadata. The production build passed; browser QA was not performed.

## 11 December 2026 · Header-only search and admin identity

Moved customer autocomplete and debounced live search into the narrower shared header field, removed the duplicate Explore search bar and separate search submit icon, and retained existing URL-backed filtering. Removed the repeated account identity/menu from the administrator sidebar and mobile drawer; the persistent admin header still provides account details and sign-out. The production build passed; browser QA was not performed.

## 11 December 2026 · Explore filter canvas

Removed the white card, border and shadow surrounding the Explore heading and quick filters. The controls now sit directly on the existing light page background; their search, shortcut and dropdown behavior is unchanged. The production build passed; browser QA was not performed.

## 11 December 2026 · Responsive job cards and Explore controls

The logo sits beside the job title and company name. Location appears with employment and workplace tags. View details and Apply are at the top right on wide cards and below the excerpt on narrow cards. Filter and the desktop sort dropdown share a white field surface, control height, radius and text size. Both use shadow-free triggers. The sort dropdown exposes its name to screen readers and displays the selected order. The production build passed. Local Chromium checks covered 320, 390, 768 and 1440 px, mobile job details, matching toolbar styles, the desktop Filter menu, a sort change and the mobile filter sheet.

## 11 December 2026 — ATS posting dates

Before 09:00 Asia/Kolkata the eligible posting date is yesterday. From 09:00 it is today. An explicit date qualifies without a time. Timestamped postings use their Indian calendar date. Enabled role matching still applies to new jobs. Known jobs continue through update checks regardless of date. The TypeScript check and 42 desktop Playwright tests across career sources, providers, normalization and ingestion passed.

## 11 December 2026 · Extraction methods and incremental Greenhouse runs

Added method definitions for every provider (`src/shared/extraction-methods.ts`) shown under Fetch Methods → "How each method works" (/admin/methods). Greenhouse, Ashby, Workable and SmartRecruiters are documented; the others are adapter-only. Scheduled Greenhouse syncs now skip tracked active jobs with an unchanged `updated_at` and record an `extraction.incremental` event with counts. Greenhouse embed URLs are accepted directly when adding a board. TypeScript and the admin UI audit (no new violations) passed, and a standalone engine run with mocked responses behaved as expected. New Playwright cases were not run, the production build and browser QA were not performed, and no live sync was started. Open issue: jobs first published between the 21:00 run and midnight IST are never admitted under the current window. See [Extraction methods](EXTRACTION-METHODS.md).

## 11 December 2026 · Job pipeline changes

Job deletion is disabled, admission is by unseen job ID, every listed job is kept in `public.job_listings` with title-only role classification, an Unmatched Titles admin tab exists, and company schedules are adaptive (busy/normal/quiet/dormant) by default. See [JOB-PIPELINE.md](JOB-PIPELINE.md). Not yet run against the live local database; run `npm run db:migrate -- --local` while `npm run dev` is running.
