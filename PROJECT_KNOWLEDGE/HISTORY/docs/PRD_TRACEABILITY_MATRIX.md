# Historical document: docs/PRD_TRACEABILITY_MATRIX.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](PRD_TRACEABILITY_MATRIX.md.original.txt).

---

# PRD acceptance traceability

3 December 2026 (Asia/Kolkata). Executed 2–3 December; structured evidence timestamps use UTC.

Every critical local acceptance area maps to executed tests; detailed IDs and steps are in the case inventory.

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

| Cross-phase requirement                             | Executed evidence                                                                                  | Result                                   |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Exact duplicate examples                            | ingestion.spec.ts:325 received→115 stored; 1,000+500→100 new/40 updated/360 unchanged/1,100 stored | Passed                                   |
| Source/normalized/effective values and honest dates | 40 samples,800 comparisons in reconciliation/source-database-ui.json                               | Passed                                   |
| Safe lifecycle/partial/failure protection           | 34 controlled sync groups; sync.spec.ts                                                            | Passed                                   |
| Crash/expiry/fencing/concurrency                    | verify-sync and verify-admin-completion real process/database groups                               | Passed                                   |
| Actual schedule and browser independence            | automatic-scheduler.json; journey-state.json; clean-csv.json                                       | Passed                                   |
| Clean/repeated/mixed CSV                            | clean-csv.json; admin-completion regression and30 controlled groups                                | Passed                                   |
| Regular-user boundary and revocation                | live-security.json; auth/admin-foundation regressions                                              | Passed                                   |
| Monitoring/alerts/database outage                   | admin-completion; health-unavailable.log (expected exit1)                                          | Passed                                   |
| Restart persistence                                 | restart-persistence.json, permanent data/settings hashes                                           | Passed                                   |
| Responsive/accessibility                            | six FQA-VIEW screenshots; admin-foundation keyboard/focus/status assertions                        | Passed                                   |
| Scale and production gates                          | load/csv benchmarks; final command table                                                           | Passed; local capacity limits documented |
| Customer eligibility/public projection              | job-management/sync/admin-completion positive/negative assertions                                  | Passed                                   |

No local mandatory acceptance gap remains. Hosted operations, MFA and customer implementation are outside this QA decision.
