# public.job_locations

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| job_id | uuid | false | — |
| original_location | text | false | — |
| city | text | true | — |
| state_or_region | text | true | — |
| country | text | true | — |
| country_code | text | true | — |
| location_type | text | false | — |
| normalization_status | text | false | — |
| normalized_location_key | text | false | — |
| created_at | timestamp with time zone | false | now() |
| updated_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
CHECK ((country_code ~ '^[A-Z]{2}$'::text));
```

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE RESTRICT;
```

```sql
UNIQUE (job_id, normalized_location_key);
```

```sql
CHECK ((location_type = ANY (ARRAY['city'::text, 'country'::text, 'region'::text, 'remote'::text, 'unknown'::text])));
```

```sql
CHECK ((normalization_status = ANY (ARRAY['normalized'::text, 'needs_review'::text])));
```

```sql
PRIMARY KEY (id);
```

## Indexes

```sql
CREATE INDEX job_locations_country_city ON public.job_locations USING btree (country_code, lower(city), job_id);
```

```sql
CREATE UNIQUE INDEX job_locations_job_id_normalized_location_key_key ON public.job_locations USING btree (job_id, normalized_location_key);
```

```sql
CREATE UNIQUE INDEX job_locations_pkey ON public.job_locations USING btree (id);
```

```sql
CREATE INDEX job_locations_region ON public.job_locations USING btree (state_or_region, job_id);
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
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [scripts/verify-job-management.mjs](../../scripts/verify-job-management.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
