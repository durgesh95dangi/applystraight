# Historical document: docs/ATS_CONFIGURATION.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](ATS_CONFIGURATION.md.original.txt).

---

# Step 5 — ATS Configuration and Connection Testing

Implementation report, 29 November 2026. The existing React/Vite, React Router, Cloudflare Worker, Better Auth and PostgreSQL architecture is preserved. No Next.js migration, private ATS credentials, job storage or synchronization was introduced.

**Verification status: complete. GO for Step 6 development.** The full 72-case regression suite, final Worker runtime, live provider checks and hosted migration postflight pass. Public production release remains subject to the existing live deployment gates. Step 6 has not started.

## Implemented scope

- One company can have zero, one or many boards, including different supported providers. A company without boards remains valid for future manual job management.
- The company ATS Configuration tab supports adding, viewing, editing, testing, enabling and disabling boards. Global `/admin/integrations` provides real totals, provider summaries, search, filters and server-side pagination.
- Forms support recognized URL detection or explicit manual provider/identifier/region entry. The API endpoint is generated and read-only. Custom career pages are never crawled or guessed.
- Boards can be saved as untested drafts, failed drafts or verified configurations. Enabled status is independent of verification. No Sync Now or Import Jobs action exists.
- Dashboard Connected ATS Boards and provider configuration/verification counts come from PostgreSQL. Returned test jobs are not counted as stored jobs. Job and synchronization metrics remain unavailable.

## Verified provider contracts

The following primary sources were read before implementation:

- [Greenhouse Job Board API](https://developers.greenhouse.io/job-board.html): public GET jobs endpoint and object containing `jobs`; application submission/authentication is outside this phase.
- [Greenhouse hosted board URL](https://support.greenhouse.io/hc/en-us/articles/360020776251-Job-board-URL-for-Greenhouse-hosted-job-board): board-token URL convention. A direct HEAD request to its public `greenhouse` board also returned 301 to the new `job-boards.greenhouse.io` hostname.
- [Lever Postings API](https://github.com/lever/postings-api): global/EU hosts, site identifiers, JSON list response and hosted posting/application URL patterns.
- [Ashby Public Job Posting API](https://developers.ashbyhq.com/docs/public-job-posting-api): jobs-page name, public endpoint and `jobs` array response.

| Provider/region   | Recognized board URL                                                                 | Generated GET endpoint                                    |
| ----------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Greenhouse/global | `https://boards.greenhouse.io/{token}` or `https://job-boards.greenhouse.io/{token}` | `https://boards-api.greenhouse.io/v1/boards/{token}/jobs` |
| Lever/global      | `https://jobs.lever.co/{site}`                                                       | `https://api.lever.co/v0/postings/{site}?mode=json`       |
| Lever/EU          | `https://jobs.eu.lever.co/{site}`                                                    | `https://api.eu.lever.co/v0/postings/{site}?mode=json`    |
| Ashby/global      | `https://jobs.ashbyhq.com/{name}`                                                    | `https://api.ashbyhq.com/posting-api/job-board/{name}`    |

Trailing slashes and query strings are supported. Greenhouse `/{token}/jobs/{numeric_id}`, Lever `/{site}/{uuid}` with optional `/apply`, and Ashby `/{name}/{uuid}` with optional `/application` are recognized where the board segment is reliable. These job-path rules combine the documented board prefix with provider posting conventions; they are deterministic parsing rules, not crawling or a claim about arbitrary custom career pages. Numeric-only legacy Greenhouse URLs and embedded/custom URLs without reliable board information are not guessed.

Identifiers are limited to 1–128 ASCII letters/numbers/hyphens/underscores, beginning with a letter or number. Case is preserved for requests; the database compares identifiers case-insensitively for duplicate ownership. Only Lever has an EU region in this phase. Unsupported URL patterns can be resolved through explicit manual setup after clearing the source URL; saving then generates the official board URL.

## Database and migrations

`supabase/migrations/20261129170000_company_boards.sql` adds `public.company_boards`, recorded as `company_boards_v1`. It includes all requested fields plus a version, HTTP status and response duration. UUID company/creator foreign keys use RESTRICT, UTC timestamps are retained, and there is no deletion API or runtime DELETE privilege.

The migration was applied to the connected hosted database after local preservation and replay tests passed. Postflight confirmed all four application migration versions, RLS, six indexes, no browser SELECT privilege and no runtime DELETE privilege. User/profile/company/board counts remain zero; no hosted test data or account promotion was performed.

A global unique index covers provider, region and lowercase identifier, preventing the same board from being assigned twice or to multiple companies, including concurrent requests. Company ID, creator, creation time and board ID are immutable. API URL constraints permit only the exact endpoint derived from the stored provider/region/identifier. Trigram, company, ordering and filtering indexes support the registry.

RLS and table privileges deny browser roles. The server runtime group alone can select/insert/update. Transactions set the actor from the verified administrator session; triggers check the current administrator role, email verification and ban state, update versions/timestamps and write private audit events atomically. These policies use the existing trusted backend model, not Supabase Auth JWT claims.

Changing provider, API region or identifier clears connection status and all prior verification metadata. Editing display name, an equivalent official board URL or enabled status preserves the current connection result. Failed retests retain the prior successful timestamp/count, labelled explicitly as the last successful test. A changed identity must pass a new saved-board test to become verified.

Inactive companies and disabled/untested/failed boards must be excluded by future synchronization queries. No synchronization service exists here; those states never initiate background work. Future eligibility requires `companies.status='active' AND company_boards.is_enabled AND company_boards.connection_status='connected'`.

## Server architecture and APIs

- `src/shared/ats.ts`: typed provider adapter registry, URL detection, configuration validation, endpoint generation and response validators.
- `server/ats/tester.ts`: shared bounded HTTP test and sanitized error mapping.
- `server/ats/receipt.ts`: five-minute HMAC verification receipts bound to the administrator and exact generated endpoint.
- `server/ats/repository.ts`: parameterized SQL, bounded lists, duplicate resolution, optimistic writes, durable limits and concurrency leases.
- `server/ats/service.ts`: live administrator authorization, trusted-origin checks, validation, receipt verification and API dispatch.
- `server/input.ts`: shared bounded JSON reader, reused by companies and boards.
- `server/companies/repository.ts`: existing company queries extracted from the HTTP service; existing behavior retained.
- `server/auth.ts` and `server/security.ts`: connect the new services to existing authorization and safe errors/audits.

| Endpoint                          | Purpose                                                                                       |
| --------------------------------- | --------------------------------------------------------------------------------------------- |
| GET `/api/admin/boards`           | Filtered, paginated board rows, matching count and real summary/provider counts               |
| POST `/api/admin/boards`          | Create a draft or apply a valid server-issued preview receipt                                 |
| GET `/api/admin/boards/:id`       | Read configuration and safe test metadata                                                     |
| PATCH `/api/admin/boards/:id`     | Update allowed fields/status using mandatory `expected_version`                               |
| POST `/api/admin/boards/:id/test` | Test the saved configuration using `expected_version`, then persist the result                |
| POST `/api/admin/ats/test`        | Test only provider/identifier/region, returning a sanitized result and signed preview receipt |
| GET `/api/admin/dashboard`        | Existing company information plus board/provider counts                                       |

List parameters: `company_id`, `q` (company name/board identifier), `provider`, `status=connected|failed|untested`, `enabled=true|false`, `page`, `page_size=10|25|50|100`. Default page size is 25. Unknown/repeated filters are rejected. Queries never fetch the entire registry into the browser.

Every public service entry verifies the current session/role and mutation origin. The session is checked again after outbound I/O. A concurrent edit yields 409 and discards the stale result; role revocation during a test prevents issuing or saving verification. Configuration fields, creator, API URLs and status metadata supplied by the client cannot bypass the whitelist. Unsupported methods return 405; missing records 404; invalid input 400; unauthorized access 401/403; duplicates/stale edits 409; application limits 429; database failures generic 503.

## Connection security

Only four exact HTTPS API hosts are allowed. Endpoints are generated on the server, identifiers cannot contain paths or URL delimiters, and source board URLs are never fetched. Local/IP/private destinations and misleading domains cannot become outbound destinations. No client API URL, cookies, authorization header or provider redirect is forwarded. Redirects are disabled rather than followed.

The shared tester enforces an 8-second timeout through response reading and a 5 MiB decoded body ceiling, checks JSON content type and validates provider list structure plus minimal stable record fields. A valid empty list is a successful test. It handles denied/not-found/rate-limited/server-error HTTP responses, network failure, timeout, invalid JSON, wrong structure, oversized responses and redirects. Only codes, fixed safe messages, HTTP status, counts, timing and timestamps leave the server; raw provider records and stack traces do not.

Connection tests are limited to 10 per administrator/minute, 60 globally/minute and three simultaneous outbound requests across database-connected instances. Existing PostgreSQL rate-limit storage is reused. Transaction-scoped advisory leases support direct connections and transaction poolers, with commit/rollback releasing the lease. No extra limiter table, background worker or dependency is required.

Preview receipts contain only signed configuration/test metadata. They expire after five minutes and cannot be forged, moved to another endpoint or reused by another administrator. The browser does not store receipts in local storage or logs. Clearing a result allows saving an untested draft. Existing-board identity edits always save untested; retest the saved configuration afterward.

Audit events cover `ats.board_created`, `ats.board_updated`, `ats.board_enabled`, `ats.board_disabled`, `ats.connection_test` and unsaved `ats.connection_preview`, using the existing private audit table. Credentials, receipts, raw responses and request bodies are not recorded.

## UI and changed files

`src/admin/ats/BoardWorkspace.tsx` supplies global/company workspaces, summaries, provider cards, filters, table, pagination, row actions, notices and confirmation dialogs. `BoardForm.tsx` supplies shared add/edit forms, paginated company selection, detection, readonly endpoints, test results, configuration details and keyboard-safe dialogs. `ats.css` follows the existing admin theme and confines wide tables to a labelled, focusable scroll region.

Existing `AdminApp`, `CompanyDetails`, Dashboard, shared request handling and foundation/company assertions were updated. `scripts/dev.mjs` injects deterministic ATS HTTP fixtures only in disposable `--test` mode; the production Worker uses real fetch. `scripts/test-worker.mjs` verifies the emitted Worker with controlled outbound responses. `tests/ats.spec.ts` covers the module and adversarial cases. `scripts/migrate.mjs` includes the new ordered migration. No production mock data is inserted.

## Live verification

Four limited real tests through the production tester completed on 29 November 2026 at approximately 22:09 IST. These are snapshots, not persistent platform job totals:

| Board                   | Region | HTTP | Returned records | Duration |
| ----------------------- | ------ | ---- | ---------------- | -------- |
| Greenhouse `greenhouse` | Global | 200  | 23               | 777 ms   |
| Lever `leverdemo`       | Global | 200  | 10               | 2,250 ms |
| Lever `leverdemo`       | EU     | 200  | 324              | 1,859 ms |
| Ashby `Ashby`           | Global | 200  | 79               | 1,157 ms |

Only the sanitized report was saved in `.local-checks/ats-live-results.json`. Individual job records were discarded after validation/counting. Future availability, counts and response times can change.

## Automated verification and decision

The final clean full run passed **72/72 Playwright cases** (36 desktop, 36 Pixel 7 emulation), with zero failures, skips or flaky results, in **220.529 seconds**. This includes all 52 prior company/foundation/security regression cases and 20 ATS cases. The final run followed pooler-safe concurrency and dialog-focus hardening; the preceding 70-case run also passed.

ATS coverage includes fresh/forward/replay migrations preserving an existing company and administrator; multiple companies/providers/regions; database uniqueness races; FK and endpoint constraints; stable identity; verified/failed/empty drafts; identity-change invalidation; saved retesting; enable/disable; audit events; bounded search/filter/pagination; exact-host detection; unsupported/malformed/job URLs; unsafe endpoint/identifier rejection; HTTP/JSON/shape/size/network/timeout/redirect failures; signed receipt forgery/actor/config/expiry rejection; per-administrator/global rate limits; cross-instance concurrency; stale edits and role revocation during an in-flight test; direct anonymous/customer denial; manipulated protected fields; and absence of a job table.

UI checks cover the company and global workflows, manual company selection, provider detection, preview results, readonly endpoints, persisted status, keyboard Escape/focus restoration, status confirmations and accurate dashboard counts. ATS layouts were exercised at 1440, 768, 390 and 320 pixels; the company/foundation suites cover additional widths. Screenshots were inspected, and dense table wrapping and inherited form styling were corrected. The last two cosmetic CSS adjustments were included in the final lint/build/packaging check.

`npm run typecheck`, `npm run lint`, `npm run test:worker` and `npm run deploy:check` pass. The emitted Worker was exercised against a separate real PostgreSQL cluster and controlled outbound Resend/ATS responses, including signed receipts, successful zero-job verification, company operations, real dashboard counts, HTTPS cookies and immediate role revocation. This is a runtime test, not a live deployment.

Evidence: `.local-checks/step5-results.json`, `playwright-report/index.html`, `test-results/.last-run.json`, `.local-checks/ats-live-results.json` and viewport screenshots in `test-results/`. These generated files are ignored by Git and can be replaced by later runs. Reproduce the suite with `npm test`; `npm run test:worker` builds and tests the Worker independently. No new dependency was installed.

Known limits: only the listed official URL forms are recognized; custom pages require explicit manual identifiers. Large boards above the connection-test size ceiling fail safely and will need a future ingestion strategy. Tests use Chromium desktop/mobile emulation and sampled keyboard/contrast checks, not a complete assistive-technology/device audit. Public deployment, real email delivery and deployed database identity/TLS remain open release gates from earlier phases. MFA remains intentionally deferred. No real administrator account was assigned.

**GO for Step 6 — Greenhouse Job Extraction development.** No blocking code defect remains in the tested Step 5 scope. Public production release is still gated on the hosted application/callback/mail/runtime-identity checks documented for earlier phases. Step 6 has not started.
