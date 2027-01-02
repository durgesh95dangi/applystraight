# External services and ATS connections

The application consumes public ATS listings, never an employer application-submission API. Resend sends identity email; Google Fonts supplies Inter. Cloudflare is the prepared web runtime adapter, not evidence of an existing production deployment.

## Provider contracts

| Provider     | Actual listing endpoint construction                                           | Mapping file                                                                  | Important distinctions                                                                                                           |
| ------------ | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Greenhouse   | https://boards-api.greenhouse.io/v1/boards/{token}/jobs           | [server/ats/extraction/greenhouse.ts](../server/ats/extraction/greenhouse.ts) | Jobs envelope; stable posting ID; entity-decoded content, offices/departments; do not substitute updated_at for publication date |
| Lever Global | https://api.lever.co/v0/postings/{site}?mode=json plus bounded pagination      | [server/ats/extraction/lever.ts](../server/ats/extraction/lever.ts)           | Array pages; text/categories/lists/hosted and apply URLs; supported salaryRange fields                                           |
| Lever EU     | https://api.eu.lever.co/v0/postings/{site}?mode=json plus bounded pagination   | Same lever adapter, explicit eu region                                        | Distinct hostname and board identity; do not silently use Global for EU                                                          |
| Ashby        | https://api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true | [server/ats/extraction/ashby.ts](../server/ats/extraction/ashby.ts)           | Published/listed postings, secondary locations, explicit workplace/employment/publication fields, base compensation tiers        |
| Greenhouse EU | https://boards-api.eu.greenhouse.io/v1/boards/{token}/jobs | greenhouse adapter, region eu | Since 14 Dec 2026; board pages on job-boards.eu.greenhouse.io |
| Workday | POST https://{host}.wd{N}.myworkdayjobs.com/wday/cxs/{tenant}/{site}/jobs (20 per page) + GET detail | [server/ats/extraction/workday.ts](../server/ats/extraction/workday.ts) | Since 14 Dec 2026; identifier {host}.wd{N}/{tenant}/{site}; POST built by workdayRequest in http.ts |
| Rippling | https://api.rippling.com/platform/api/ats/v2/board/{board}/jobs?groupJobsByLocation=true&page=0&pageSize=100 | [server/ats/extraction/rippling.ts](../server/ats/extraction/rippling.ts) | Since 14 Dec 2026; on api.rippling.com since 30 Dec 2026 (ats.rippling.com blocks servers). Dates and descriptions on boards of 150 jobs or fewer |
| Gem | https://api.gem.com/job_board/v0/{board}/job_posts/ | [server/ats/extraction/gem.ts](../server/ats/extraction/gem.ts) | Since 14 Dec 2026; Greenhouse-like, description inline |
| SAP Career Site | https://{careers domain}/sitemap.xml, then RSS, `/search/`, `/services/recruiting/v1/jobs` | [server/ats/extraction/successfactors-site.ts](../server/ats/extraction/successfactors-site.ts) | Since 30 Dec 2026 (local only). Identifier is the careers domain; India only; one request a second; robots.txt obeyed. The older `successfactors` type keeps its registered employers |

Canonical endpoint generation, URL patterns, supported regions and capabilities live in [src/shared/ats.ts](../src/shared/ats.ts) providers, boardConfig and apiEndpoint. The shared [server/ats/extraction/engine.ts](../server/ats/extraction/engine.ts) adapters registry drives extractJobs; connection testing uses [server/ats/tester.ts](../server/ats/tester.ts) testConnection. The connection-receipt module binds successful previews to actor/configuration.

## Extraction methods

Each provider has a method definition (endpoints, data, posting-date field, 24-hour strategy) in `src/shared/extraction-methods.ts`, shown at `/admin/methods`. Greenhouse is fully documented and incremental; see [Extraction methods](EXTRACTION-METHODS.md).

## HTTP, limits and failures

[server/ats/http.ts](../server/ats/http.ts) requestAtsJson restricts requests to registered provider hosts and verified employer search endpoints, HTTPS, no URL credentials/nonstandard ports, credentials omitted and redirects manual/blocked. It bounds time/bytes, validates status/content type/JSON and preserves Retry-After as structured retry information. Extraction has overall duration/page/identity limits and provider mappings distinguish excluded, skipped, invalid and complete snapshots. Interactive requests do not imply infinite retries; durable retry policy belongs to the synchronization worker. Provider rate limits are not treated as unlimited or guaranteed numerical quotas.

## Official documentation

Read on 6 December 2026 for contracts; that read is not a fresh live-company ingestion claim:

- [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html): public job GETs; application submission is a separate authenticated operation unused by DirectApply.
- [Lever postings API](https://github.com/lever/postings-api): public posting feeds and regional endpoint documentation.
- [Ashby public posting API](https://developers.ashbyhq.com/docs/public-job-posting-api): published jobs and optional compensation response.

Current code is authoritative for which fields/capabilities are consumed; provider documentation can evolve independently. Inspect the preserved field mapping documents before changing an adapter.

## Verified company history

[Sanitized live evidence](API-EXAMPLES/historical-company-verification.json) records actual historical Cloudflare, Spotify, Notion and Prima career/API verification with timestamps/status/counts. These were December 2–3 QA requests, not a guarantee those boards still behave identically. No live company requests or imported production records were needed for this documentation task.

Original private source captures are not copied. Public representative job samples and source-normalized comparisons are retained in [trace examples](API-EXAMPLES/historical-provider-traces.json). The per-stage lineage and its missing-evidence boundaries are explained in [10](10-COMPLETE-DATA-FLOW.md).

## Career source setup, 10 December 2026

Six registered SAP SuccessFactors employer profiles use HTML search or a read-only JSON search POST. The server derives the endpoint from the profile. Custom employer pages can expose hosted provider links through anchors, embedded boards or JSON. [20-employer source and coverage report](QA-REPORTS/SERVICE-EMPLOYER-CAREER-SOURCES.md).

Hexaware uses Oracle Recruiting site CX_1 on its registered Oracle host. The adapter queries recruitingCEJobRequisitions, reads TotalJobsCount and requisitionList, and validates page length before completing a snapshot.

## Capgemini country career feed, 10 December 2026

The India and US WordPress career pages are client-rendered front ends. Their public script calls `https://cg-jobstream-api.azurewebsites.net/api/job-search` with `country_code`, `page` and `size`. The inspected `in-en` and `us-en` feed counts were 930 and 599 results, respectively. DirectApply has a dedicated Capgemini Careers provider: paste each country's job-search URL into Add ATS Board, select the Capgemini company, verify the detected country code, test and save. Each country is a distinct board. India uses `/in-en/careers/join-capgemini/job-search/`; the US uses `/us-en/join-us/`. The adapter requests 100 records per page and maps stable job IDs, title, location, description, apply URL and contract type.

The inspected JSON has indexing timestamps (`updated_at`/`indexed_at`) but no verified posting date. The adapter deliberately leaves publication and source-update timestamps unavailable. Thus connection testing and extraction preview can work, and existing identities can receive source content updates, but unseen jobs remain excluded until the feed provides a trustworthy posting date. Do not treat feed indexing time as a posting date. The page's URL uses the `www.capgemini.com` locale path; the JSON API uses a separate, explicit allowlisted host.

Since 22 December 2026 Capgemini runs on the general **JSON API (custom)** method with a Capgemini preset (same feed, same mapping, no posting date); the dedicated Capgemini provider was removed the same day. JSON API boards are not on the host allowlist: their host must resolve to public addresses and the request is pinned to the checked address. See [Extraction methods](EXTRACTION-METHODS.md#json-api-custom-22-december-2026).

**HTML page (custom)** (22 December 2026): any employer careers page, read as plain HTML over https from a public host (DNS-checked, pinned address, ≤3 same-site redirects). robots.txt is fetched once per host per run and obeyed (user agent group DirectApply, else *). No API key or login; JobPosting JSON-LD or the board's CSS selectors. See [Extraction methods](EXTRACTION-METHODS.md#html-page-custom-22-december-2026).

## Top 100 tech hiring company intake, 10 December 2026

The user-provided 2026 plan was imported into the local company registry: 100/100 rows completed, 39 companies created, 61 reused without overwriting their fields, and 83 ATS boards configured (29 created, 54 reused). The plan's 88 listed Greenhouse/Ashby/Lever/SmartRecruiters companies reduce to 83 configured boards because five listed board identifiers already belong to other company records. Those five company profiles were retained without moving board ownership. Twelve other company profiles have no board because their listed provider is unsupported by the current adapter registry (Workday 7, Eightfold 2, Amazon 1, Google 1, Kraken 1). See [the intake QA report](QA-REPORTS/TOP-100-TECH-HIRING-IMPORT.md). The plan's open-job counts are source-document values, not a live scrape result.

Of the 83 configured boards, 81 verified connected. Palantir (Lever) and Saronic (Ashby) returned `RESPONSE_TOO_LARGE` under the connection tester's 5 MiB response cap and remain in worker retry. Do not increase that cap without assessing memory; extraction has a separate bounded budget. No sync run for the intake had started at the evidence snapshot, so fetched job totals are not yet established.

## 100 remote companies plan, 14 December 2026

Source: Notion "Extraction plan: 100 remote companies". Every board was re-checked live on 14 Dec 2026. 80 companies are in `outputs/remote-100/remote-100-import.csv` (Greenhouse 37 + EU 2, Ashby 27, Workday 7, Lever 2, Workable, SmartRecruiters, BambooHR, Rippling, Gem 1 each); all 80 rows pass `validateImportRow` (`.local-checks/remote100/verify-import-csv.ts`). Corrections to the plan: Spring Health moved to Ashby (board id is a UUID), Superhuman's Ashby board is "Superhuman Platform Inc", Nagarro's SmartRecruiters id is Nagarro1, Chegg's Workday tenant is osv_chegg, Bitso's BambooHR has 5 jobs. 20 left out with reasons in `outputs/remote-100/remote-100-skipped.csv`. Once-a-day schedule: `outputs/remote-100/remote-100-daily-schedule.sql` (fixed 09:00 Asia/Kolkata, run after the import; `-v reactivate=1` also reactivates listed companies the tech-only change turned off).

## Board reads for job ingestion

Lever Global and EU use 50 postings per page. Connection checks validate the first page and report its returned count. Extraction continues across pages and deduplicates by posting ID within each board. The public API has no documented posted-since filter or verified publication timestamp, so the admission policy skips unseen Lever jobs without a date. Existing Lever jobs can still receive updates.

Greenhouse scheduled sync, direct import and import forecast start with the lightweight listing without `content=true`. They request per-job details for tracked IDs and untracked listings with the active posting date. Role classification then uses full details, including description and department. The standalone extraction preview still requests full source records. Failed or budget-limited detail requests make the snapshot partial and protect the affected records from incomplete updates and missing-job reconciliation.

Ashby still requests the public board feed with compensation and maps `publishedAt` (last published) to the active posting date. Provider-specific extraction and date mapping for the other supported ATS feeds remain in their own adapters.

Before 09:00 Asia/Kolkata the eligible posting date is yesterday. From 09:00 it is today. An explicit date qualifies without a time. Timestamped postings use their Indian calendar date. Oracle PostedDate and supported SAP display dates can qualify. For compatibility with the PostgreSQL timestamp column, a date-only input is normalized to midnight UTC. That time is a storage convention. An indexing or modification date cannot substitute for the publication date.
