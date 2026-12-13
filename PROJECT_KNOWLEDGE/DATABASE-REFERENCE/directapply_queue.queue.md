# directapply_queue.queue

Application table in the directapply_queue schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| name | text | false | — |
| policy | text | false | — |
| retry_limit | integer | false | — |
| retry_delay | integer | false | — |
| retry_backoff | boolean | false | — |
| retry_delay_max | integer | true | — |
| expire_seconds | integer | false | — |
| retention_seconds | integer | false | — |
| deletion_seconds | integer | false | — |
| dead_letter | text | true | — |
| partition | boolean | false | — |
| table_name | text | false | — |
| deferred_count | integer | false | 0 |
| blocked_count | integer | false | 0 |
| queued_count | integer | false | 0 |
| ready_count | integer | false | 0 |
| warning_queued | integer | false | 0 |
| active_count | integer | false | 0 |
| failed_count | integer | false | 0 |
| total_count | integer | false | 0 |
| retained_count | integer | true | — |
| retained_on | timestamp with time zone | true | — |
| created_delta | integer | false | 0 |
| completed_delta | integer | false | 0 |
| failed_delta | integer | false | 0 |
| delta_on | timestamp with time zone | true | — |
| delta_seconds | integer | true | — |
| wait_bins | integer[] | true | — |
| run_bins | integer[] | true | — |
| ready_oldest_seconds | integer | true | — |
| ready_history | integer[] | false | '{}'::integer[] |
| heartbeat_seconds | integer | true | — |
| notify | boolean | false | false |
| paused_on | timestamp with time zone | true | — |
| singletons_active | text[] | true | — |
| monitor_claim_on | timestamp with time zone | true | — |
| monitor_on | timestamp with time zone | true | — |
| maintain_on | timestamp with time zone | true | — |
| created_on | timestamp with time zone | false | now() |
| updated_on | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
CHECK ((dead_letter IS DISTINCT FROM name));
```

```sql
FOREIGN KEY (dead_letter) REFERENCES directapply_queue.queue(name);
```

```sql
PRIMARY KEY (name);
```

## Indexes

```sql
CREATE UNIQUE INDEX queue_pkey ON directapply_queue.queue USING btree (name);
```

## Write guards / triggers

None on this object.

## Policies

```json
[]
```

## Migration references

- [database/migrations/20261130040000_job_management.sql](../../database/migrations/20261130040000_job_management.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261201030000_synchronization_controls.sql](../../database/migrations/20261201030000_synchronization_controls.sql)
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)
- [database/migrations/20261202020000_admin_audit_sync.sql](../../database/migrations/20261202020000_admin_audit_sync.sql)
- [database/migrations/20261204010000_company_daily_schedules.sql](../../database/migrations/20261204010000_company_daily_schedules.sql)
- [database/migrations/20261204020000_company_only_scheduling.sql](../../database/migrations/20261204020000_company_only_scheduling.sql)
- [database/migrations/20261205010000_job_intelligence.sql](../../database/migrations/20261205010000_job_intelligence.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)

## Referencing modules

- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
