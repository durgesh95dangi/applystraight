# Scan schedule: posting score, grades and two workers (15 Dec 2026)

Replaces the busy/normal/quiet/dormant tiers (JOB-PIPELINE.md) for deciding
when a company is scanned. Durga approved the design on 15 Dec 2026.

## Two lanes, two workers

| Lane | Worker (systemd) | Which companies | How often |
| --- | --- | --- | --- |
| Daily | `directapply-sync` (`npm run sync:worker`) | every active, enabled company | once per `daily_hours` (24) |
| Priority | `directapply-sync-priority` (`npm run sync:priority`, `sync-worker.mjs --priority`) | active, enabled companies graded A, B or C | A every 4 h, B every 8 h, C every 12 h |

- Each lane has its own pg-boss queue: `board-sync` and `board-sync-priority`.
  `sync_runs.lane` records which lane a run belongs to. A daily backlog can't
  delay busy companies.
- Each worker schedules only its own lane. If the priority worker is down,
  its companies still get the daily scan.
- No double scans: a priority scan pushes that company's daily scan a full
  cycle out, and the daily lane skips any company with a completed scan in
  the last 90% of `daily_hours` (so a Sync Now also counts). Only one run
  per board can be active at a time (`sync_one_active_board`).
- Inactive companies are excluded from both lanes.
- The daily worker also runs admin tasks, classification and maintenance,
  including the hourly grade refresh. The priority worker only scans.
- Concurrency: `concurrency` (3) for the daily worker, `priority_concurrency`
  (2) for the priority worker. Admin tasks count against the daily limit.
- Manual Sync Now goes on the daily lane at priority 100 (jumps that queue).
- Companies on "Fixed daily times" keep their wall-clock daily scan and can
  still get priority scans from their grade.

## Posting score and grade

`directapply_auth.refresh_company_grades()` (migration
`20261215020000_posting_score_two_workers.sql`), run hourly by the daily
worker and after saving the settings:

- Score = 3 × new jobs first seen in the last 7 days + 2 × days 8–14 + 1 ×
  days 15–30. New = non-baseline `job_listings` rows, by `first_seen_at`.
- Grade: A if score ≥ `grade_a_score` (30), B ≥ `grade_b_score` (12),
  C ≥ `grade_c_score` (4), else D (daily scan only).
- A company only drops a grade once its score is below 80% of its current
  grade's cutoff (stops flapping).
- Burst: `burst_jobs` (3) or more new jobs in the last 24 hours with none in
  the 30 days before lifts the company to at least grade B for `burst_days`
  (3). `score_grade` is the grade from the score; `grade` includes the boost.
- A company that moves up a grade (or into A–C) is rescanned within 30
  minutes; one that drops to D leaves the priority lane.
- Admins can pin a grade per company (Frequency: "Always grade A" … "Always
  grade D"); `grade_override` wins over the score. Old tier pins were mapped:
  busy → B, normal → C, quiet/dormant → D.

Columns on `company_sync_schedules`: `posting_score`, `score_grade`, `grade`,
`grade_override`, `boost_until`, `new_jobs_7d`, `new_jobs_30d`,
`grade_updated_at`, `priority_next_run_at`, `priority_last_queued_at`. The old
`tier*` columns are kept but no longer used for scheduling.

## Settings

Stored in `sync_settings.configuration` (defaults in `src/shared/sync.ts`):
`daily_hours`, `grade_a_hours`, `grade_b_hours`, `grade_c_hours`,
`grade_a_score`, `grade_b_score`, `grade_c_score`, `priority_concurrency`,
`burst_jobs`, `burst_days`. Cutoffs must fall from A to C, and cycles must
grow from A to C and stay below `daily_hours`.

## Admin

- Synchronization → Overview → "Scan schedule": edit the settings above and
  see how many active companies are in each grade
  (`GET/PATCH /api/admin/sync/scan-schedule`).
- Companies list: "Grade · score" column, "Scan grade" filter, "Highest
  posting score" sort (`grade` and `sort=score_desc` query parameters).
- Company → Synchronization: grade, score, new jobs in 7/30 days, next daily
  and next priority scan, and the grade pin.

## Deploy

`scripts/deploy/release.sh` creates `directapply-sync-priority.service` from
the `directapply-sync` unit (adds `--priority`) on first run, then restarts
both workers. The server runs `bin/release.sh` from the previous release, so
the priority worker first starts on the deploy after this change ships. To
start it on the first deploy, run once on scraper-1 after the release is live:

```
sudo sed -e '/^ExecStart=/ s#sync-worker\.mjs#sync-worker.mjs --priority#' \
  -e 's#^Description=.*#Description=ApplyStraight priority sync worker#' \
  "$(systemctl show -p FragmentPath --value directapply-sync)" \
  | sudo tee /etc/systemd/system/directapply-sync-priority.service
sudo systemctl daemon-reload
sudo systemctl enable --now directapply-sync-priority
```

`rollback.sh` leaves the priority worker stopped when rolling back to a
release without the priority lane (older code would ignore `--priority` and
run a second full worker).

## Tests

`npm run test:scan-lanes` (`scripts/verify-scan-lanes.mjs`, 10 checks: score
weights, grades, 80% rule, burst, upgrade rescan, pins, priority lane only
A–C and active, daily lane skips scanned companies, each worker runs only its
lane). `npm run test:sync` has a new check: the daily lane skips a company
scanned this cycle.
