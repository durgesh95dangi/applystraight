# public.job_salary_ranges

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| job_id | uuid | false | — |
| minimum_amount | numeric(20,4) | true | — |
| maximum_amount | numeric(20,4) | true | — |
| currency | text | true | — |
| period | text | false | — |
| location_reference | text | true | — |
| compensation_type | text | false | 'base'::text |
| original_value | text | true | — |

## Constraints and deletion behavior

```sql
CHECK (((minimum_amount IS NULL) OR (maximum_amount IS NULL) OR (minimum_amount <= maximum_amount)));
```

```sql
CHECK ((compensation_type = 'base'::text));
```

```sql
CHECK ((currency ~ '^[A-Z]{3}$'::text));
```

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE RESTRICT;
```

```sql
CHECK ((maximum_amount >= (0)::numeric));
```

```sql
CHECK ((minimum_amount >= (0)::numeric));
```

```sql
CHECK ((period = ANY (ARRAY['hourly'::text, 'daily'::text, 'weekly'::text, 'monthly'::text, 'annual'::text, 'unknown'::text])));
```

```sql
PRIMARY KEY (id);
```

## Indexes

```sql
CREATE INDEX job_salary_comp_idx ON public.job_salary_ranges USING btree (job_id, currency, period, minimum_amount, maximum_amount);
```

```sql
CREATE INDEX job_salary_job ON public.job_salary_ranges USING btree (job_id);
```

```sql
CREATE UNIQUE INDEX job_salary_ranges_pkey ON public.job_salary_ranges USING btree (id);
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
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/customer/search.ts](../../server/customer/search.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
