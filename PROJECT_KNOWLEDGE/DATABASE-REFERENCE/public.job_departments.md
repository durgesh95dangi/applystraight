# public.job_departments

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| job_id | uuid | false | — |
| kind | text | false | — |
| original_names | text[] | false | — |
| normalized_name | text | false | — |

## Constraints and deletion behavior

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE RESTRICT;
```

```sql
UNIQUE (job_id, kind, normalized_name);
```

```sql
CHECK ((kind = ANY (ARRAY['department'::text, 'team'::text])));
```

```sql
PRIMARY KEY (id);
```

## Indexes

```sql
CREATE UNIQUE INDEX job_departments_job_id_kind_normalized_name_key ON public.job_departments USING btree (job_id, kind, normalized_name);
```

```sql
CREATE UNIQUE INDEX job_departments_pkey ON public.job_departments USING btree (id);
```

```sql
CREATE INDEX job_dept_norm_idx ON public.job_departments USING btree (job_id, kind, lower(normalized_name));
```

```sql
CREATE INDEX job_dept_trgm_idx ON public.job_departments USING gin (lower(normalized_name) gin_trgm_ops);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "job_server_select",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "job_server_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  },
  {
    "policyname": "job_server_update",
    "roles": "{directapply_server}",
    "cmd": "UPDATE",
    "qual": "true",
    "with_check": "true"
  },
  {
    "policyname": "job_server_delete",
    "roles": "{directapply_server}",
    "cmd": "DELETE",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "sync_backend",
    "roles": "{directapply_worker}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261130030000_job_ingestion.sql](../../database/migrations/20261130030000_job_ingestion.sql)
- [database/migrations/20261130040000_job_management.sql](../../database/migrations/20261130040000_job_management.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261205030000_customer_search.sql](../../database/migrations/20261205030000_customer_search.sql)
- [database/migrations/20261205040000_customer_search_perf.sql](../../database/migrations/20261205040000_customer_search_perf.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [server/customer/search.ts](../../server/customer/search.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
