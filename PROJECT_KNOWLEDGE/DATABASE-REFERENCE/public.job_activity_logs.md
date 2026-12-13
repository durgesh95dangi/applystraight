# public.job_activity_logs

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| job_id | uuid | false | — |
| actor_id | uuid | true | — |
| actor_type | text | false | 'administrator'::text |
| action | text | false | — |
| changed_fields | text[] | false | '{}'::text[] |
| previous_values | jsonb | false | '{}'::jsonb |
| new_values | jsonb | false | '{}'::jsonb |
| reason | text | true | — |
| created_at | timestamp with time zone | false | clock_timestamp() |
| sync_run_id | uuid | true | — |
| worker_id | uuid | true | — |

## Constraints and deletion behavior

```sql
FOREIGN KEY (actor_id) REFERENCES directapply_auth."user"(id);
```

```sql
CHECK ((actor_type = ANY (ARRAY['administrator'::text, 'ingestion'::text, 'system'::text])));
```

```sql
CHECK (((octet_length((previous_values)::text) + octet_length((new_values)::text)) <= 32000));
```

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id);
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK ((length(reason) <= 1000));
```

```sql
FOREIGN KEY (sync_run_id) REFERENCES sync_runs(id);
```

```sql
FOREIGN KEY (worker_id) REFERENCES sync_workers(id);
```

## Indexes

```sql
CREATE INDEX job_activity_history ON public.job_activity_logs USING btree (job_id, created_at DESC, id);
```

```sql
CREATE UNIQUE INDEX job_activity_logs_pkey ON public.job_activity_logs USING btree (id);
```

```sql
CREATE INDEX job_activity_recent ON public.job_activity_logs USING btree (created_at DESC, id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "management_read",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "management_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  },
  {
    "policyname": "sync_activity",
    "roles": "{directapply_worker}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261130040000_job_management.sql](../../database/migrations/20261130040000_job_management.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/management-reports.ts](../../server/jobs/management-reports.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/job-management.spec.ts](../../tests/job-management.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
