# public.saved_jobs

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| user_id | uuid | false | — |
| job_id | uuid | false | — |
| saved_at | timestamp with time zone | false | clock_timestamp() |

## Constraints and deletion behavior

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE;
```

```sql
PRIMARY KEY (id);
```

```sql
FOREIGN KEY (user_id) REFERENCES directapply_auth."user"(id) ON DELETE CASCADE;
```

```sql
UNIQUE (user_id, job_id);
```

## Indexes

```sql
CREATE INDEX saved_jobs_job_idx ON public.saved_jobs USING btree (job_id);
```

```sql
CREATE UNIQUE INDEX saved_jobs_pkey ON public.saved_jobs USING btree (id);
```

```sql
CREATE INDEX saved_jobs_user_date_idx ON public.saved_jobs USING btree (user_id, saved_at DESC, id DESC);
```

```sql
CREATE UNIQUE INDEX saved_jobs_user_id_job_id_key ON public.saved_jobs USING btree (user_id, job_id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "saved_jobs_owner_isolation",
    "roles": "{directapply_server}",
    "cmd": "ALL",
    "qual": "(user_id = (NULLIF(current_setting('directapply.customer_id'::text, true), ''::text))::uuid)",
    "with_check": "(user_id = (NULLIF(current_setting('directapply.customer_id'::text, true), ''::text))::uuid)"
  }
]
```

## Migration references

- [database/migrations/20261206010000_customer_completion.sql](../../database/migrations/20261206010000_customer_completion.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)

## Referencing modules

Managed through database functions, Better Auth, pg-boss or generated SQL; inspect function definitions.

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
