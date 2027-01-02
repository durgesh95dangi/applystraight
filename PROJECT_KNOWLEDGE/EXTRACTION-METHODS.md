# Extraction methods

An extraction method is the reusable recipe for one ATS. It records how a company's board is identified, which endpoints are read, what the data looks like, which field is the posting date, and how a scheduled run avoids re-extracting jobs it already holds. Adding a company then needs only the method plus its career page URL, board URL or board token.

- Code: [src/shared/extraction-methods.ts](../src/shared/extraction-methods.ts) `extractionMethods`, one entry per provider in `src/shared/ats.ts`.
- Admin page: `/admin/methods` (the "How each method works" tab of Fetch Methods, under Data & Integrations), [src/admin/ats/MethodsPage.tsx](../src/admin/ats/MethodsPage.tsx).
- Status: Greenhouse, Ashby, Workable and SmartRecruiters are `documented` (the last three since 12 December 2026); Workday, Rippling and Gem are new and `documented` since 14 December 2026, and Greenhouse gained an EU region the same day. Every other provider is `adapter_only`: its adapter works, but its method sheet is not written yet. "Adapter only" never means the provider is broken.

## Greenhouse

Public Job Board API with no key. One response returns every open job on a board. There is no posted-since filter, so the 24-hour behavior happens after the list is read.

### Adding a company

In Fetch Methods, choose Greenhouse and paste any of:

- a career page that embeds a Greenhouse board (the page is inspected for the board link),
- `https://job-boards.greenhouse.io/{token}` or `https://boards.greenhouse.io/{token}`, or a job URL on those hosts,
- an embed URL `https://boards.greenhouse.io/embed/job_board?for={token}` (accepted directly since 11 December 2026),
- the token itself through manual setup.

The token must be 1–128 letters, numbers, hyphens or underscores. The board is then tested and saved, and the company's schedule covers it.

### Endpoints

| Use | Request |
| --- | --- |
| Scheduled sync and direct import | `GET https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=false` (light list) |
| Detail for one job | `GET https://boards-api.greenhouse.io/v1/boards/{token}/jobs/{id}` |
| Admin extraction preview only | `GET https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true` |

### Data

`id` is the stable identity. `first_published` is the posting date and `updated_at` the last edit; `updated_at` is never used as a posting date. The detail adds `content` (entity-encoded HTML), `departments`, `offices` and published `metadata`. Employment type, workplace type and salary are not provided. Mapping: [server/ats/extraction/greenhouse.ts](../server/ats/extraction/greenhouse.ts).

### Every 24 hours

1. Read the light list for the whole board. Every listed id is recorded as observed, so open jobs are never closed by mistake.
2. A job is new when its id is unseen. Unseen ids posted more than 2 days ago (7 days on a board's first sync, see `src/shared/jobs-discovery.ts`) are stale and excluded without a detail request.
3. Every other unseen id, including undated ones, gets one detail request; the enabled-role admission policy then decides.
4. Tracked active ids whose `updated_at` equals the stored `source_updated_at` are skipped: no detail request and no re-ingestion (`greenhouseKnownUpdatedAt`, scheduled sync only).
4a. Ids already in the listing index (`public.job_listings`) but not stored as jobs get no detail request when their title-only `role_ids` match no import-enabled role, or when they are baseline back catalogue older than 7 days (`greenhouseListingContext`). Adding a role or alias reclassifies the index, and the next run fetches the newly matching ids.
5. Tracked ids with a changed or missing `updated_at`, and closed jobs that reappear, are re-fetched and updated.
6. The run writes an `extraction.incremental` sync event whose code holds `listed`, `new_in_window`, `outside_window`, `unknown_date`, `tracked_unchanged_skipped`, `indexed_no_role_skipped`, `tracked_refreshed` and `detail_requests`. It appears in the run's event history.

A skipped job is not re-normalized in that run. A normalization rule change reaches it the next time its source changes or through an explicit reprocess. Direct admin imports still refresh every tracked job.

Limits: 250 detail requests and 60 seconds per run; exceeding them makes the run partial, which never closes missing jobs.

### Posting date role

Since 11 December 2026 the posting date is only a staleness filter (`publicationWindowDecision` in `server/jobs/admission.ts`, rolling, no 09:00 IST day). Newness comes from the job id. Lever now maps `createdAt` to `source_published_at` for the same purpose.

Verification on 11 December 2026: TypeScript passed; a standalone run of the engine with mocked Greenhouse responses gave the expected detail requests, observations and counts. The new Playwright cases in `tests/providers.spec.ts` were added but not run in this session. No live board request was made. Lever `createdAt` mapping was checked with the provider fixture (valid, non-numeric and out-of-range values).

## Ashby, Workable, SmartRecruiters (12 December 2026)

Written from the adapters ([ashby.ts](../server/ats/extraction/ashby.ts), [workable.ts](../server/ats/extraction/workable.ts), [smartrecruiters.ts](../server/ats/extraction/smartrecruiters.ts)) and `src/shared/ats.ts`. The full sheets (setup, endpoints, field mapping, limits) are in `extractionMethods` and show on `/admin/methods`.

| | Ashby | Workable | SmartRecruiters |
| --- | --- | --- | --- |
| Request | `GET api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true` | `GET apply.workable.com/api/v1/widget/accounts/{account}?details=true` | `GET api.smartrecruiters.com/v1/companies/{company}/postings` (offset/limit 100, max 41 pages) plus one detail per posting |
| Descriptions | In the board response | In the account response | Detail request, 8 at a time: since 29 Dec only for new role-matching jobs and jobs missing one (see below) |
| Job id | UUID from `jobUrl` | `shortcode` | `id` |
| Posting date | `publishedAt`: last publish, may be later than the first posting (marked not trusted) | `published_on` (day precision) | `releasedDate` |
| Updated field | none | none | none |
| Salary | `compensation` tiers, salary components only | no | no |
| Special | `isListed: false` excluded; `isRemote` kept as metadata only (also true for hybrid) | Multi-location postings arrive as items sharing a shortcode and are merged; HTTP 429 when pushed, so keep provider concurrency at 2 | `active: false` in the detail excluded; large boards hit the 250-detail / 60 s budget and finish partial |

All three are full-feed methods: the whole board is read every run, with no light-list skip as Greenhouse has. Every listed id is observed. A stored job closes only after it has been missing from 2 complete runs and for at least 6 hours (`missing_confirmations`, `missing_hours`). Unseen ids older than 30 days (7 on a first sync) are not admitted, and undated ids are. Other unseen ids are stored only when they match an import-enabled role. Tracked jobs are rewritten only when their content hash changes. Possible next step (not built): conditional requests (ETag/304) for Ashby, and a body hash for Workable and SmartRecruiters lists, to skip unchanged boards.

## Workday, Rippling, Gem and Greenhouse EU (14 December 2026)

Added for the "100 remote companies" plan (Notion page "Extraction plan: 100 remote companies"). Code: [workday.ts](../server/ats/extraction/workday.ts), [rippling.ts](../server/ats/extraction/rippling.ts), [gem.ts](../server/ats/extraction/gem.ts), providers in `src/shared/ats.ts`, hosts and the Workday POST in `server/ats/http.ts` (`workdayRequest`), DB checks in `database/migrations/20261214020000_workday_rippling_gem_greenhouse_eu.sql`. Full sheets are in `extractionMethods` and on `/admin/methods`.

| | Workday | Rippling | Gem | Greenhouse EU |
| --- | --- | --- | --- | --- |
| Paste | `https://{host}.wd{N}.myworkdayjobs.com/{site}` | `https://ats.rippling.com/{board}/jobs` | `https://jobs.gem.com/{board}` | `https://job-boards.eu.greenhouse.io/{token}` |
| Identifier | `{host}.wd{N}/{tenant}/{site}` (e.g. `osv-chegg.wd5/osv_chegg/Chegg`) | board slug | board slug | token, region `eu` |
| List | `POST /wday/cxs/{tenant}/{site}/jobs`, body offset/limit, 20 per page, max 100 pages | `GET api.rippling.com/platform/api/ats/v2/board/{board}/jobs?groupJobsByLocation=true&page=&pageSize=100` | `GET api.gem.com/job_board/v0/{board}/job_posts/` | `GET boards-api.eu.greenhouse.io/v1/boards/{token}/jobs` |
| Detail | `GET /wday/cxs/{tenant}/{site}{externalPath}`, only for new jobs posted in the last 2 days that match a role, 4 at a time | `GET api.rippling.com/platform/api/ats/v1/board/{board}/jobs/{id}`, boards of 150 jobs or fewer | none (inline) | same as Greenhouse |
| Job id | requisition id (after the last `_` in externalPath) | UUID | Gem id | Greenhouse id |
| Posting date | detail `startDate`; else day-precision from "Posted N Days Ago" ("30+" = 31 days) | detail `createdOn` (150 jobs or fewer), else none (first_seen) | `first_published_at` | `first_published` |
| Workplace | `remoteType` | `locations[].workplaceType` | `location_type` | not provided |

Workday tenant: the API path uses the tenant name, which is usually the host with `-` as `_`. URL detection assumes that; if a connection test fails, copy the tenant from the site's own `/wday/cxs/...` request in browser dev tools and enter the identifier by hand.

Verification on 14 December 2026: tsc (with unused checks) passed; `.local-checks/remote100/verify-new-methods.ts` (mocked responses shaped like the live ones) checks detection, endpoints, the Workday POST paging and detail budget, and a run per method; the migration was applied on PostgreSQL 16 over the earlier provider-constraint migrations and accepted/rejected sample rows as expected. Live list calls were made from a browser for all 7 Workday sites, Rippling joinroot and Gem promptql; boards-api.eu.greenhouse.io could not be opened from that browser, so the EU boards were checked on job-boards.eu.greenhouse.io (Binance 237, Invisible 18). The first real runs happen after deploy.

Live check from the server's fetcher, 22 December 2026: Gem works (gem, clarity, silkline, snout); Workday works where the tenant is not behind Cloudflare (Salesforce wd12, Zillow); Cloudflare-fronted Workday tenants (NVIDIA, Adobe, Intel, Red Hat, CrowdStrike and others) answer Node `fetch` with 429, and every Rippling board shows a Cloudflare challenge (403). The earlier browser checks did not catch this. Details in the 28-CHANGELOG entry of that day.

Rippling since 30 December 2026: read from `api.rippling.com`, Rippling's public no-key API, which answers the same plain request with 200. Never call `ats.rippling.com` from the server; it is behind a Cloudflare challenge. Rippling's own Job Board API page needs a sign-in, so there is no public documentation or stated rate limit. `groupJobsByLocation=true` gives one row per job; without it a job repeats once per location, which made big boards partial.

Workday fixes, 29 December 2026 (local, not live yet):

- 429 on Springer Nature and other tenants: Workday's edge rejects requests from Node's built-in `fetch` (undici) and often the first request on a new TLS connection. Workday requests now go through `keepAliveFetch` in [public-host.ts](../server/ats/public-host.ts) (node:https, kept-alive connections, a sized body) with one 1 s retry on a bare 429 (no Retry-After). Probes: built-in fetch 429 on 6 of 6 tries; node:https 200 on 5 of 6. Headers alone (User-Agent, Accept-Language, Origin, Referer) did not fix it reliably. Springer Nature test: 70 jobs.
- Run budget per provider, in one place: `runBudget` in [engine.ts](../server/ats/extraction/engine.ts). Workday: 120 s and 1,500 detail requests (the board-sync queue expires a task after 180 s, which must also cover storing the jobs; the cursor carries on with anything left). Others keep 60 s and 250. An admin's Fetch jobs stays at 60 s.
- Details only where needed: on scheduled runs a Workday detail is requested only for an unseen job whose title matches an import-enabled role, or a stored active job still missing its description (`needsDetail` in [import-lookup.ts](../server/ats/extraction/import-lookup.ts)). Other listed jobs are observed from the list fields.
- Resumable listing (offset-paged methods, used by Workday): when less than 15 s (a quarter of a short budget) is left, the run stops paging and the worker stores a cursor in `sync_listing_cursors` (migration `20261229010000_listing_cursor.sql`): next offset, IDs seen so far, warning count. That run is a clean incomplete snapshot: it closes nothing. The next run carries on from the offset with the stored IDs; only the run that reaches the end has a complete snapshot (if no chunk had warnings) and may close jobs, using every ID across the chunks. A cursor older than 24 hours is ignored (restart from page 1); a failed run keeps the old cursor; the end of the list deletes it. The 20-per-page limit is Workday's own: `limit` 21, 50 or 100 answers 400 (checked on Salesforce, 29 Dec). Facets (5 on Salesforce: location, job family and so on) only narrow the list, so they don't help read all of it.
- Local check, 29 Dec: Salesforce read 1,132 of 1,132 jobs in one 63 s run (57 list pages, 46 details). With a forced 30 s budget it took 3 runs (0→340→740→end), the last one complete. Tests: [tests/listing-cursor.spec.ts](../tests/listing-cursor.spec.ts).

SmartRecruiters and SAP SuccessFactors descriptions, 29 December 2026 (local, not live yet). On live, 3,194 SmartRecruiters drafts and all 747 SuccessFactors drafts were held for no description, and the SuccessFactors ones also for no apply link.

- SmartRecruiters asked for a detail for every listed posting, so big boards (Domino's, 2,000+ jobs) used up the 250-detail budget on jobs already stored. Now it uses the same `needsDetail` rule as Workday (a new job matching an import-enabled role, or a stored job missing its description) and its own budget: 120 s and 1,500 details. Its offset paging also gets the resumable cursor. A job skipped this run keeps its stored description (`mergeSource`).
- SuccessFactors: the search page has no description. The job's own page has it as schema.org microdata (`itemprop="description"` inside the `JobPosting`), checked on NTT DATA and Wipro. The adapter's new `jobPage` hook ([successfactors.ts](../server/ats/extraction/successfactors.ts)) reads it through `requestJobPage` (the board's own host only), one page at a time, for the same `needsDetail` jobs; the description is sanitized as for every method. Budget: 120 s and 600 pages. The apply link is now the job page itself (its "Apply now" button), as for Workday.
- Tests: [tests/detail-selection.spec.ts](../tests/detail-selection.spec.ts).

Not built yet (companies from the same plan left out): iCIMS HTML lists (Yelp, PowerSchool, Cactus), Phenom (Circle), Manatal (Welocalize), a general Oracle Recruiting method (Akamai; today's Oracle adapter only serves Hexaware), page-data/HTML career sites (Revolut, Remote.com, Toptal, Surge AI, Automattic). See `outputs/remote-100/remote-100-skipped.csv`.

## Adding companies by method (15 December 2026)

Fetch Methods has an **Add companies** tab (`/admin/integrations/add`, [AddCompaniesPage.tsx](../src/admin/ats/AddCompaniesPage.tsx)). The admin picks a method, then uploads that method's Excel file or adds one company in a form.

- Methods with templates: Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Workday, Rippling, Gem, BambooHR ([src/shared/method-templates.ts](../src/shared/method-templates.ts)). Teamtailor and Recruitee have no verified sample rows yet; Oracle and SuccessFactors are employer-specific and stay under Boards.
- Template columns: Company name, Company website, the method's board link or ID (one column, either form), Region (only for methods with more than one region), then optional careers page, industry, headquarters country and notes. Sheet "{Method} companies" plus a "How to fill" sheet. Uploading another method's template is refused with a clear message. A UTF-8 .csv with the same headers also works. Limits: 500 rows, 2 MB.
- Sample files hold rows from the 100 remote companies plan whose boards answered live on 14 December 2026.
- Reading and writing .xlsx is done by [server/imports/xlsx.ts](../server/imports/xlsx.ts) (zip + XML, no new dependency).
- API ([server/ats/service.ts](../server/ats/service.ts), [server/imports/method-upload.ts](../server/imports/method-upload.ts)): `GET /api/admin/ats/methods/{provider}/template.xlsx|sample.xlsx`, `POST .../upload` (returns rows), `POST .../check` (10 rows: data rules, saved companies and boards, live `testConnection`; saves nothing), `POST .../add` (10 rows: creates the company if its domain is new, then the board with the test result).
- Results per row: Ready to add, Already set up, Needs a fix (stage: Data, Live test, Saved companies, or In this file for a repeated board). Failed rows can be downloaded as CSV with the reason; live-test failures can be re-checked.
- Check issues a signed receipt (5 minutes); add uses it or tests again. Provider slots are shared with the sync workers and do not wait, so a busy provider is retried for up to 60 seconds per row.

Verification on 15 December 2026: tsc with unused checks, eslint, prettier, design-token and admin-UI checks passed; vite build passed; templates round-tripped through openpyxl and LibreOffice; a `scripts/dev.mjs --test` run (mocked ATS replies) uploaded a mixed Greenhouse file, added 3 companies with connected boards, re-upload showed them as Already set up, and the one-company form worked. No live ATS calls were made from the test.

## Saving a company connects its board (29 December 2026)

Before this, saving a company stored only its careers link, and the board was a second step in the ATS tab. On live, Springer Nature, Zerodha and Amazon were saved that way on 28 December, so they had no board and Sync answered 409.

- When an admin creates a company, or edits its careers or website URL, [server/ats/auto-board.ts](../server/ats/auto-board.ts) runs `detectBoard` on the careers URL, then the website URL. A supported board link (Workday, Greenhouse incl. embeds, Lever, Ashby, any detected method, JSON API presets) adds the board: same validation as the ATS tab, name "{Company} careers", enabled.
- The board is tested right away with the normal tester and a 10 s timeout. Pass: Verified, and its first fetch is queued at once (`initial_sync`, priority lane, the normal `enqueue` path, not inline in the request); the fetch makes it Connected. Fail: Not verified with the error, and a retest is planned (below). The response carries `ats_board` with the outcome, `first_fetch: "queued"` or `retest_in_minutes`, and a message such as "Greenhouse board added → tested ✓ (12 open jobs) → first fetch queued."; the company page shows it with a link to the ATS tab.
- Automatic retests ([server/ats/board-retest.ts](../server/ats/board-retest.ts), table `board_retests`, migration `20261229020000_board_retest.sql`): after a failed test the sync worker (daily lane, maintenance step) tests the board again after 15 min, 1 h, 6 h, then daily, 8 tries at most (`RETEST_DELAYS_MINUTES`, `RETEST_MAX_ATTEMPTS`), keeping the last reason. Rows are claimed with `skip locked`, 5 per tick. A pass records the result through `directapply_auth.record_board_retest` (the worker may not write `company_boards`; the audit log names the board's creator, else the administrator), clears the retest and queues the first fetch. A pass from the ATS tab Test also clears it. After the last try `next_at` is null and the board stays Not verified with the reason; Test in the ATS tab still works.
- Badge tooltips (`boardStatusHelp` in `src/shared/ats.ts`): one line per status. The Test and Sync buttons stay.
- Backfill of boards that would wait for a click: `scripts/backfill-ats-boards.ts --waiting [--local]` lists Verified boards that never fetched (`--apply` queues their first fetch) and Not verified boards with no retest planned (`--apply` plans a retest due now). Local run, 29 Dec: 5 first fetches queued, 24 retests planned.
- The connection test now reads up to 16 MB, like a real fetch. Before, large Ashby boards (OpenAI 874 jobs, Airwallex 519, Pennylane 199) failed the test with RESPONSE_TOO_LARGE although their fetch worked.
- Never removes anything. Saving again finds the board (`exists`). A new link adds the new board and keeps the old one. A board owned by another company is not taken (`conflict`). A link that is not a supported ATS adds nothing (`none`). Career-page discovery is not run on save.
- CSV and method imports already detected the board from the careers link and add and test it; unchanged.
- Backfill for companies saved before this: `node --experimental-strip-types scripts/backfill-ats-boards.ts [--local]` lists them (dry run). `--apply` adds and tests them.
- Tests: [tests/auto-board.spec.ts](../tests/auto-board.spec.ts).

## JSON API detail request and relative links (31 December 2026)

A JSON API board may set `detail`: `url` (with `{id}`, on the list's host or a `detail_hosts` host), `description_path`, optional `description_is_text` and `url_path`. For a job with no description that needs details (new and role-matching, or stored without a description), one JSON request is made within the run's detail budget, and its description and link fill the job. A link field that is a path such as `/careers/job/12` is read against the list URL. The admin form keeps `detail` when the board is saved. Eightfold sites: `https://<host>/api/pcsx/position_details?position_id={id}&domain=<domain>&hl=en`, `data.jobDescription`, `data.publicUrl`; Eightfold apply sites (Netflix, HSBC): `/api/apply/v2/jobs/{id}?domain=<domain>`, `job_description`, `canonicalPositionUrl`. Tests: `server/ats/extraction/json-api-detail.test.ts`.

## JSON API (custom) (22 December 2026)

One method for any careers page whose jobs come from an open JSON API (no login, key or cookie). Nothing is coded per company: each board stores its settings in `company_boards.source_config` (jsonb). Provider id `json_api`, label "JSON API (custom)". Code: settings and validation [src/shared/json-api.ts](../src/shared/json-api.ts), adapter [server/ats/extraction/json-api.ts](../server/ats/extraction/json-api.ts), safe fetch [server/ats/public-host.ts](../server/ats/public-host.ts) and `publicHost` in [server/ats/http.ts](../server/ats/http.ts), form section [src/admin/ats/JsonApiSettings.tsx](../src/admin/ats/JsonApiSettings.tsx), migration `database/migrations/20261222010000_json_api_method.sql` (`json_api_method_v1`).

Settings (all validated; unknown keys are refused):

| Setting | Meaning |
| --- | --- |
| `list_url` | Jobs list URL. https, public domain name only: no IP address, port, login, `localhost`, `.local` or `.internal`. Stored as the board's `api_url`. |
| `board_url` | Optional careers page shown to admins. |
| `pagination` | `type` `none`, `page` (`page_param`, optional `size_param`, `first_page` 0 or 1) or `offset` (`offset_param`, optional `size_param`); `page_size` 1–200; `max_pages` 1–50 (default 10). |
| `records_path` | Dot path to the jobs array (empty when the response is the array). |
| `total_path` | Optional dot path to the total count (a whole number). |
| `fields` | Dot paths for `id` and `title` (required), `location`, `description_html` or `description_text`, `url`, `apply_url`, `posted_at`, `updated_at`, `employment_type`, `department`. |
| `exclude` | Up to 5 skip rules: `{path, op: present | equals | not_equals, value}`. `present` = a non-empty string, a number or `true`. `not_equals` skips only when the value exists and differs. |
| `detail_hosts` | Up to 3 hosts whose job pages may be read for a JSON-LD posting date. |

Paths are plain dot paths (`data`, `location.city`, `locations.0.name`): letters, numbers, `_ $ @ -`, at most 8 parts and 200 characters; `__proto__`, `constructor` and `prototype` are refused. No expressions or code.

How a run works: page 1 is the list URL with the paging parameters set; the next page is requested only while a page is full and the reported total is not reached. A page with more records than `page_size`, a missing jobs array or a non-numeric total fails the run (`INVALID_RESPONSE`). If `max_pages` stops the list early the run is `partial`, never complete, so nothing is retired on a cut-off list. IDs may be text or whole numbers (stored as text). Descriptions are untrusted and always sanitized; a plain-text description is split into paragraphs and sanitized the same way. `url` and `apply_url` fall back to each other. Dates come only from the mapped `posted_at`/`updated_at` paths; with no path they are "unavailable", never guessed.

Host safety (JSON API boards only; every other method keeps the fixed allowlist): the host name is resolved and every address must be public unicast (no private, loopback, link-local, carrier-grade NAT, multicast or reserved ranges); the request then connects to the checked address with TLS for the original name, so a second DNS answer cannot redirect it. Redirects are not followed; the usual 8-second timeout and size caps apply. A failure is `UNSAFE_HOST`.

Connection test: reads page 1 through the settings and shows the job count (the reported total, else jobs on page 1) and the first 3 jobs as mapped (id, title, location, URL, posted date). The verification receipt is bound to the list URL and a hash of the exact settings, so a changed field map needs a new test.

### Capgemini preset (replaces the Capgemini provider)

Pasting a Capgemini country job-search page (India `/in-en/careers/join-capgemini/job-search/?country_code=in-en`, US `/us-en/join-us/?country_code=us-en`) is detected as a JSON API board named `capgemini-{country}` with these settings:

```json
{
  "list_url": "https://cg-jobstream-api.azurewebsites.net/api/job-search?country_code=in-en",
  "pagination": { "type": "page", "page_param": "page", "size_param": "size", "first_page": 1, "page_size": 100, "max_pages": 41 },
  "records_path": "data",
  "total_path": "count",
  "fields": { "id": "id", "title": "title", "location": "location", "description_html": "description", "url": "wp_url", "apply_url": "apply_job_url", "employment_type": "contract_type" },
  "exclude": [
    { "path": "deleted_at", "op": "present" },
    { "path": "wp_deleted_at", "op": "present" },
    { "path": "status", "op": "not_equals", "value": "1" }
  ],
  "detail_hosts": ["www.capgemini.com", "careers.capgemini.com"]
}
```

No posting date is mapped: the feed's `updated_at`/`indexed_at` are indexing times, as before. The migration moves existing `capgemini` boards in place (same board ids and history) and relabels their jobs, payloads, ingestion runs and sync runs to `json_api`. The `capgemini` provider was then removed entirely on 22 December 2026 (Durga's request): `server/ats/extraction/capgemini.ts`, its registry entry, host allowlist entry and job-page exception are gone, and migration `20261222020000_retire_capgemini_provider.sql` (`retire_capgemini_provider_v1`) adds checks refusing `capgemini` in every provider column (added only when no row uses it; 0 rows did locally). The preset's test checks its output against fixed fixture values.

Adding another company: open its careers page with the browser's network tab, find the request that returns jobs as JSON, then in Add ATS Board choose "JSON API (custom)", paste that URL as the jobs list URL, set paging, the jobs array path and the field map, and run Test Connection to check the first 3 mapped jobs before saving.

## How a run works, per method (22 December 2026)

Every method now declares its run recipe in `src/shared/extraction-methods.ts` (`runRecipes`): how the list is read, where the job ID comes from, what makes a job new, which field is the posting date, when job details are requested, when a run stops, and one line on how it limits itself to new jobs. /admin/methods shows it under "How a run works". The rules shared by every method:

- **New job** = an ID not yet in `public.job_listings` for that board. Its `first_seen_at` is the discovery date. The posting date only filters stale listings (older than 2 days are not admitted; 7 days on a board's first sync). Scheduled scans read less per provider: see [Smart scan](JOB-PIPELINE.md).
- **Stops**: end of the list, the page cap, or the run budget (60 seconds, 32 MB, 10,000 jobs). A run cut short is partial and never closes missing jobs.
- **Details** (per-job requests) only where the list lacks the description or date; the method table says when.

| Method | List | Job ID | Posting date | Details |
| --- | --- | --- | --- | --- |
| Greenhouse | one light list | id | first_published | unseen, not stale (and role-matching when indexed), or updated_at changed; max 250 |
| Lever | pages of 50 | id | createdAt | none |
| Ashby | one response | UUID in jobUrl | publishedAt | none |
| Workable | one response | shortcode | published_on | none |
| Teamtailor | next links | id | date_published / JobPosting | none |
| SmartRecruiters | offset pages of 100 | id | releasedDate | every posting (descriptions not in list) |
| Recruitee | one response | id | published_at | none |
| BambooHR | one response | id | detail datePosted | every job |
| SAP SuccessFactors | search pages | id in link | listed date | none |
| SAP Career Site (by domain) | one sitemap (else RSS, search, JSON) | number in link | page datePosted or Posting Start Date | unseen, role-matching jobs that are or may be in India |
| Oracle | offset pages | Id | PostedDate | none |
| Workday | POST pages of 20 | id after the last _ | detail startDate, else "Posted N days ago" | only new jobs posted in the last 2 days |
| Rippling | pages of 100 | UUID | detail createdOn (≤150 jobs) else none | every job on boards ≤150 |
| Gem | one response | id | first_published_at / created_at | none |
| JSON API (custom) | page/offset, ≤50 pages | mapped id | mapped posted_at, else none | optional job page on detail_hosts for a date |
| HTML page (custom) | page/offset/next link, ≤20 pages | link last part, pattern or attribute | JobPosting datePosted or date selector | job page for unseen, role-matching, non-stale jobs |

### Early stop (newest-first lists)

JSON API and HTML page boards have a `sort` setting (`newest_first` or `unknown`, default unknown). With `newest_first` the engine (`server/ats/extraction/engine.ts`, adapter capability `newestFirst`) checks each page against the listing index: when every job on a page is already listed or older than the staleness window, it stops paging. The run is `success` but `snapshot_complete=false`, so it closes nothing; the worker records it as completed, not partial. `result.incremental` gets `strategy: "listing_index"`, `early_stopped` and `pages_skipped` (from the reported total when known, else the page cap). Built-in providers keep early stop off: their sort order is not verified.

## HTML page (custom) (22 December 2026)

Provider `html_page`, label "HTML page (custom)". For careers pages that list jobs in their HTML and have no open API. Settings live in `company_boards.source_config` (validated by `validateHtmlPageConfig` in `src/shared/html-page.ts`):

- `list_url` (https, public host), `pagination` none | page (`page_param`, `first_page`) | offset (`offset_param`, `page_size`) | next_link (`next_link_selector`), `max_pages` ≤ 20.
- `sort` newest_first | unknown; `mode` auto (JobPosting data, else selectors) | jsonld | selectors.
- `selectors`: item, title, link, and optional location, date, department. The server reads them with a small CSS engine (`server/ats/css-select.ts`): tags, #id, .class, [attr], =, ~=, *=, ^=, $=, descendant and child combinators, comma lists.
- `id_from`: url_path_last (a trailing /apply or /view is skipped), url_regex (`id_regex`, first group) or attribute (`id_attribute`). IDs at most 200 characters.
- `date_format`: iso, relative (today, yesterday, 2 days ago, 30+ days ago), dd/mm/yyyy, mm/dd/yyyy, d mmm yyyy. No date: first_seen_at is used.
- `detail`: `{enabled, use_jsonld, description_selector?}`.

How it reads (`server/ats/extraction/html-page.ts`): plain HTML, no headless browser. JSON-LD JobPosting objects are found in arrays, `@graph`, ItemList `itemListElement` and `mainEntity`; ItemList entries that only link to job pages are used when there are no postings. Links are resolved against the page URL and kept only on the same registrable domain or a known ATS host. Job pages are read only for unseen jobs whose title matches an import-enabled role and that are not stale (`needsPostingDate`), and only on the employer's site; JobPosting data on the page gives description, datePosted, employmentType, location and baseSalary, else `description_selector`. Descriptions are sanitized like every adapter's.

Safety: the same public-host check as JSON API (DNS, public unicast addresses only, connection pinned to the checked address). Redirects: at most 3, same registrable domain, https, each checked again (`requestPublicPage` in `server/ats/http.ts`). robots.txt is read once per host per run (`server/ats/robots.ts`, agent DirectApply, else *): a disallowed list or job page fails with ROBOTS_DISALLOWED; a missing robots.txt allows everything; a 5xx robots.txt disallows. Size and time caps as for other methods.

Admin: Add ATS Board → provider "HTML page (custom)" shows "HTML page settings" with a **Detect** button (`POST /api/admin/ats/html-detect`): JobPosting data fills in a jsonld config; a link to a supported ATS board shows "This page uses <Provider>; add it with that method instead" with a button to switch. Test Connection shows the count and the first 3 jobs (id, title, location, url, date), or the same ATS hint when the page has no jobs but links an ATS board. Status model and method-row rules are the same as other methods.

Migration `20261222040000_html_page_method.sql` (`html_page_method_v1`) adds `html_page` to the provider, identifier, URL and api_url checks of company_boards, jobs and sync_runs, and lets `source_config` be set for json_api and html_page only.

## SAP Career Site (by domain) (30 December 2026)

Provider `successfactors_site`. For any employer on SAP SuccessFactors Career Site Builder. The admin picks "SAP Career Site (by domain)" and types the careers domain (a page address works too). Files: `src/shared/career-site.ts`, `server/ats/career-site.ts` (parsing), `server/ats/place-country.ts` (India or not), `server/ats/extraction/successfactors-site.ts` (the run), `server/ats/site-checks.ts`.

Finding the list, first one with jobs wins: `/sitemap.xml`, `/services/rss/job/`, `/search/?locationsearch=India` (25 per page), `/services/recruiting/v1/jobs`. robots.txt is obeyed, and on HCLTech, Standard Chartered and EY it closes `/services/`, so the RSS feed and the JSON search are skipped there. A 401, 403, 429, 5xx or timeout on the list ends the run with that error; no other way in is tried.

Keeping India: a known city at the start of the link decides (`-IND-411005` and `-INDI` endings too). With no known city, the job page decides. A page whose country can't be read stores nothing.

Reading pages: one request a second, newest first, only for new jobs whose title matches a role. What each page said is kept in `public.career_site_job_checks`, so it is not read again. The sitemap's `lastmod` is used only when it differs between jobs: on every site checked, all jobs carry the same date. Pages have no JobPosting JSON-LD; the reader uses the schema.org tags in the HTML or the "Job Location" and "Posting Start Date" lines. Stored jobs are read again after 14 days, because some sites keep filled jobs in the sitemap. Jobs not reached wait for the next run and close nothing.

IDs: the number in the link. Newer sites' requisition numbers are stored as `req-{number}`, and a board never mixes the two. HCLTech, Wipro, Atos, LTIMindtree and NTT DATA stay on the older SAP SuccessFactors type; the form refuses their domains, because the two types number jobs differently and jobs would be stored twice.

Migration `20261230040000_sap_career_site.sql` (`sap_career_site_v1`). Checks: `npm run test:career-site`.

## Board and method status (22 December 2026)

Durga's model: a board is added (not verified), verified by a connection test, then connected once a real fetch works. It is disconnected only when it can't fetch its career page.

| Board status | When |
| --- | --- |
| Not verified | Added, or provider/region/identifier changed, and no test has passed. A failed test on a board that never worked stays here. |
| Verified | The connection test passed; no fetch yet (or the last fetch failed before this passing test). |
| Connected | The latest fetch worked (completed, or partial with jobs read). A passing test keeps it connected. |
| Disconnected | The latest fetch failed (any attempt, retries included), or a test failed after the board had worked. The next good fetch reconnects it. |

The status is derived by `public.board_status(connection_status, last_tested_at, last_successful_test_at, last_fetch_ok_at, last_failed_at)` (migration `20261222030000_board_status.sql`, `board_status_v1`). `company_boards.connection_status` still stores only the latest test result (untested, connected, failed); the fetch times live in `sync_board_settings` (new column `last_fetch_ok_at`, set by the worker on every completed or partial run; `last_failed_at` on every failed attempt). It is derived rather than stored because the sync worker may not write `company_boards` and each write there bumps the board version and adds an audit row. Changing provider, region or identifier now also clears `last_fetch_ok_at` and `last_failed_at`.

Fetching (scheduled, run-now, per-method run, manual Fetch/Import Jobs) takes every enabled board of an active company whose test once passed (`last_successful_test_at is not null`): verified, connected and disconnected boards, so a disconnected board keeps retrying. Not-verified boards are skipped.

Board list: `GET /api/admin/boards?status=not_verified|verified|connected|disconnected`; each board has `status`; summaries count the four statuses.

Method (ATS) status, one per row on the Dashboard and Fetch Methods: No boards; Connected if at least one board fetched in the last 24 hours (one working career page is enough); Disconnected only if boards were fetched in the last 24 hours and every one failed; with no fetch in 24 hours, Connected if any board ever fetched, else Verified if any board passed its test, else Not verified. The row also shows the companies count and the 24h ok · failed · not fetched counts.
