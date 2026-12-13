# Historical document: docs/QA_REPORT_PHASE_4_6.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](QA_REPORT_PHASE_4_6.md.original.txt).

---

# Steps 4 to 6 QA, security and integration report

**Decision: CONDITIONAL GO for Step 7 — Universal Job Normalization development.** Steps 4–6 pass the local QA gates. Production release remains gated on the hosted checks below. Step 7 was not started.

Date: 30 November 2026, Asia/Kolkata. Scope: Company Management, ATS Configuration, Greenhouse extraction/temporary previews and Steps 1–3 regressions. The actual runtime is React/Vite, React Router, PostgreSQL, Better Auth and a Cloudflare Worker. Next.js server actions and hydration are not present. No framework migration, Step 7 feature, production deployment or hosted database change was performed.

## Executive summary

Company management, provider configuration and the extraction pipeline were inspected and exercised against disposable PostgreSQL clusters. Limited real public ATS requests verified provider contracts and source mapping. Two implementation issues were confirmed and fixed: duplicate source posting IDs could inflate extraction counts and incorrectly produce a complete snapshot; the preview Department select lacked an explicit, stable label association.

The final targeted run passed 11/11 desktop cases. The fresh full regression passed **98/98 executions** (49 desktop, 49 mobile), with **zero failures, skips, flaky cases or retries**, in **265.636 seconds**. TypeScript, formatting/lint, production compilation, Worker runtime checks and Wrangler packaging passed on the changed implementation. The dependency audit reported zero known vulnerabilities.

The available evidence supports proceeding with Step 7 development. Hosted HTTPS callbacks, real mail delivery, deployed database identity/TLS and Worker resource headroom remain release checks. Local performance is not a measurement of Cloudflare billed CPU or isolate peak memory.

## Architecture and testing boundaries

- `server/auth.ts` dispatches protected APIs and documents. `requireAdmin` checks the signed session and current database role, verification, ban, expiry and impersonation state. Mutations require the canonical Origin.
- `src/shared/{companies,ats,extraction}.ts` define shared contracts and validation. Company and board repositories use parameterized SQL, bounded server-side lists and optimistic versions. Database triggers preserve identities, timestamps, administrator attribution and transactional audits.
- The provider registry generates endpoints for four exact HTTPS API hosts. The HTTP client blocks redirects, credentials and partial transfers, bounds time/bytes, and sanitizes provider failures.
- Extraction adapters own provider mapping; the shared engine owns limits, retries, warnings, counts and completeness. Greenhouse is the only extraction adapter. Lever and Ashby connection testing is implemented; their extraction remains deferred.
- Results are request-local on the server. A bounded, allowlisted preview lives in React memory for five minutes. No jobs table, durable raw payload store or replay endpoint exists.
- Historical task/architecture text incorrectly said Step 6 had not started. This report, README, architecture notes and tracker correct that drift. Existing historical QA reports retain their original milestone results.

All test writes used generated identities and synthetic companies in disposable clusters on ports 55434–55436. No writes were made to the normal development database or real accounts. Live verification made seven public GET requests, sent no applications and used no provider credentials. No new package or migration was introduced.

## Phase-wise results

The final suite has 49 unique test scenarios, executed in desktop Chromium and Pixel 7 emulation. These are grouped scenarios containing multiple assertions; they are not a claim that every checklist bullet is an independent test.

| Group                                                                         | Automated executions | Passed | Failed | Skipped/blocked executions |
| ----------------------------------------------------------------------------- | -------------------: | -----: | -----: | -------------------------: |
| Step 4: `companies.spec.ts`                                                   |                   10 |     10 |      0 |                          0 |
| Step 5: ten configuration cases in `ats.spec.ts`                              |                   20 |     20 |      0 |                          0 |
| Step 6: two extraction cases in `ats.spec.ts` and six in `extraction.spec.ts` |                   16 |     16 |      0 |                          0 |
| Cross-phase: five cases in `qa-phase-4-6.spec.ts`                             |                   10 |     10 |      0 |                          0 |
| Steps 1–3: auth, admin, foundation, project and security suites               |                   42 |     42 |      0 |                          0 |
| **Total**                                                                     |               **98** | **98** |  **0** |                      **0** |

Separate checks: five live provider/region connection checks, two live extractions, five synthetic performance sizes, a PostgreSQL/API restart check, Worker runtime integration and deployment dry run. These are not added to the Playwright total. There are no blocked local tests. Untested release/infrastructure requirements and sampled accessibility limits are listed at the end.

No new Step 4 or Step 5 implementation defect was confirmed. Step 6 had two confirmed implementation defects, both resolved (QA46-01/02); one cross-phase documentation issue was also resolved (QA46-03). All three have zero remaining open instances in the tested scope. Test-harness corrections are documented separately below. No required local check remains untested; unmeasured hosted infrastructure and broader device coverage remain explicit limitations rather than passed checks.

## Detailed verification matrix

Evidence abbreviations: **C** = `tests/companies.spec.ts`; **A** = `tests/ats.spec.ts`; **E** = `tests/extraction.spec.ts`; **Q** = `tests/qa-phase-4-6.spec.ts`; **R** = the existing regression suites; **L** = `scripts/qa-ats.mjs --live`; **P** = `scripts/qa-persistence.mjs`. **All matrix rows passed in the stated local/live scope.** The actual observations are listed alongside expected behavior, with reproducible source tests and separate infrastructure limitations.

| ID  | Phase/feature and scenario    | Expected behavior / observed checks                                                                                                                                                                                                                          | Evidence                    |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| C01 | Company schema and migrations | Fresh/forward/replayed migrations preserve authentication records; required fields, immutable creation identity, version/timestamp triggers, restricted grants and RLS hold. SQL definitions/indexes reviewed.                                               | C, A, P, migration files    |
| C02 | Creation and validation       | Required-only and optional fields work; whitespace/Unicode preserved appropriately; missing/overlong/invalid values rejected; unsafe URL schemes/private hosts rejected; creator comes from session.                                                         | C, Q                        |
| C03 | Listing                       | PostgreSQL-backed rows, statuses, fallback initials, actions, details, loading/error/empty states and safe error recovery work. Logos are references; no remote image fetch occurs.                                                                          | C                           |
| C04 | Search/filter/page/sort       | Name/domain/industry search, status/industry/country/career filters, all supported page sizes and sort modes execute server-side. Invalid/repeated parameters rejected; result rows bounded.                                                                 | C, Q                        |
| C05 | Details/editing               | Overview, Jobs, ATS, Sync History, Settings reflect real or explicitly deferred functionality; edit preserves ID/slug/created_at; stale version returns 409; notes stay private.                                                                             | C                           |
| C06 | Activation/deactivation       | Confirmations and persisted status work; boards survive; inactive extraction denied; reactivation restores eligibility and relationship.                                                                                                                     | C, A, Q                     |
| C07 | Duplicate detection           | Website domain normalization prevents duplicate races; same company name on distinct domains is allowed with unique slugs; edit conflicts are actionable.                                                                                                    | C                           |
| C08 | Company security              | Anonymous/customer documents and APIs denied; protected fields, bad origin, SQL-like queries, invalid IDs/body/oversize requests rejected; audit attribution verified.                                                                                       | C, R                        |
| A01 | Company boards schema         | Multiple providers/boards per company; global provider/region/identifier uniqueness; duplicate races fail atomically; FK/identity/grants and migration replay checked.                                                                                       | A                           |
| A02 | Greenhouse detection          | Official legacy/current board hosts and supported job URLs yield validated identifier and generated public endpoint; trailing/query forms handled.                                                                                                           | A, L                        |
| A03 | Lever and regions             | Global/EU hosts and supported posting paths produce matching regional endpoints.                                                                                                                                                                             | A, L                        |
| A04 | Ashby detection               | Official board/job URLs recognized; identifiers and generated endpoint match.                                                                                                                                                                                | A, L                        |
| A05 | Manual configuration          | Explicit provider/identifier/region supported; arbitrary URLs/providers/paths and misleading hostnames do not generate guessed destinations.                                                                                                                 | A                           |
| A06 | Connection testing            | Valid/empty, denied/missing/rate-limited/server-error, JSON/shape/type/size/network/timeout/redirect failures distinguished; safe errors and timestamps/counts returned.                                                                                     | A, E, L                     |
| A07 | Board editing/status          | Identity edits invalidate verification; failed and untested drafts persist; stale tests cannot verify edited boards; enabled state independent of connection status. Signed receipts bind actor/config/expiry.                                               | A, Q                        |
| A08 | Global integrations           | Real DB summaries/provider counts, search, filters, pagination, company navigation, status dialogs and individual tests work.                                                                                                                                | A, Q                        |
| A09 | SSRF protection               | Exact HTTPS allowlist, generated endpoints, validated identifiers, no redirects, no credentials, bounded streaming, durable rate limits and concurrency leases prevent arbitrary server fetches.                                                             | A, E, Q                     |
| E01 | Shared adapter architecture   | Registry and HTTP client reused; provider envelope/mapping isolated; shared engine accepts an adapter without provider-specific service branches.                                                                                                            | E, source review            |
| E02 | Greenhouse API                | One list GET with `content=true`; public auth-free contract; complete valid/empty snapshots; no per-job fetch loop.                                                                                                                                          | E, L                        |
| E03 | Field mapping                 | IDs consistently strings; company/board context, source IDs/title/location/content/metadata/language/links retained; optional unsupported fields remain null; raw source stays private.                                                                      | E, L                        |
| E04 | Timestamp accuracy            | Offset dates normalized to UTC; invalid dates rejected; missing first publication stays null; update/extraction timestamps never substituted as publication.                                                                                                 | E, L                        |
| E05 | Response validation           | Invalid records skipped; optional errors warned; total mismatch/next markers/record cap marked incomplete; broken JSON/partial HTTP transfers failed; duplicate IDs skipped and warned.                                                                      | E                           |
| E06 | Partial/failed outcomes       | Valid zero jobs succeeds; failures never become successful empties; counts reconcile; complete flag false for malformed, duplicate or bounded incomplete data.                                                                                               | E                           |
| E07 | Eligibility                   | Current admin, active company, enabled verified board, supported provider and expected version required. Rechecks after I/O reject deactivation, configuration changes and role/session revocation.                                                          | A, Q                        |
| E08 | Temporary preview             | Company/global Fetch Jobs, summary/details/search/department filter, bounded rows, safe links, five-minute expiry and dismissal work; reload clears result; no jobs table.                                                                                   | A, Q                        |
| E09 | HTML/XSS                      | Script/style/event/iframe/encoded content reduced to text; raw HTML never projected; unsafe source URLs become null. React renders text nodes, not source HTML.                                                                                              | E, Q, R, source review      |
| E10 | Concurrency/performance       | One board lease, two extraction slots, independent connection slots, per-admin/global counters, cooldown and error release tested; large fixtures measured separately.                                                                                       | A, E, Q, performance script |
| I01 | Complete workflow             | Admin UI login → company creation → PostgreSQL check → detected/tested/saved board → global list → extraction → details/search → reload/dashboard; no permanent jobs or fabricated counts.                                                                   | Q                           |
| I02 | Failure recovery              | Not-found board saves failed status; extraction blocked; corrected config resets to untested then verifies; disabled/inactive states block; restoration succeeds.                                                                                            | Q                           |
| I03 | Multiple providers            | One company holds Greenhouse, Lever and Ashby; global/EU tested; duplicate identity prevented; unfinished provider extraction unavailable.                                                                                                                   | A                           |
| I04 | Dashboard                     | Actual company/board counts match DB; successful temporary extraction changes only activity, leaving company/board summaries unchanged; job metrics remain unavailable.                                                                                      | C, A, Q                     |
| I05 | Authorization/regression      | Customer/anonymous privileged calls denied; origin/role escalation/session expiry/revocation/ban/password/profile isolation and existing navigation remain covered.                                                                                          | R, C, A, Q                  |
| I06 | Responsive/accessibility      | Company list/details/edit and global integrations at 1920/1440/1280/1024/768/390 (+320 where existing); board form and preview at six requested widths. Dialog bounds, page overflow, keyboard dismissal/focus, named controls and sampled contrast checked. | C, A, Q, R                  |

The extraction route is addressed by board ID; there is no client-supplied company ID to mismatch. The company relationship comes from the saved board join, is immutable through the API/database trigger, and is re-read with company status after I/O. Application administrators have global company access rather than tenant-specific permissions.

## Bug report

### QA46-01 — P1: duplicate IDs could claim a complete source snapshot — fixed

Reproduce using a list containing `{id:1,title:"First"}` and `{id:"1",title:"Duplicate"}`. Before the fix the engine returned `success`, extracted 2, skipped 0, `snapshot_complete:true`. That inflated unique posting counts and was an unsafe foundation for later snapshot-based processing. The engine validated individual records without checking identifiers across the response.

`server/ats/extraction/engine.ts` now tracks normalized IDs in a Set, retains the first valid posting, skips repeats and records a warning. The same probe now returns `partial`, extracted 1, skipped 1, `snapshot_complete:false`, exit 0. The regression in `tests/extraction.spec.ts` also mixes numeric/string IDs and verifies counts and retained ordering. This is source-response validation, not permanent-job deduplication or Step 7 implementation.

### QA46-02 — P2: preview Department select had an unstable label — fixed

The baseline existing browser test timed out selecting `getByLabel("Department", {exact:true})`. Its wrapping label included select option text. `src/admin/ats/ExtractionDialog.tsx` now uses a unique React ID and a separate explicit label; `src/admin/ats/ats.css` preserves the form layout. The existing assertion was retained. Targeted workflow screenshots and the final regression verify the correction.

### QA46-03 — P3: milestone documentation lagged implementation — fixed

README, architecture and tracker described Step 6 as not started despite a working extractor, migration and preview UI. They now describe implemented temporary extraction and link to this report. Historical milestone reports remain historical.

Two new-test harness problems were corrected during test development: matching a required website field as though its label omitted the asterisk, and treating the login page's deliberate signed-out `/api/admin/session` 401 as an unexpected console error. The console exclusion is restricted to that exact endpoint before successful sign-in; other console errors and all uncaught page errors still fail the workflow. No existing assertion or security validation was removed to obtain a pass.

## Live ATS verification

Executed 30 November 2026 at 05:37:12–05:37:22 IST. Aggregate evidence: `.local-checks/phase-4-6/ats-live.json`. Command: `node --experimental-strip-types scripts/qa-ats.mjs --live`, exit 0. Responses were compared in memory and discarded; no job descriptions or raw payloads were saved.

| Provider / board / region        | Endpoint                                                     | HTTP | Connected/count | Connection ms | Extraction                                                                                     |
| -------------------------------- | ------------------------------------------------------------ | ---: | --------------- | ------------: | ---------------------------------------------------------------------------------------------- |
| Greenhouse / greenhouse / global | `https://boards-api.greenhouse.io/v1/boards/greenhouse/jobs` |  200 | yes / 23        |           705 | 23 received/extracted, 0 skipped/warnings, complete; 620 ms; 23 preview rows / 168,454 bytes   |
| Greenhouse / tailscale / global  | `https://boards-api.greenhouse.io/v1/boards/tailscale/jobs`  |  200 | yes / 87        |           383 | 87 received/extracted, 0 skipped/warnings, complete; 1,433 ms; 62 preview rows / 517,580 bytes |
| Lever / leverdemo / global       | `https://api.lever.co/v0/postings/leverdemo?mode=json`       |  200 | yes / 10        |         2,551 | Out of scope                                                                                   |
| Lever / leverdemo / EU           | `https://api.eu.lever.co/v0/postings/leverdemo?mode=json`    |  200 | yes / 324       |         1,948 | Out of scope                                                                                   |
| Ashby / Ashby / global           | `https://api.ashbyhq.com/posting-api/job-board/Ashby`        |  200 | yes / 79        |         3,386 | Out of scope                                                                                   |

Greenhouse extraction uses the same list endpoint with `?content=true`. Every one of the 110 mapped live postings was compared with that exact source response for IDs, title, raw location, original HTML, departments, offices, metadata, source links, source timestamps and relationship IDs. All 110 supplied descriptions and first-publication values. Missing optional cases are exercised with controlled fixtures, rather than pretending these live boards demonstrate absence. Counts are request-time observations, not platform job metrics. Source/application links were validated and compared; no applications were submitted.

Official contracts rechecked during this audit:

- [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html#list-jobs): public list GET, content/departments/offices and reported total. No list pagination parameter is documented. `first_published` is illustrated on the detail contract and was also supplied by both tested list responses; it remains optional. Update time is kept separate.
- [Lever public Postings API](https://github.com/lever/postings-api): HTTPS global/EU hosts and JSON mode. Lever documents skip/limit for lists; future extraction must handle its own completeness contract.
- [Ashby Job Postings API](https://developers.ashbyhq.com/docs/public-job-posting-api): public job-board endpoint and jobs envelope. Ashby data is connection-tested only in the current product.

## Security assessment

| Boundary                     | Verification and outcome                                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Authentication/authorization | Current DB-backed guards on documents/APIs and rechecks after provider I/O; ordinary users/anonymous callers cannot read notes or previews, change companies/boards or test/extract. |
| Privilege escalation         | Public role input, plugin administration, mass-assigned creator/verification/endpoints and restricted database role operations rejected; role changes revoke sessions.               |
| Origin/CSRF                  | Canonical Origin required for mutations; no weakening of Better Auth origin/CSRF checks.                                                                                             |
| SSRF                         | Server-generated allowlisted HTTPS hosts; direct hostile destination probes never call injected fetch; identifiers disallow path/query injection; redirect bodies not followed.      |
| SQL injection                | Parameterized values, validated sort/filter keys, bounded page sizes; SQL-like search returns matching data only, not expanded access.                                               |
| XSS                          | External HTML and metadata never enter HTML rendering; allowlisted text projection, HTTP(S) source URL checks and opener-isolated external anchors.                                  |
| Input/response bounds        | JSON request ceiling; provider decoded byte/time bounds, type/envelope/row/date checks, duplicate IDs and incomplete totals handled explicitly.                                      |
| Rate/concurrency             | PostgreSQL counters and transaction-scoped advisory leases across repository instances; one extraction per board, two globally; error/rollback releases checked.                     |
| Temporary data               | No durable jobs/cache/replay endpoint. Preview rows/bytes/descriptions bounded, expiry/dismiss/page exit clear state, all private responses no-store.                                |
| Sensitive exposure           | Generic DB/provider errors; no stack/connection string/raw HTML/raw source data in preview or audit; browser bundle canary checks protect server secrets.                            |

This is a scoped application security audit with controlled malicious inputs, not an independent penetration test or infrastructure certification. Runtime audit history remains insert-only; the dashboard uses the existing restricted recent-extractions function. No live adversarial traffic was sent to provider infrastructure.

## Performance

Command: `node --experimental-strip-types --expose-gc scripts/qa-ats.mjs`, exit 0. Node v24.19.0 on the local Windows machine. Five single synthetic runs; no percentile or steady-state claim. Independent JSON parse/mapping timings are separate probe passes and should not be added to engine elapsed time. Memory deltas include benchmark allocations and GC effects; they are not peak isolate memory.

| Source jobs | JSON bytes | Parse ms | Mapping ms | Engine elapsed ms | Result / extracted / skipped       | Preview bytes | Requests | Heap delta bytes / RSS delta bytes |
| ----------: | ---------: | -------: | ---------: | ----------------: | ---------------------------------- | ------------: | -------: | ---------------------------------- |
|         100 |    110,513 |     0.19 |       7.87 |             82.60 | success / 100 / 0                  |       120,293 |        1 | 4,631,504 / 8,380,416              |
|         500 |    553,313 |     1.26 |      23.49 |             21.28 | success / 500 / 0                  |       120,293 |        1 | 8,727,424 / 9,728,000              |
|       1,000 |  1,106,815 |     1.55 |      26.89 |             38.61 | success / 1,000 / 0                |       120,295 |        1 | 16,845,760 / 16,379,904            |
|       5,000 |  5,542,815 |     9.22 |     202.61 |            177.93 | success / 5,000 / 0                |       120,296 |        1 | 44,439,592 / 71,204,864            |
|      10,001 | 11,088,928 |    18.15 |     313.60 |             22.68 | failed / 0 / 0; RESPONSE_TOO_LARGE |           628 |        1 | 30,230,952 / 100,167,680           |

All successful performance previews contained 100 rows. A separate small-record 10,001-row fixture fits below the byte ceiling and proves the 10,000-record processing cap returns partial, skips one and sets completeness false. The oversized benchmark deliberately prepares/parses/maps input in the harness before testing the HTTP ceiling; its harness memory deltas do not mean production maps the rejected payload.

The full UI workflow attaches actual HTTP wall times for company listing, search and pagination as `company-api-timings` in the JSON test report. Desktop measured **13.40 ms** for listing (10 rows), **17.74 ms** for search (1 row), and **18.36 ms** for page 2 (10 rows). Mobile measured **11.78 / 16.50 / 13.18 ms** respectively, with the same row counts. These are single HTTP wall-time samples against a small disposable registry, not a production load test. Raw measurements are retained in `summary.json` and test attachments. Live connection/extraction durations appear above. Preview byte counts include the whole JSON response; production limits rows to a shared 512 KiB row budget plus summary, and descriptions to 8,000 characters. Full in-memory mapping retains original descriptions before this explicitly flagged projection.

## Technical verification and evidence

| Command/check                                                    | Exit/result                                                                                                                                                  | Evidence                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| Initial `npm test`                                               | Failed baseline; one failed test recorded in last-run state                                                                                                  | `baseline-last-run.json`, `baseline-preview-error.md`   |
| Duplicate-ID probe before fix                                    | 1; incorrectly complete, extracted 2/skipped 0                                                                                                               | Reproduction above and regression                       |
| Same probe after fix                                             | 0; partial, extracted 1/skipped 1                                                                                                                            | Regression and tool output                              |
| Targeted initial extension                                       | 1; 9 passed / 1 new-test selector failure                                                                                                                    | `targeted.json`, `targeted.log`                         |
| Targeted workflow correction                                     | 1; 4 passed / 1 expected-login-console assertion failure                                                                                                     | `targeted-fixed.json`, `targeted-fixed.log`             |
| Final targeted extraction/integration                            | 0; 11/11 passed, 21.4 s                                                                                                                                      | `targeted-final.json`, `targeted-final.log`             |
| Final `npx playwright test --reporter=json`                      | 0; 98 passed, 0 failed/skipped/flaky/retried; 265.636 s                                                                                                      | `final-results.json`, `final-suite.log`, `summary.json` |
| `node --experimental-strip-types scripts/qa-persistence.mjs`     | 0; actual DB restart, company/board/session preserved; migration replay twice preserves user/profile/session counts                                          | `persistence.json`                                      |
| `node --experimental-strip-types scripts/qa-ats.mjs --live`      | 0; all five connections/two extractions passed                                                                                                               | `ats-live.json`                                         |
| `node --experimental-strip-types --expose-gc scripts/qa-ats.mjs` | 0; all five size assertions passed                                                                                                                           | `performance.json`, `performance.log`                   |
| `npm run typecheck`                                              | 0                                                                                                                                                            | `typecheck.log`                                         |
| `npm run lint`                                                   | 0; TypeScript unused checks + Prettier                                                                                                                       | `lint.log`                                              |
| `npm run test:worker`                                            | 0; production build + emitted Worker on isolated real PostgreSQL; mocked email/ATS, HTTPS cookies, guards, company/board/extraction/dashboard and revocation | `worker.log`                                            |
| `npm run deploy:check`                                           | 0; production build + Wrangler dry run; no deployment                                                                                                        | `deploy-check.log`                                      |
| `npm audit --json`                                               | 0; zero reported vulnerabilities                                                                                                                             | `audit.json`                                            |

Evidence filenames above are under `.local-checks/phase-4-6/` and ignored by Git. Playwright screenshots live under `test-results/`; these generated outputs are overwritten by subsequent runs. Desktop/mobile six-width form and preview screenshots were produced, with desktop form/mobile preview samples visually inspected. Automated checks cover overflow, dialog bounds and keyboard behavior. No full screen-reader audit or physical-device test was performed.

## Changes and remaining limitations

Created: `docs/QA_REPORT_PHASE_4_6.md`, `CHANGELOG.md`, `tests/qa-phase-4-6.spec.ts`, `scripts/qa-ats.mjs`, `scripts/qa-persistence.mjs`.

Modified: `server/ats/extraction/engine.ts`, `src/admin/ats/{ExtractionDialog.tsx,ats.css}`, `tests/{extraction,companies,ats}.spec.ts`, `README.md`, `ARCHITECTURE.md`, `TASKS.md`. Seven unique test scenarios were added (14 desktop/mobile executions), and existing company/integration viewport coverage was extended. No dependency, database migration or infrastructure was added or removed.

Remaining release checks, all outside this local certification:

1. Deployed canonical HTTPS origin, email callbacks and real Resend delivery are unverified in this run.
2. Deployed restricted database login and TLS configuration are unverified in this run. The existing extraction-activity migration must be present before deployment; no hosted migration was attempted.
3. Worker Free-plan CPU/memory headroom for large boards requires hosted measurement. Local timing and Miniflare functional checks cannot establish that budget.
4. Browser coverage is Chromium desktop/mobile emulation and sampled keyboard/contrast testing. Safari, Firefox, physical devices and a full assistive-technology audit remain untested.
5. Preview is intentionally bounded and temporary; search/filters apply to projected rows. Optional publication dates and provider availability remain source-dependent. The plain-text description projection is not an HTML sanitizer suitable for later HTML rendering.
6. Global administrator access is the current authorization model. Tenant-specific permissions, stored-job lifecycle, background ingestion, normalization, Lever/Ashby extraction, customer UI and MFA are deferred scope, not failed requirements.

**CONDITIONAL GO:** no unresolved P0/P1 implementation defect remains in the tested scope, all 98 regressions pass, both live Greenhouse extractions match their source responses, and the normalization input contract is ready for Step 7 development. The remaining limitations concern hosted release evidence, scale/resource headroom and broader device/accessibility coverage; they do not require changing the validated source mapping or snapshot semantics. This decision does not certify production deployment or unrestricted large-board extraction on Workers Free. Step 7 has not been started.
