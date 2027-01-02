# Workers, queues and synchronization

Start the independent Node process with npm run sync:worker and private SYNC_DATABASE_URL. npm run sync:scheduler invokes the same entry point with --scheduler. A normal worker also schedules/dispatches within its loop; database locks/unique intents prevent duplicate execution when processes coexist. Do not assume a separate scheduler must always be deployed twice or that Cloudflare request workers can host these perpetual loops.

## Queue contracts

| Queue / intent | Producer | Consumer / handler | Payload and effects |
| --- | --- | --- | --- |
| board-sync / sync_runs | Company schedule, company Sync Now, or provider-wide ATS run-now action | createSyncWorker dispatch/claim/processTask/settle | run_id; board config/context, fenced attempt, shared extraction/normalization/upsert, observations/lifecycle/history |
| admin-operations / admin_tasks | Confirmed imports and administrative operations | createOperationsWorker dispatch/tick | task identity; validated stored payload, chunks, actor rechecks, retry and result/audit |
| Classification queue / classification_tasks | Shared job persistence, explicit backfills/reprocess, and version-aware stale-job discovery | createClassificationWorker dispatch/tick | Job/task identity; deterministic classify, evidence/mappings/skills, protected overrides. Each worker sweeps stale active jobs in bounded slices after classification configuration changes. |

The exact classification queue name is exported as classificationQueue by server/intelligence/worker.ts; exact producer/consumer symbols and SQL dependencies are in the source inventory. The persistence intent is separate from pg-boss message binding so interrupted dispatch can recover idempotently.

## Automatic taxonomy refresh

Administrator edits to classification configuration increment the shared classification version. The classification worker discovers active jobs with no classification or an older taxonomy version, then queues up to 100 per dispatch. A per-worker version marker prevents a full stale-job scan on every polling tick; a process restart resumes by selecting only jobs still stale. `FOR UPDATE SKIP LOCKED` coordinates discovery among concurrent workers. Existing role mappings remain until each job is reprocessed, so customer results update progressively. The explicit backfill UI remains for administrator-selected scope previews and manual recovery. Customer visibility still requires publication and all customer eligibility checks.

## Scheduling and defaults

Company daily schedule defaults are enabled, Asia/Kolkata, 09:00 and 21:00; these are seed/input defaults, not a claim every existing company uses them. Scheduling moved to company schedules; the per-board sync read endpoint explicitly tells mutations to use the company endpoint.

The admin company-row action queues all enabled, connected boards belonging to one active company. The dashboard ATS action performs a set-based enqueue for every enabled, connected board of that provider associated with active companies. It records one sync event per board, raises each run to manual priority, and returns board/company counts; scraping continues through the regular workers. Provider-wide actions are rate-limited to one request per administrator/provider each minute. Failed or unverified boards, disabled boards, and inactive companies are excluded.

syncDefaults in src/shared/sync.ts: poll 60 seconds, global concurrency 3, provider concurrency 2, request timeout 10 seconds, maximum attempts 4, missing confirmations 2 plus six hours, mass-disappearance threshold 50 percent, publication policy draft, empty-snapshot protection true, run history 30 days (`retention_days`), sync events and per-run results 14 days (`log_retention_days`) and jobs 30 days after posting (`job_keep_days`); all three since 30 December 2026. Initial retry delays are 5/15/60 minutes, subject to validated settings and provider Retry-After. Current database settings override defaults. On 10 December 2026 the local database global publication policy was set to `auto`; configured boards use `inherit`, so new jobs from those syncs use automatic publication gates.

Automatic publication runs after effective values are refreshed and lifecycle reconciliation completes. It applies only to jobs created by that sync and requires active source state, `effective_publication_valid`, no administrator block, no duplicate suppression and no administrator edit. It does not promote existing drafts retroactively. New ATS identities must still pass the fixed 9 AM Asia/Kolkata admission window and enabled role rules before persistence; existing identities continue update/reopening checks. The 20 existing Product Designer records initially remained drafts after the global setting changed. A later eligibility check passed all 20 through the normal audited management publication action; they are now customer-eligible.

scripts/sync-worker.mjs uses a pool maximum of 24, sets role directapply_worker, heartbeats every 15 seconds and drains bounded work after SIGTERM/SIGINT. Configure host shutdown grace and connection budgets deliberately. sync:health checks active heartbeats, expired attempts and scheduler recency; it does not certify external alert delivery or backup success.

## Top 100 company intake, 10 December 2026

All 100 planned companies completed the administrative import. Of 83 associated boards, 81 connected successfully; two verification tasks remain in retry with `RESPONSE_TOO_LARGE` (Palantir/Lever and Saronic/Ashby). The shared connection tester defaults to a 5 MiB maximum response while extraction has a separate 16 MiB bound; retain both limits unless measured payload behavior justifies a safe adjustment. The import added no immediate sync run. Newly created companies receive the normal Asia/Kolkata 09:00/21:00 schedule, while existing schedules are preserved. At the evidence check, sync health was healthy with one active worker, five sync tasks in backlog and zero expired attempts. Detailed counts and provider gaps: [Top 100 intake QA](QA-REPORTS/TOP-100-TECH-HIRING-IMPORT.md).

## Safety and recovery

Durable intents, pg-boss claims, distributed board/provider/global limits, advisory locks and fenced attempt IDs prevent concurrent stale writes. Source jobs preserve identity/discovery and active overrides. Complete snapshots can advance absence reconciliation; partial/failed responses cannot confirm missing-job closure. Empty/mass-reduction anomalies need configured confirmation/approval. Reappearing identities reopen source state while visibility, duplicate suppression and corrections remain independent.

Run history, observations, results, worker heartbeat and operational alerts make failures inspectable. Explicit cancel/retry/approval/priority calls are administrator-protected. Repeated failure eventually produces a failed task rather than unlimited hidden retries. Adding workers requires measured connection/provider capacity and recovery tests; increasing process count is not proof of throughput.

Temporary previews, import artifacts, queue/history and log retention are bounded operational policies. `sync_observations` and `sync_job_results` are cleaned per old run (`pruneRunRows` in server/sync/worker.ts): 200 runs and at most 5,000 rows per table in each pass, about once a minute. `directapply_auth.prune_sync_runs` then deletes old runs, their ingestion run and queue row, 500 looked at per pass; a run that a job or job history still points to stays. In December 2026 scans added about 1.1 million observations a day, close to the old limit; observations are no longer written since 29 December 2026. Jobs are deleted 30 days after posting (see [Job pipeline](JOB-PIPELINE.md)); no other deletion of saved references or required audit records is authorized by this handbook.


```mermaid
flowchart TB
 due["Due company or Sync Now"]:::worker --> enqueue[(Persist eligible board task)]:::db
 enqueue --> claim["Worker claims fenced attempt"]:::worker
 claim --> fetch["Shared extraction adapters"]:::external
 fetch --> state{Complete valid snapshot?}:::service
 state -->|No| partial["Record error or partial valid ingestion; no missing closure"]:::error
 state -->|Yes| ingest["Normalize and idempotently upsert"]:::service
 ingest --> anomaly{Mass disappearance or empty anomaly?}:::service
 anomaly -->|Yes| protect["Await configured confirmation or approval"]:::error
 anomaly -->|No| lifecycle["Reconcile missing closed reopened states"]:::service
 protect --> history[(Sync history and alerts)]:::db
 lifecycle --> history
 partial --> history
 classDef ui fill:#e7f0ff,stroke:#4d7ec4,color:#111;
 classDef service fill:#f0e8fc,stroke:#8d72ab,color:#111;
 classDef external fill:#fff0e1,stroke:#bc8650,color:#111;
 classDef db fill:#e4f3e8,stroke:#62a47c,color:#111;
 classDef worker fill:#fff4d5,stroke:#c2a45b,color:#111;
 classDef error fill:#fbe7e7,stroke:#bd6b6b,color:#111;
 classDef infra fill:#eceff2,stroke:#87929d,color:#111;
```

## Greenhouse incremental runs

Scheduled Greenhouse syncs skip tracked active jobs whose `updated_at` is unchanged: they are observed but neither re-fetched nor re-ingested. Each such run records an `extraction.incremental` event with listed, new-in-window, outside-window, unknown-date, skipped, refreshed and detail-request counts. See [Extraction methods](EXTRACTION-METHODS.md).

## Posting dates

> Superseded on 11 December 2026: newness is by unseen job ID and the posting date is only a 30-day (7-day baseline) staleness filter; unknown dates are admitted. See [JOB-PIPELINE.md](JOB-PIPELINE.md). The text below describes the earlier 09:00 IST window.

Before 09:00 Asia/Kolkata the eligible posting date is yesterday. From 09:00 it is today. An explicit date qualifies without a time. Timestamped postings use their Indian calendar date. Unseen jobs with unknown dates are skipped. Existing board and external job ID pairs continue through ordinary update and reopening checks regardless of posting date. Exclusions are counted before normalization. Workers use the full set of observed identities for closure checks. Greenhouse supplies first_published when available. Ashby publishedAt describes the last publication and can include republication. The public Lever adapter has no verified publication timestamp. Extraction previews still show the source listing.

The Cloudflare Greenhouse board returned separate first_published and updated_at fields. Lever's public response included createdAt on the leverdemo and palantir boards. Their hosted JobPosting metadata provided a day without a time. DirectApply leaves the Lever publication timestamp unknown. [Greenhouse board response](https://boards-api.greenhouse.io/v1/boards/cloudflare/jobs) · [Lever public posting fields](https://github.com/lever/postings-api#get-a-list-of-job-postings) · [Ashby publication field](https://developers.ashbyhq.com/docs/public-job-posting-api)

The Greenhouse worker reads the lightweight board listing and fetches job detail for known IDs or listings within the posting window. It keeps observed IDs for the entire listing for lifecycle checks. A failed detail request makes the snapshot partial. Lever reads 50 postings per page and uses the same stable IDs and completeness checks. Ashby continues to apply its mapped publication date to the shared window.

## Role checks for new jobs

Each ingestion loads the current taxonomy. Known board and external job ID pairs proceed directly to update checks. Unseen jobs with an eligible posting date pass through the shared classifier using title, description, department, company and provider. An assigned import-enabled role admits the job. Review outcomes increment both excluded_records and role_review_exclusions. Workers reconcile the full set of observed source IDs, including IDs excluded from import.

## Career source setup, 10 December 2026

The SAP adapter pages through registered employer HTML or JSON listings within the shared extraction budget. A partial traversal cannot reconcile missing jobs. The adapter accepts ISO dates and English month-name dates such as Dec 10, 2026. Ambiguous numeric display dates are skipped.

## SAP Career Site boards (30 December 2026)

A run lists the whole site in one request and then reads job pages for up to 120 seconds at one request a second, so a large site's first jobs arrive over several runs. The worker saves the page results (`saveSiteChecks`) after storing the jobs. If storing any job failed, India results are left out, so those pages are read again.
