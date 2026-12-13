# directapply_queue.schedule

Application table in the directapply_queue schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| name | text | false | — |
| key | text | false | ''::text |
| kind | text | false | 'cron'::text |
| cron | text | false | — |
| timezone | text | true | 'UTC'::text |
| data | jsonb | true | — |
| options | jsonb | true | — |
| created_on | timestamp with time zone | false | now() |
| updated_on | timestamp with time zone | false | now() |
| last_job_id | uuid | true | — |
| sent_on | timestamp with time zone | true | — |

## Constraints and deletion behavior

```sql
CHECK ((kind = ANY (ARRAY['cron'::text, 'rrule'::text])));
```

```sql
FOREIGN KEY (name) REFERENCES directapply_queue.queue(name) ON DELETE CASCADE;
```

```sql
PRIMARY KEY (name, key);
```

## Indexes

```sql
CREATE UNIQUE INDEX schedule_pkey ON directapply_queue.schedule USING btree (name, key);
```

## Write guards / triggers

None on this object.

## Policies

```json
[]
```

## Migration references

- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261201030000_synchronization_controls.sql](../../database/migrations/20261201030000_synchronization_controls.sql)
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)
- [database/migrations/20261202020000_admin_audit_sync.sql](../../database/migrations/20261202020000_admin_audit_sync.sql)
- [database/migrations/20261204010000_company_daily_schedules.sql](../../database/migrations/20261204010000_company_daily_schedules.sql)
- [database/migrations/20261204020000_company_only_scheduling.sql](../../database/migrations/20261204020000_company_only_scheduling.sql)
- [database/migrations/20261204030000_company_default_schedule.sql](../../database/migrations/20261204030000_company_default_schedule.sql)

## Referencing modules

Managed through database functions, Better Auth, pg-boss or generated SQL; inspect function definitions.

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
