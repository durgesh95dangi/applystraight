# public.job_effective_locations

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| job_id | uuid | false | — |
| ordinal | integer | false | — |
| original_location | text | false | — |
| city | text | true | — |
| state_or_region | text | true | — |
| country | text | true | — |
| country_code | text | true | — |
| location_type | text | false | — |
| normalization_status | text | false | — |

## Constraints and deletion behavior

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id);
```

```sql
PRIMARY KEY (job_id, ordinal);
```

## Indexes

```sql
CREATE INDEX effective_loc_country_city_idx ON public.job_effective_locations USING btree (country_code, lower(city), lower(state_or_region), job_id);
```

```sql
CREATE INDEX effective_location_filter ON public.job_effective_locations USING btree (country_code, lower(state_or_region), lower(city), job_id);
```

```sql
CREATE INDEX effective_location_search ON public.job_effective_locations USING gin (city gin_trgm_ops, country gin_trgm_ops, original_location gin_trgm_ops);
```

```sql
CREATE UNIQUE INDEX job_effective_locations_pkey ON public.job_effective_locations USING btree (job_id, ordinal);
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
    "policyname": "management_update",
    "roles": "{directapply_server}",
    "cmd": "UPDATE",
    "qual": "true",
    "with_check": "true"
  },
  {
    "policyname": "management_delete",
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

- [database/migrations/20261130040000_job_management.sql](../../database/migrations/20261130040000_job_management.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261205030000_customer_search.sql](../../database/migrations/20261205030000_customer_search.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs)
- [scripts/verify-job-management.mjs](../../scripts/verify-job-management.mjs)
- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/customer/repository.ts](../../server/customer/repository.ts)
- [server/customer/search.ts](../../server/customer/search.ts)
- [server/intelligence/matching.ts](../../server/intelligence/matching.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
