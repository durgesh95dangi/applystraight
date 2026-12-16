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
2. A job is new when its id is unseen. Unseen ids posted more than 30 days ago (7 days on a board's first sync, see `src/shared/jobs-discovery.ts`) are stale and excluded without a detail request.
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
| Descriptions | In the board response | In the account response | Detail request per posting, 8 at a time, before the role filter |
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
| List | `POST /wday/cxs/{tenant}/{site}/jobs`, body offset/limit, 20 per page, max 100 pages | `GET api/v2/board/{board}/jobs?page=&pageSize=100` | `GET api.gem.com/job_board/v0/{board}/job_posts/` | `GET boards-api.eu.greenhouse.io/v1/boards/{token}/jobs` |
| Detail | `GET /wday/cxs/{tenant}/{site}{externalPath}`, only for jobs posted in the last 30 days, 4 at a time | none | none (inline) | same as Greenhouse |
| Job id | requisition id (after the last `_` in externalPath) | UUID | Gem id | Greenhouse id |
| Posting date | detail `startDate`; else day-precision from "Posted N Days Ago" ("30+" = 31 days) | none (first_seen) | `first_published_at` | `first_published` |
| Workplace | `remoteType` | `locations[].workplaceType` | `location_type` | not provided |

Workday tenant: the API path uses the tenant name, which is usually the host with `-` as `_`. URL detection assumes that; if a connection test fails, copy the tenant from the site's own `/wday/cxs/...` request in browser dev tools and enter the identifier by hand.

Verification on 14 December 2026: tsc (with unused checks) passed; `.local-checks/remote100/verify-new-methods.ts` (mocked responses shaped like the live ones) checks detection, endpoints, the Workday POST paging and detail budget, and a run per method; the migration was applied on PostgreSQL 16 over the earlier provider-constraint migrations and accepted/rejected sample rows as expected. Live list calls were made from a browser for all 7 Workday sites, Rippling joinroot and Gem promptql; boards-api.eu.greenhouse.io could not be opened from that browser, so the EU boards were checked on job-boards.eu.greenhouse.io (Binance 237, Invisible 18). The first real runs happen after deploy.

Not built yet (companies from the same plan left out): iCIMS HTML lists (Yelp, PowerSchool, Cactus), Phenom (Circle), Manatal (Welocalize), a general Oracle Recruiting method (Akamai; today's Oracle adapter only serves Hexaware), page-data/HTML career sites (Revolut, Remote.com, Toptal, Surge AI, Automattic). See `outputs/remote-100/remote-100-skipped.csv`.

## Adding companies by method (15 December 2026)

Fetch Methods has an **Add companies** tab (`/admin/integrations/add`, [AddCompaniesPage.tsx](../src/admin/ats/AddCompaniesPage.tsx)). The admin picks a method, then uploads that method's Excel file or adds one company in a form.

- Methods with templates: Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Workday, Rippling, Gem, BambooHR ([src/shared/method-templates.ts](../src/shared/method-templates.ts)). Teamtailor and Recruitee have no verified sample rows yet; Oracle, SuccessFactors and Capgemini are employer-specific and stay under Boards.
- Template columns: Company name, Company website, the method's board link or ID (one column, either form), Region (only for methods with more than one region), then optional careers page, industry, headquarters country and notes. Sheet "{Method} companies" plus a "How to fill" sheet. Uploading another method's template is refused with a clear message. A UTF-8 .csv with the same headers also works. Limits: 500 rows, 2 MB.
- Sample files hold rows from the 100 remote companies plan whose boards answered live on 14 December 2026.
- Reading and writing .xlsx is done by [server/imports/xlsx.ts](../server/imports/xlsx.ts) (zip + XML, no new dependency).
- API ([server/ats/service.ts](../server/ats/service.ts), [server/imports/method-upload.ts](../server/imports/method-upload.ts)): `GET /api/admin/ats/methods/{provider}/template.xlsx|sample.xlsx`, `POST .../upload` (returns rows), `POST .../check` (10 rows: data rules, saved companies and boards, live `testConnection`; saves nothing), `POST .../add` (10 rows: creates the company if its domain is new, then the board with the test result).
- Results per row: Ready to add, Already set up, Needs a fix (stage: Data, Live test, Saved companies, or In this file for a repeated board). Failed rows can be downloaded as CSV with the reason; live-test failures can be re-checked.
- Check issues a signed receipt (5 minutes); add uses it or tests again. Provider slots are shared with the sync workers and do not wait, so a busy provider is retried for up to 60 seconds per row.

Verification on 15 December 2026: tsc with unused checks, eslint, prettier, design-token and admin-UI checks passed; vite build passed; templates round-tripped through openpyxl and LibreOffice; a `scripts/dev.mjs --test` run (mocked ATS replies) uploaded a mixed Greenhouse file, added 3 companies with connected boards, re-upload showed them as Already set up, and the one-company form worked. No live ATS calls were made from the test.
