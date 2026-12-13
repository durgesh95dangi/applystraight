# Historical document: docs/FINAL_ADMIN_QA_REPORT.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](FINAL_ADMIN_QA_REPORT.md.original.txt).

---

# Final administrator QA — Steps 1–12

3 December 2026 (Asia/Kolkata). Executed 2–3 December; structured evidence timestamps use UTC.

**GO — ready for customer application development.** The independent final audit executed the actual administrator journey, three live ATS providers (plus Lever EU), permanent storage, source/DB/UI reconciliation, browser-independent workers, automatic scheduling, controlled failures/lifecycle and security. All six discovered product defects were fixed and retested. This replaces the earlier Step12 summary for final acceptance.

## Execution and decision

| Metric                                   | Final result                                                                        |
| ---------------------------------------- | ----------------------------------------------------------------------------------- |
| Automated cases executed                 | 212                                                                                 |
| Passed / failed / blocked / not executed | 212 / 0 / 0 / 0                                                                     |
| Pass rate/denominator                    | 100%: 208 final desktop/mobile regressions + four independent live acceptance specs |
| Additional assertions                    | 28 nested journey checks, 64 controlled groups, 40 samples / 800 field comparisons  |
| Product defects                          | 6 discovered/fixed; 0 remaining                                                     |
| Discovery severity                       | P0=0, P1=2, P2=1, P3=3                                                              |

Targeted diagnostic reruns and nested assertions are excluded from the212 denominator. Initial failures remain retained, including real provider/location defects and later harness timeouts/dynamic-import failure. No assertions were removed or security/provider limits disabled. The final full run has no retries/skips.

After the final mobile column-width fix, all ten affected company regressions and the actual visual checks passed. The production bundle and emitted Worker were rebuilt and verified after that fix.

## Phase results

| Step | Executed coverage                                                             | Evidence family                                          | Result |
| ---- | ----------------------------------------------------------------------------- | -------------------------------------------------------- | ------ |
| 1    | Project/runtime, database migrations and emitted production Worker            | auth, companies, worker smoke                            | Passed |
| 2    | Actual signup/verification/login, passwords, profile isolation and revocation | auth, live-security                                      | Passed |
| 3    | Navigation, keyboard/focus, loading/errors and six viewport widths            | admin-foundation, live journey                           | Passed |
| 4    | Create/edit, validation, duplicates, activation, search/filter/pagination     | companies, FQA-COMPANY                                   | Passed |
| 5    | Multiple boards, detection/manual config, connection, global/EU and SSRF      | ats, FQA-BOARD                                           | Passed |
| 6    | Live Greenhouse extraction, mapping/timestamps, HTML and failure bounds       | extraction, FQA-EXTRACT-cloudflare                       | Passed |
| 7    | Versioned rules/taxonomy, all normalization modules, Playground and review    | normalization, reconciliation                            | Passed |
| 8    | Storage/relations, exact deduplication, hashes, dates and repeated imports    | ingestion, clean-csv, reconciliation                     | Passed |
| 9    | Manual jobs, publication/visibility, overrides, duplicates, review and bulk   | job-management, FQA-MANUAL/PUBLISH/OVERRIDE              | Passed |
| 10   | Live Lever global/EU and Ashby shared extraction/normalization/import         | providers, Spotify/Notion/Prima journey                  | Passed |
| 11   | Independent queue/workers, automatic scheduler, lifecycle, failures/crashes   | sync, verify-sync, real-scheduler                        | Passed |
| 12   | CSV, monitoring/alerts, users/settings/audit, exports and maintenance         | admin-completion, verify-admin-completion, live-security | Passed |

## Actual companies

| Company / provider             | HTTP / preview jobs | Import new / updated / unchanged | Stored / unique identities | Independent sync         | Reconciliation                |
| ------------------------------ | ------------------- | -------------------------------- | -------------------------- | ------------------------ | ----------------------------- |
| Cloudflare / greenhouse global | 200 / 547           | 0 / 0 / 547                      | 548 / 548                  | completed; 547 unchanged | 10 samples; 200 checks passed |
| Spotify / lever global         | 200 / 104           | 0 / 0 / 104                      | 105 / 105                  | completed; 103 unchanged | 10 samples; 200 checks passed |
| Notion / ashby global          | 200 / 179           | 0 / 0 / 179                      | 179 / 179                  | completed; 179 unchanged | 10 samples; 200 checks passed |
| Prima / lever eu               | 200 / 90            | 0 / 0 / 90                       | 90 / 90                    | completed; 90 unchanged  | 10 samples; 200 checks passed |

Counts are timestamped employer snapshots. Boards changed during QA; retained historical jobs can exceed a later API snapshot. Exact board/external identities remain unique. The live and reconciliation reports contain endpoints, source fields and run IDs.

## Functional and security results

Every required module has executed evidence: companies, multiple boards, previews, rules/Playground, storage, manual jobs, publication, overrides, duplicates/review, queue/scheduler, monitoring/alerts, users/settings/audit, exports and maintenance. An actual verified regular account received403 on ten admin paths, could not escalate, and lost its session on suspension. Controlled tests additionally exercise CSRF/SSRF/XSS/injection, privilege boundaries, outages and crash recovery.

## Fixed defects

| ID      | Severity | Finding                                                                   | Result             |
| ------- | -------- | ------------------------------------------------------------------------- | ------------------ |
| FQA-001 | P1       | Nullable Ashby isRemote marks otherwise complete Notion snapshots partial | Fixed and retested |
| FQA-002 | P1       | Cloudflare published jobs response exceeds default extraction budget      | Fixed and retested |
| FQA-003 | P3       | Shared preview labels Lever/Ashby as Greenhouse                           | Fixed and retested |
| FQA-004 | P2       | Ambiguous state suffix MA is misread as country Morocco                   | Fixed and retested |
| FQA-005 | P3       | User action lacks explicit completion status                              | Fixed and retested |
| FQA-006 | P3       | Mobile company names wrap into single-letter columns                      | Fixed and retested |

## Measured capacity

| Stored jobs | New rows | Ingestion | Rows/s | Peak RSS | List/search/filter/page                    | Six concurrent |
| ----------- | -------- | --------- | ------ | -------- | ------------------------------------------ | -------------- |
| 10000       | 10000    | 24.84s    | 403    | 364.9MiB | 47.73ms / 110.27ms / 107.13ms / 40.39ms    | 279ms          |
| 50000       | 40000    | 53.16s    | 752    | 375.5MiB | 384.55ms / 512.12ms / 1439.71ms / 289.28ms | 1042ms         |
| 100000      | 50000    | 175.50s   | 285    | 380.1MiB | 571.77ms / 762.13ms / 3650.17ms / 509.46ms | 1481ms         |

At100k jobs the combined filter took3.65s; largest benchmark process RSS was about380MiB. CSV profiles through10k rows all passed. These are local measurements, not hosted SLA certification.

## Evidence and deliverables

[Cases](QA_TEST_CASES_STEPS_1_12.md), [traceability](../../../HISTORY/docs/PRD_TRACEABILITY_MATRIX.md), [live APIs](LIVE_ATS_API_VERIFICATION.md), [reconciliation](SOURCE_TO_DATABASE_RECONCILIATION.md), [admin journey](ADMIN_E2E_TEST_REPORT.md), [security](SECURITY_TEST_REPORT.md), [performance](PERFORMANCE_TEST_REPORT.md), [bugs](BUG_REPORT.md), [customer readiness](CUSTOMER_APPLICATION_READINESS.md).

Sanitized artifacts are under ../qa/evidence/final-admin/: screenshots, action trace, console/network results, command logs, read-only SQL checks, source fields and run/task/worker IDs. Private credentials/keys/raw traces/source bodies stay outside the repository. Both web apps/workers and the isolated PostgreSQL cluster restarted with identical permanent-data/settings hashes.

## Remaining limitations

No mandatory local acceptance test remains blocked or unexecuted. Controlled snapshots are necessary to force missing/closed/reopened, outage and concurrency scenarios; live employer postings were never altered. The scheduler test advances only next_sync_at and retains the production minimum interval. Public APIs can change/transiently fail. Synthetic local100k load does not certify hosted CPU/memory, percentile latency, backup/restore or external supervision. Hosted TLS/secrets/resource sizing remain deployment gates. MFA and customer features remain intentionally deferred. No Step13 was started.

## Final commands

| Check                        | Exact command                                                                   | Started UTC              | Duration | Exit/result          |
| ---------------------------- | ------------------------------------------------------------------------------- | ------------------------ | -------- | -------------------- |
| regression-accepted          | npm test                                                                        | 2026-12-03T02:46:13.813Z | 338.87s  | 0 / 208 cases passed |
| auth-isolation-retest        | npm test -- --grep two verified users --repeat-each=2                           | 2026-12-02T17:39:12.305Z | 29.23s   | 0 / 4 cases passed   |
| live-journey-final           | npm run test:final-admin -- --grep FQA-LIVE                                     | 2026-12-02T17:31:54.918Z | 211.20s  | 0 / 1 cases passed   |
| clean-csv-browser            | npm run test:final-admin -- --grep FQA-CSV-CLEAN                                | 2026-12-02T16:23:08.237Z | 67.86s   | 0 / 1 cases passed   |
| live-security-verified       | npm run test:final-admin -- --grep FQA-SECURITY                                 | 2026-12-02T17:27:33.889Z | 8.14s    | 0 / 1 cases passed   |
| real-scheduler               | npm run test:final-admin -- --grep FQA-SCHEDULER                                | 2026-12-02T17:33:00.331Z | 8.47s    | 0 / 1 cases passed   |
| final-types                  | npm run typecheck                                                               | 2026-12-03T02:48:48.218Z | 9.18s    | 0 / completed        |
| final-lint-pass              | npm run lint                                                                    | 2026-12-03T02:56:45.625Z | 7.84s    | 0 / completed        |
| emitted-worker-release       | npm run test:worker                                                             | 2026-12-03T02:53:30.813Z | 17.76s   | 0 / completed        |
| dependency-audit             | npm audit --json                                                                | 2026-12-02T08:39:12.323Z | 1.34s    | 0 / completed        |
| source-db-ui-release         | node --experimental-strip-types scripts/final-qa-reconciliation.mjs             | 2026-12-03T02:45:43.080Z | 42.37s   | 0 / completed        |
| synchronization              | node --experimental-strip-types scripts/verify-sync.mjs                         | 2026-12-02T08:34:32.362Z | 8.05s    | 0 / completed        |
| administration               | node --experimental-strip-types scripts/verify-admin-completion.mjs             | 2026-12-02T08:34:34.683Z | 5.32s    | 0 / completed        |
| csv-benchmark                | node --experimental-strip-types scripts/verify-admin-completion.mjs --benchmark | 2026-12-02T08:35:29.744Z | 64.93s   | 0 / completed        |
| load-benchmark               | node --experimental-strip-types scripts/final-qa-load.mjs                       | 2026-12-02T16:17:16.390Z | 271.55s  | 0 / completed        |
| live-baselines-final         | node --experimental-strip-types scripts/final-qa-baselines.mjs                  | 2026-12-02T08:39:52.176Z | 9.29s    | 0 / completed        |
| restart-persistence-verified | node scripts/final-qa-restart.mjs                                               | 2026-12-03T02:41:56.663Z | 16.18s   | 0 / completed        |
| deployment-dry-run           | npm run deploy:check                                                            | 2026-12-03T02:46:23.995Z | 11.53s   | 0 / completed        |
| responsive-company-retest    | npm test -- tests/companies.spec.ts                                             | 2026-12-03T02:51:55.919Z | 62.49s   | 0 / 10 cases passed  |
| final-visual-checks          | node scripts/final-qa-screens.mjs                                               | 2026-12-03T02:54:21.554Z | 6.41s    | 0 / completed        |
| restart-persistence-release  | node scripts/final-qa-restart.mjs                                               | 2026-12-03T02:52:23.840Z | 16.01s   | 0 / completed        |
