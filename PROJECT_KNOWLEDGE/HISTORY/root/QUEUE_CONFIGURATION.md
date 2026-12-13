# Historical document: QUEUE_CONFIGURATION.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](QUEUE_CONFIGURATION.md.original.txt).

---

# Queue configuration

The selected queue is pg-boss 12.40 (MIT; Node >=22.12 and PostgreSQL >=13), compatible with the repository's Node >=22.18 / PostgreSQL 17 setup. It provides persistent native claims, SKIP LOCKED distribution, attempts, grouped concurrency, transactional adapters, expiry, heartbeat and retention. It avoids a second Redis service. No competing queue library is installed. See [pg-boss documentation](https://pgboss.io/).

Daily scraping times and enablement live exclusively in versioned `company_sync_schedules`. Administrator changes require verified authorization, a trusted Origin, bounded input and optimistic versions, and are audited. Internal worker resource/retry/lifecycle defaults live in `sync_settings`; they do not contain a global pause or default scraping interval. There is no global settings API or UI.

| Setting | Default | Bounds/behavior |
| --- | --- | --- |
| Company recurring scraping | disabled until configured | One, two or three local daily times and an IANA timezone |
| Minimum interval | 30 minutes | 30–1,440 |
| Scheduler poll | 60 seconds | 10–300 |
| Global tasks | 3 | 1–10, distributed |
| Tasks per provider | 2 | 1–5, distributed |
| Request timeout | 10 seconds | 1–30; shared total extraction deadline also applies |
| Maximum attempts | 4 | 1–5 total attempts |
| Retry delays | 5 / 15 / 60 minutes | 1–1,440 each, nondecreasing, jitter; honor Retry-After |
| Missing confirmations | 2 | 2–10 |
| Confirmation period | 6 hours | 1–168 |
| Mass-closure threshold | 50% | 10–100; administrator cohort approval required |
| New-job policy | draft | Global default with per-board inherit/draft/auto |
| Queue retention | 90 days | 7–365, creation-time snapshot |
| Application log retention | 90 days | 7–365; bounded terminal-run cleanup |

Company daily times are converted to UTC using the selected IANA timezone. Missed slots coalesce into one catch-up dispatch. Disabling a company schedule prevents new automatic tasks and skips queued scheduled tasks before extraction; current tasks finish. Company Sync Now is explicit and does not enable recurring scraping. Polling and queue/provider limits can delay actual starts.

Manual requests are limited to eight per administrator per minute. Existing active tasks are returned instead of duplicated. Existing queued task promotion and explicit priority changes affect pg-boss's actual ordering. Running cancellation sets a persistent request flag and stops at a safe transaction boundary; no active database transaction is forcibly killed by an admin action.

Representative local benchmarks and actual limits are recorded in Phase 11 QA. More processes require adequate PostgreSQL connections; global concurrency caps remain enforced. Queue/log retention does not delete permanent jobs or historical aggregates. Advanced external alerting remains Step 12 work.
