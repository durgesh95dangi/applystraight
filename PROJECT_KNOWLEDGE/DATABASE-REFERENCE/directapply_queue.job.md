# directapply_queue.job

Application table in the directapply_queue schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| name | text | false | — |
| priority | integer | false | 0 |
| data | jsonb | true | — |
| state | directapply_queue.job_state | false | 'created'::directapply_queue.job_state |
| retry_limit | integer | false | 2 |
| retry_count | integer | false | 0 |
| retry_delay | integer | false | 0 |
| retry_backoff | boolean | false | false |
| retry_delay_max | integer | true | — |
| expire_seconds | integer | false | 900 |
| deletion_seconds | integer | false | 604800 |
| singleton_key | text | true | — |
| singleton_on | timestamp without time zone | true | — |
| group_id | text | true | — |
| group_tier | text | true | — |
| start_after | timestamp with time zone | false | now() |
| created_on | timestamp with time zone | false | now() |
| started_on | timestamp with time zone | true | — |
| completed_on | timestamp with time zone | true | — |
| keep_until | timestamp with time zone | false | (now() + '336:00:00'::interval) |
| output | jsonb | true | — |
| dead_letter | text | true | — |
| policy | text | true | — |
| heartbeat_on | timestamp with time zone | true | — |
| heartbeat_seconds | integer | true | — |
| blocked | boolean | false | false |
| blocking | boolean | false | false |
| pending_dependencies | integer | false | 0 |
| source_name | text | true | — |
| source_id | uuid | true | — |
| source_created_on | timestamp with time zone | true | — |
| source_retry_count | integer | true | — |
| source_output | jsonb | true | — |
| source_root_id | uuid | true | — |
| trace_context | jsonb | true | — |
| upsert_by_key | boolean | true | — |

## Constraints and deletion behavior

```sql
PRIMARY KEY (name, id);
```

## Indexes

```sql
CREATE UNIQUE INDEX job_pkey ON ONLY directapply_queue.job USING btree (name, id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[]
```

## Migration references

- [database/migrations/20261129160000_companies.sql](../../database/migrations/20261129160000_companies.sql)
- [database/migrations/20261129170000_company_boards.sql](../../database/migrations/20261129170000_company_boards.sql)
- [database/migrations/20261130020000_normalization.sql](../../database/migrations/20261130020000_normalization.sql)
- [database/migrations/20261130030000_job_ingestion.sql](../../database/migrations/20261130030000_job_ingestion.sql)
- [database/migrations/20261130040000_job_management.sql](../../database/migrations/20261130040000_job_management.sql)
- [database/migrations/20261201010000_ats_provider_extraction.sql](../../database/migrations/20261201010000_ats_provider_extraction.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261201030000_synchronization_controls.sql](../../database/migrations/20261201030000_synchronization_controls.sql)
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)
- [database/migrations/20261205010000_job_intelligence.sql](../../database/migrations/20261205010000_job_intelligence.sql)
- [database/migrations/20261205020000_customer_foundation.sql](../../database/migrations/20261205020000_customer_foundation.sql)
- [database/migrations/20261205030000_customer_search.sql](../../database/migrations/20261205030000_customer_search.sql)
- [database/migrations/20261205040000_customer_search_perf.sql](../../database/migrations/20261205040000_customer_search_perf.sql)
- [database/migrations/20261206010000_customer_completion.sql](../../database/migrations/20261206010000_customer_completion.sql)
- [database/migrations/20261209010000_ats_providers_expansion.sql](../../database/migrations/20261209010000_ats_providers_expansion.sql)
- [database/migrations/20261209020000_role_import_policy.sql](../../database/migrations/20261209020000_role_import_policy.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210010000_sap_career_sources.sql](../../database/migrations/20261210010000_sap_career_sources.sql)
- [database/migrations/20261210020000_ashby_board_identifiers.sql](../../database/migrations/20261210020000_ashby_board_identifiers.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)
- [database/migrations/20261210040000_oracle_hexaware.sql](../../database/migrations/20261210040000_oracle_hexaware.sql)
- [database/migrations/20261210050000_capgemini_country_sources.sql](../../database/migrations/20261210050000_capgemini_country_sources.sql)

## Referencing modules

- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [server/intelligence/worker.ts](../../server/intelligence/worker.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
