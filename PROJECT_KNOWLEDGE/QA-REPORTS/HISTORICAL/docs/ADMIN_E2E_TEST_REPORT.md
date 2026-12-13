# Historical document: docs/ADMIN_E2E_TEST_REPORT.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](ADMIN_E2E_TEST_REPORT.md.original.txt).

---

# Actual administrator end-to-end acceptance

3 December 2026 (Asia/Kolkata). Executed 2–3 December; structured evidence timestamps use UTC.

Four live specs passed: multi-provider journey, clean CSV, real-user security and actual automatic scheduling. Two isolated apps5175/5176 use real PostgreSQL55447 with separate databases, restricted web/worker roles and independent Node workers. Existing development data/accounts were preserved.

| ID                     | Expected behavior                                                                                            | Result | Evidence                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ | ------ | -------------------------------------------------- |
| FQA-LOGIN              | Verified administrator dashboard and persistent session                                                      | Passed | qa/evidence/final-admin/FQA-LOGIN.png              |
| FQA-COMPANY-cloudflare | One active company with correct domain and actual persistent identity                                        | Passed | qa/evidence/final-admin/FQA-COMPANY-cloudflare.png |
| FQA-BOARD-cloudflare   | Correct provider, region, identifier and connected persisted board                                           | Passed | qa/evidence/final-admin/FQA-BOARD-cloudflare.png   |
| FQA-EXTRACT-cloudflare | Complete source snapshot, valid preview and normalized data without fabricated optional fields               | Passed | qa/evidence/final-admin/FQA-EXTRACT-cloudflare.png |
| FQA-IMPORT-cloudflare  | Actual accepted source jobs permanently stored with correct company and board                                | Passed | qa/evidence/final-admin/FQA-IMPORT-cloudflare.png  |
| FQA-COMPANY-spotify    | One active company with correct domain and actual persistent identity                                        | Passed | qa/evidence/final-admin/FQA-COMPANY-spotify.png    |
| FQA-BOARD-spotify      | Correct provider, region, identifier and connected persisted board                                           | Passed | qa/evidence/final-admin/FQA-BOARD-spotify.png      |
| FQA-EXTRACT-spotify    | Complete source snapshot, valid preview and normalized data without fabricated optional fields               | Passed | qa/evidence/final-admin/FQA-EXTRACT-spotify.png    |
| FQA-IMPORT-spotify     | Actual accepted source jobs permanently stored with correct company and board                                | Passed | qa/evidence/final-admin/FQA-IMPORT-spotify.png     |
| FQA-COMPANY-notion     | One active company with correct domain and actual persistent identity                                        | Passed | qa/evidence/final-admin/FQA-COMPANY-notion.png     |
| FQA-BOARD-notion       | Correct provider, region, identifier and connected persisted board                                           | Passed | qa/evidence/final-admin/FQA-BOARD-notion.png       |
| FQA-EXTRACT-notion     | Complete source snapshot, valid preview and normalized data without fabricated optional fields               | Passed | qa/evidence/final-admin/FQA-EXTRACT-notion.png     |
| FQA-IMPORT-notion      | Actual accepted source jobs permanently stored with correct company and board                                | Passed | qa/evidence/final-admin/FQA-IMPORT-notion.png      |
| FQA-COMPANY-prima      | One active company with correct domain and actual persistent identity                                        | Passed | qa/evidence/final-admin/FQA-COMPANY-prima.png      |
| FQA-BOARD-prima        | Correct provider, region, identifier and connected persisted board                                           | Passed | qa/evidence/final-admin/FQA-BOARD-prima.png        |
| FQA-EXTRACT-prima      | Complete source snapshot, valid preview and normalized data without fabricated optional fields               | Passed | qa/evidence/final-admin/FQA-EXTRACT-prima.png      |
| FQA-IMPORT-prima       | Actual accepted source jobs permanently stored with correct company and board                                | Passed | qa/evidence/final-admin/FQA-IMPORT-prima.png       |
| FQA-PUBLISH            | Visibility and customer eligibility follow verified effective data                                           | Passed | qa/evidence/final-admin/FQA-PUBLISH.png            |
| FQA-OVERRIDE           | Source original unchanged and effective title corrected                                                      | Passed | qa/evidence/final-admin/FQA-OVERRIDE.png           |
| FQA-MANUAL             | Manual source identity remains distinct and lifecycle works                                                  | Passed | qa/evidence/final-admin/FQA-MANUAL.png             |
| FQA-SYNC-cloudflare    | Persistent task completes with no duplicate identities and corrections retained                              | Passed | qa/evidence/final-admin/FQA-SYNC-cloudflare.png    |
| FQA-SYNC-spotify       | Persistent task completes with no duplicate identities and corrections retained                              | Passed | qa/evidence/final-admin/FQA-SYNC-spotify.png       |
| FQA-SYNC-notion        | Persistent task completes with no duplicate identities and corrections retained                              | Passed | qa/evidence/final-admin/FQA-SYNC-notion.png        |
| FQA-SYNC-prima         | Persistent task completes with no duplicate identities and corrections retained                              | Passed | qa/evidence/final-admin/FQA-SYNC-prima.png         |
| FQA-STABILITY          | No duplicate identity or discovery-date change; correction/manual state preserved                            | Passed | qa/evidence/final-admin/FQA-STABILITY.png          |
| FQA-CSV-REPEAT         | No duplicate companies boards or jobs; accurate reused counts                                                | Passed | qa/evidence/final-admin/FQA-CSV-REPEAT.png         |
| FQA-MODULES            | Functional protected pages, consistent real counts, no obsolete placeholders or horizontal viewport overflow | Passed | qa/evidence/final-admin/FQA-MODULES.png            |
| FQA-LOGOUT             | Session no longer authorizes administrator APIs                                                              | Passed | qa/evidence/final-admin/FQA-LOGOUT.png             |

## Clean CSV and independent tasks

Fixture: ../qa/fixtures/real-companies.csv. Empty second database:three companies/boards created, actual Greenhouse/Lever/Ashby jobs imported by independent worker after browser closure. Repeat:zero new companies/boards, three of each reused. [evidence](../../../../qa/evidence/final-admin/clean-csv.json). Mixed invalid/conflicting rows, exclusions, cancellation, recovery and retry use controlled real-database cases.

## Automatic scheduler and restart

Scheduler run 602d5978-ec8a-4ad1-9395-4ca4cbc455cb was enqueued once by an actual scheduler and completed against real Lever EU. Only next_sync_at was advanced; production minimum intervals remained enabled. Settings were restored. [evidence](../../../../qa/evidence/final-admin/automatic-scheduler.json)

Both QA web apps, independent workers and PostgreSQL restarted. Before/after permanent-data hashes matched, including 924 main and 827 clean-import jobs. [evidence](../../../../qa/evidence/final-admin/restart-persistence.json). Independent health CLI correctly returned exit1/DATABASE_UNAVAILABLE against an unreachable isolated endpoint.

## Browser diagnostics and accessibility

All required modules opened; widths390/768/1024/1280/1440/1920 were checked for viewport overflow. Existing regressions exercise keyboard navigation/focus, menus/dialogs, labels and status/error announcements. These practical checks are not a full WCAG certification. Final live journey recorded no uncaught page errors; expected denials remain in network evidence.

Artifacts: [evidence](../../../../qa/evidence/final-admin/journey-cases.json), [evidence](../../../../qa/evidence/final-admin/browser-console-errors.json), [evidence](../../../../qa/evidence/final-admin/network-status.json), [evidence](../../../../qa/evidence/final-admin/journey-sanitized-trace.zip). Screenshots use FQA-* case IDs. Trace records actions/timing with snapshots/screenshots/source attachments disabled; separate screenshots and structured HTTP results supply visual/network evidence. Cookies/auth/secret/token fields are redacted before sharing.

## Commands and actual results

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
