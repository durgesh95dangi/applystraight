# Historical document: docs/QA_REPORT_PHASE_12.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](QA_REPORT_PHASE_12.md.original.txt).

---

# Phase 12 QA — monitoring, bulk import and administrator completion

Verified 2 December 2026 (Asia/Kolkata), Node 24.19 / PostgreSQL 17 / pg-boss 12.40. The existing React/Vite/TypeScript/Better Auth/Cloudflare web runtime and independent Node worker are retained. This is the final administrator development phase; Step 13 is not implemented.

**Decision: GO — administrator application ready for customer development.** The full Steps 1–12 suite passed 206/206; final affected checks passed 64/64 after the additive audit-retention migration and dashboard/monitoring completion. There are no remaining required Step 12 implementation or local QA tasks.

## Existing foundation retained

Company/board validation, exact official ATS URLs, Greenhouse/Lever global/EU/Ashby extraction, immutable normalization versions, permanent ingestion/deduplication, effective administrator corrections, publication/visibility, duplicate suppression, source/discovery clocks, conservative missing/closure/reopening, queue leases and Better Auth/RLS boundaries continue through the existing services. No second extraction, authentication, ingestion or job-management implementation was introduced.

## Completed scope

| Requirement | Result and evidence |
| --- | --- |
| CSV foundation | Real UTF-8 CSV parser; fictional 18-column template; bounded file/record/row/header validation; aliases and explicit mappings |
| Preview and deduplication | Temporary staging only until confirmation; paginated/searchable/filterable preview; exclusions; duplicate domains/boards; ownership conflicts; multiple boards/company |
| Persistent imports | Confirmed versioned preferences; 25-row chunks; per-row outcome/identity; durable history; worker restart, row failure recovery and repeated-import idempotence |
| Provider verification and initial jobs | Shared provider slots, bounded retry queue, all supported regions, existing verified-board follow-up and shared initial sync; downstream status separate from company completion |
| Bulk companies | At most 50 selected companies / 100 boards; confirmation above ten; activation, scheduling, interval, verification and Sync Now services; safe per-company outcomes |
| Monitoring | Actual DB query/worker/scheduler/native queue/ATS/freshness/quality/import observations; saved sample age; absent/stale observations unknown |
| Alerts | Persistent unique keys, severity, cooldown, acknowledgement and automatic reliable recovery; board vs provider cohort distinction; paused scheduler handled correctly |
| Administrator completion | Users/details/search/filter/pagination; suspension/restoration/session revoke; final-usable-admin protection; safe append-only audit viewer; versioned settings and exports |
| Maintenance | Expired unconfirmed uploads, bounded row/alert cleanup, existing queue/log retention; permanent records/overrides and required audit preserved |
| Customer readiness | Effective reusable data, valid publication predicate and relationships/search indices retained; no customer endpoint or private-data projection introduced |

## Executed commands and results

| Command | Exit | Result |
| --- | --- | --- |
| npm run typecheck | 0 | TypeScript passes |
| npm run lint | 0 | Unused checks and Prettier pass |
| npx playwright test | 0 | 206/206 desktop/mobile tests; no skips or flaky retries |
| Final affected Playwright files | 0 | 64/64 administration, foundation, company, ATS and sync checks |
| npm run test:admin-completion | 0 | 30 controlled import/monitoring/security/recovery checks |
| npm run test:sync | 0 | 34 queue/lifecycle/crash/concurrency checks |
| node --experimental-strip-types scripts/verify-admin-completion.mjs --benchmark | 0 | All five sizes; zero failed rows |
| node --experimental-strip-types scripts/verify-admin-completion.mjs --live | 0 | Limited real public-board imports plus captured replay |
| npm run test:worker | 0 | Production build and emitted Worker authentication/ATS/job/admin route security checks |
| npm run deploy:check | 0 | Production build and Wrangler upload dry run; no deployment |
| npm audit --json | 0 | Zero vulnerabilities, including high/critical |
| Independent sync-health with deliberately unavailable local port | 1 expected | DATABASE_UNAVAILABLE, healthy:false; no credential disclosure |
| npm run sync:local:health | 0 | Local app database/worker healthy, no pending or expired attempts |
| Local additive migration and preservation check | 0 | 2 users, 1 company, 1 board, 0 jobs preserved |

The temporary automatic approval review usage-limit failure prevented one test rerun at that moment; authorization review later recovered and the affected checks were executed. It is not an outstanding blocker.

## Performance

Synthetic company-only imports; no mass load against providers. Existing local browser regression work was running concurrently, so these are measured local timings rather than hosted capacity guarantees. Database-processing time includes worker/queue/repository overhead; queue wait is the mean logical task wait. SQL counts include all three measured database pools and queue operations. Memory is peak process RSS, including the embedded test cluster launcher/client overhead in this harness. Throughput is successful companies per processing second. Synchronization scalability/concurrency remains covered by Step 11's 10–1,000-board mocked benchmark and final 34-check harness.

| Rows | Parse ms | Validate ms | Duplicate ms | DB/queue processing ms | Mean queue wait ms | Total ms | Companies/s | Peak RSS MiB | SQL queries |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 100 | 3 | 4 | 9 | 542 | 23.2 | 649 | 184 | 108.5 | 1,895 |
| 500 | 5 | 9 | 19 | 2,331 | 15.6 | 2,403 | 214 | 127.0 | 9,095 |
| 1,000 | 12 | 15 | 39 | 3,920 | 14.1 | 4,071 | 255 | 153.8 | 18,100 |
| 5,000 | 17 | 70 | 242 | 19,173 | 18.5 | 19,766 | 261 | 221.3 | 90,154 |
| 10,000 | 29 | 115 | 473 | 48,252 | 28.0 | 49,337 | 207 | 254.0 | 1,80,205 |

All 16,600 synthetic companies were created once, with zero failed rows. Imports yield between chunks; scheduled synchronization is claimed first each worker cycle. This workload is intentionally bounded and does not certify larger hosted capacity.

## Limited live ATS verification

Real public GET responses, isolated PostgreSQL only; no private keys or live-company mutation. Boards: Greenhouse greenhouse, Lever global spotify, Ashby linear. Each CSV creates one isolated company/board, verifies the real connection and executes initial shared extraction → normalization → permanent ingestion.

| Provider | New jobs | Failed jobs | Complete snapshot | Captured replay new/updated/unchanged |
| --- | --- | --- | --- | --- |
| ashby | 31 | 0 | true | 0 / 0 / 31 |
| greenhouse | 21 | 0 | true | 0 / 0 / 21 |
| lever | 104 | 0 | true | 0 / 0 / 104 |

A repeated CSV reused all companies/boards. Replay uses captured live responses, not a second live-fetch claim. Lever EU has controlled Step 12 CSV coverage and the previously executed Step 11 live Prima-board evidence; no new Step 12 live EU assertion is made.

## Security and recovery review

- Verified anonymous/customer denial and Origin guards across every new route in desktop/mobile and the emitted Worker; strict preferences/settings/actions prevent role or field escalation.
- CSV formula injection, malformed/oversized/invalid UTF-8, invalid domains/regions, exact official ATS patterns and unknown custom URLs are covered. Values render as text; the shared ATS HTTP protections remain in force.
- A confirmed job does not grant permanent authority: suspending the requester prevents later worker writes. Native/application tokens, attempts, heartbeat and expiry fence mutations; runtime audit history cannot be modified.
- A failure after the company commit is retried without a second company or incorrect creation attribution. A 32-row import resumes across worker restart after its 25-row chunk. Excluded invalid rows do not block strict imports; cancelled unconfirmed uploads cannot bypass confirmation through Retry.
- Stale workers alert once; acknowledgement does not mark health healthy. Provider cohort failure/rate limiting, inactive scheduler, overdue boards, repeated failures, empty snapshot anomalies and overdue queues alert and resolve from later reliable evidence.
- Final verified administrator suspension/deletion/demotion/verification loss is guarded in PostgreSQL. Session revocation and restore are tested. No password/token/hash is exposed in users, logs or exports.
- Safe company/board before/after audit metadata preserves existing event classification. Significant synchronization events are retained in immutable audit history after temporary operational events are pruned.

## Artifacts and files

Migrations: 20261202010000_admin_completion.sql and 20261202020000_admin_audit_sync.sql. New shared configuration/import contracts, CSV/import repository/worker, administration service/repository, monitoring repository, provider slots, import/admin UI and browser/integration harness. Existing auth routing, company/board repositories, sync worker/scheduler/health, dashboard/navigation/settings, migration runner and dependency lock are updated.

Evidence under ignored .local-checks/step12/: controlled.json, benchmark.json, live.json, local-activation.json and desktop/mobile preview/monitoring screenshots. Command transcripts are .local-checks/step12-*.log; dependency metadata is .local-checks/step12-dependency-audit.json. No secrets are included. Earlier failed/interim logs are superseded by the final full and affected logs; failed checks are not counted as passes.

## Readiness and limitations

No unresolved critical/high implementation or dependency issue is known. The administrator application is ready for customer development with the final affected evidence reconciled. The final decision is also recorded in [final administrator QA](FINAL_ADMIN_QA_REPORT.md).

Intentional bounds: 10 MiB / 10,000 rows per upload, 10,000 records per export, at most 50 selected companies / 100 boards per bulk action, 10,000 monitored boards / 100 worker identities and 100 quality groups. Larger installations need capacity/pagination work. Company-level bulk actions may report partial effects; inspect outcomes and retry safely. Detailed staging exports expire by policy; batch summaries remain.

In-app alerts fulfill notification scope; optional email is not implemented. Database outages cannot be persisted in the failed database: independent health/logging plus a supervised external deployment check is documented. Hosted deployment, TLS/secrets, resource sizing and external outage supervision remain Step 16 release gates, not a local production certification. No customer features, MFA, AI, paid infrastructure or Step 13 work was added.
