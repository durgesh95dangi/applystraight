# public.job_application_clicks

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| job_id | uuid | false | — |
| user_id | uuid | true | — |
| source_context | text | false | 'unknown'::text |
| session_key | text | true | — |
| clicked_at | timestamp with time zone | false | clock_timestamp() |

## Constraints and deletion behavior

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE;
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK (((session_key IS NULL) OR (length(session_key) <= 64)));
```

```sql
CHECK ((source_context = ANY (ARRAY['home'::text, 'for_you'::text, 'recent'::text, 'explore'::text, 'job_detail'::text, 'company_profile'::text, 'saved'::text, 'related'::text, 'unknown'::text])));
```

```sql
FOREIGN KEY (user_id) REFERENCES directapply_auth."user"(id) ON DELETE SET NULL;
```

## Indexes

```sql
CREATE INDEX job_app_clicks_job_time_idx ON public.job_application_clicks USING btree (job_id, clicked_at DESC);
```

```sql
CREATE INDEX job_app_clicks_time_idx ON public.job_application_clicks USING btree (clicked_at DESC);
```

```sql
CREATE UNIQUE INDEX job_application_clicks_pkey ON public.job_application_clicks USING btree (id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "job_app_clicks_server_select",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "job_app_clicks_server_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261206010000_customer_completion.sql](../../database/migrations/20261206010000_customer_completion.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
