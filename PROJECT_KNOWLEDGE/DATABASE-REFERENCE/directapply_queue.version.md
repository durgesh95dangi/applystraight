# directapply_queue.version

Application table in the directapply_queue schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| version | integer | false | — |
| cron_on | timestamp with time zone | true | — |
| bam_on | timestamp with time zone | true | — |
| flow_on | timestamp with time zone | true | — |
| reindex_on | timestamp with time zone | true | — |
| monitor_backoff_on | timestamp with time zone | true | — |

## Constraints and deletion behavior

```sql
PRIMARY KEY (version);
```

## Indexes

```sql
CREATE UNIQUE INDEX version_pkey ON directapply_queue.version USING btree (version);
```

## Write guards / triggers

None on this object.

## Policies

```json
[]
```

## Migration references

- [database/migrations/20261129140113_better_auth.sql](../../database/migrations/20261129140113_better_auth.sql)
- [database/migrations/20261129160000_companies.sql](../../database/migrations/20261129160000_companies.sql)
- [database/migrations/20261129170000_company_boards.sql](../../database/migrations/20261129170000_company_boards.sql)
- [database/migrations/20261130020000_normalization.sql](../../database/migrations/20261130020000_normalization.sql)
- [database/migrations/20261130030000_job_ingestion.sql](../../database/migrations/20261130030000_job_ingestion.sql)
- [database/migrations/20261130040000_job_management.sql](../../database/migrations/20261130040000_job_management.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261201030000_synchronization_controls.sql](../../database/migrations/20261201030000_synchronization_controls.sql)
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)
- [database/migrations/20261204010000_company_daily_schedules.sql](../../database/migrations/20261204010000_company_daily_schedules.sql)
- [database/migrations/20261204020000_company_only_scheduling.sql](../../database/migrations/20261204020000_company_only_scheduling.sql)
- [database/migrations/20261204030000_company_default_schedule.sql](../../database/migrations/20261204030000_company_default_schedule.sql)
- [database/migrations/20261205010000_job_intelligence.sql](../../database/migrations/20261205010000_job_intelligence.sql)
- [database/migrations/20261205030000_customer_search.sql](../../database/migrations/20261205030000_customer_search.sql)
- [database/migrations/20261206010000_customer_completion.sql](../../database/migrations/20261206010000_customer_completion.sql)

## Referencing modules

Managed through database functions, Better Auth, pg-boss or generated SQL; inspect function definitions.

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
