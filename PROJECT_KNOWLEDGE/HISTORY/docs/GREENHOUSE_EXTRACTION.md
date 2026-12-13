# Historical document: docs/GREENHOUSE_EXTRACTION.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](GREENHOUSE_EXTRACTION.md.original.txt).

---

# Greenhouse extraction and temporary previews

## Administrator workflow

Open an active company, choose **ATS Configuration**, open the actions for an enabled, connected Greenhouse board and select **Fetch Jobs**. The same action is available in the global integrations list. Review the snapshot status and record counts, search the displayed postings by title or raw location, filter by department, and select a title to inspect its details or visit the official posting. Close the preview when finished. Lever and Ashby retain their Step 5 connection tests.

## Runtime and data flow

The React/Vite application calls `POST /api/admin/boards/{id}/extract` on the existing Cloudflare Worker. The JSON body contains the board’s integer `expected_version`. The handler verifies the Better Auth administrator session and request origin and reads the board and company from PostgreSQL. After provider I/O it rechecks the session, current role, company status, board status and version before returning any posting data.

The shared provider registry supplies the endpoint builder. The server’s extraction registry associates each supported provider with its envelope reader and job mapper. The engine owns fetching, bounded retries, timing, counts, warning aggregation and snapshot status. Greenhouse uses one public GET to `https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs?content=true`. Its published list contract includes descriptions, departments and offices. No list pagination parameter is documented. The engine checks the reported total when supplied. Greenhouse documents `first_published` in its job detail example, and both verified boards also returned it in the list. [Official Job Board API](https://docs.greenhouse.io/job-board.html#list-jobs)

| Provider fields                     | Shared extraction values                                            |
| ----------------------------------- | ------------------------------------------------------------------- |
| id, internal_job_id, requisition_id | String posting ID, optional source-internal ID and requisition ID   |
| title, location.name, language      | Title, raw location and source language                             |
| content                             | Original source HTML plus a derived plain-text description          |
| departments, offices, metadata      | Validated original entries, including provider fields on the server |
| absolute_url                        | Source and application links after HTTP(S) validation               |
| first_published, updated_at         | Separate optional UTC publication and update timestamps             |
| Request context                     | Company ID, board ID, provider and UTC extraction timestamp         |
| Other source fields                 | Original record retained only during the request                    |

Missing optional values remain null. Raw employment type, workplace type and salary are reserved for source-supported values. Warnings identify malformed optional fields. A missing or invalid posting ID or a blank title skips that row. The engine does not derive publication time from update or extraction time.

## Result and retention

The internal result includes a random extraction ID, UTC start and finish, elapsed milliseconds, HTTP status, received/extracted/skipped counts, warning count, a capped warning sample, sanitized error and snapshot completeness. A valid empty list succeeds with zero. Malformed rows, invalid optional fields, record-limit truncation or inconsistent provider totals mark a result partial. An invalid envelope, partial HTTP transfer or provider error yields a failed, incomplete snapshot. An unavailable source count is null.

The API returns an allowlisted projection. The first 100 extracted rows share a 512 KiB serialized row budget, plus a small summary. Each description is capped at 8,000 characters. Collections and individual fields are bounded, shortened fields are flagged and the interface shows how many rows are available for preview. Search and department filtering apply to those rows. The full extraction count and completeness describe processing before projection.

Step 7 extends the original reply-only retention with a private, bounded per-isolate source sample for normalization: at most 100 original rows / 1 MiB per entry, eight entries / 8 MiB serialized source data per isolate, five-minute access expiry. Entries are scoped to the application and administrator; expired entries are pruned on subsequent cache operations or isolate disposal. The extraction response adds only an opaque normalization preview ID, available row count and expiry. Raw provider payload/HTML never enter the response.

The authenticated tab holds the ordinary projection for five minutes and clears it on expiry, dismissal or page exit. Normalize Jobs uses the original private sample without another ATS request, then returns a separately bounded sanitized normalized preview. Current actor/company/board eligibility is checked again. A cache miss, eviction, different serverless instance or restart returns 410 and requires a new extraction; there is no implicit refetch. Responses remain no-store. Ordinary previews do not write jobs. Step 8's separate explicit import actions permanently store accepted records and the latest private payload; see [ingestion](../root/JOB_INGESTION.md). There is no shared cache service or browser local storage entry. The ordinary extraction UI renders text; the normalization UI renders only server-sanitized HTML. See [normalization schema](JOB_DATA_SCHEMA.md) for the retention boundary.

## Request and database boundaries

- Only official provider API origins generated from validated saved configuration are reachable. The shared HTTP client omits credentials, blocks redirects and partial HTTP responses, checks JSON content type, and bounds streamed bytes and time.
- Each extraction attempt has a 10-second I/O deadline and a 16 MiB decoded per-response limit (32 MiB aggregate across pages). The live Cloudflare response exceeded the former 8 MiB ceiling. At most 10,000 source records are processed. Up to one transient retry is allowed. A short provider delay can be honored inline. Longer delays are returned to the administrator and retained as a per-board cooldown, including a one-minute default for a 429 without a delay.
- PostgreSQL limits extraction requests to five per administrator and 25 globally in a minute, two concurrent extractions across instances, and one extraction per board. Transaction-scoped leases release on errors or disconnect. Connection-test counters and leases remain independent.
- Audit events store the actor, board, attempt or outcome and time. The additive `extraction_activity_v1` migration adds a restricted read function and partial index for the five latest extraction outcomes. Existing runtime grants on the audit table remain insert-only. The dashboard merges these events with recent company creation activity. Job metrics continue to show unavailable.
- The existing migration runner applies this change transactionally with `npm run db:migrate`. Apply it before deploying the updated dashboard to an existing environment.

## Verification evidence

Live runs on 30 November 2026 IST used the production extractor and real public API. Only aggregate observations were retained.

| Board      | HTTP | Received / extracted / skipped | Source metadata present | Descriptions / publication dates | Duration | Preview rows |
| ---------- | ---: | -----------------------------: | ----------------------: | -------------------------------: | -------: | -----------: |
| greenhouse |  200 |                    23 / 23 / 0 |                       0 |                          23 / 23 |   783 ms |           23 |
| tailscale  |  200 |                    87 / 87 / 0 |                      87 |                          87 / 87 |   592 ms |           63 |

Both snapshots completed with zero warnings. For example, the sanitized Tailscale summary contained `{"status":"success","http_status":200,"received":87,"extracted":87,"skipped":0,"warning_count":0,"snapshot_complete":true}`. Counts and elapsed times are observations from these requests. The dashboard does not use them as stored-job statistics.

A local 1,500-posting fixture of 3,411,815 bytes was processed in 64 ms elapsed using Node and a simulated provider. The preview contained 100 postings. Cloudflare documents 128 MB of isolate memory and 10 ms CPU per HTTP request on the Free plan. Network waiting and local elapsed time do not measure billed Worker CPU. Hosted CPU and memory headroom for the largest boards still require measurement. If larger boards exceed the host budget, move extraction to a bounded asynchronous execution environment in a subsequent phase. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)

## Changed files

| Area                                   | Files                                                                                                                                     |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Provider and extraction contracts      | `src/shared/ats.ts`, `src/shared/extraction.ts`, `server/ats/extraction/types.ts`                                                         |
| HTTP, mapping and projection           | `server/ats/http.ts`, `server/ats/tester.ts`, `server/ats/extraction/{greenhouse,engine,preview}.ts`                                      |
| Protected service, limits and auditing | `server/ats/{service,repository}.ts`, `server/ats/extraction/service.ts`, `server/{auth,security,companies}.ts`                           |
| Migration and dashboard                | `supabase/migrations/20261130010000_extraction_activity.sql`, `scripts/migrate.mjs`, `src/shared/companies.ts`, `src/admin/Dashboard.tsx` |
| Preview interface                      | `src/admin/ats/{BoardWorkspace,ExtractionDialog}.tsx`, `src/admin/ats/ats.css`                                                            |
| Tests and test harnesses               | `tests/{extraction,ats}.spec.ts`, `scripts/{dev,test-worker}.mjs`                                                                         |
| Documentation                          | `README.md`, `ARCHITECTURE.md`, `TASKS.md`, this report                                                                                   |
