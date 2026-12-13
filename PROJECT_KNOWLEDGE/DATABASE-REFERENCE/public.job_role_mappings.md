# public.job_role_mappings

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| job_id | uuid | false | — |
| role_id | text | false | — |
| is_primary | boolean | false | — |
| score | numeric | false | — |
| method | text | false | — |
| evidence | jsonb | false | — |
| taxonomy_version | integer | false | — |
| classified_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id);
```

```sql
PRIMARY KEY (job_id, role_id);
```

```sql
FOREIGN KEY (role_id) REFERENCES job_roles(id);
```

```sql
CHECK (((score >= (0)::numeric) AND (score <= (100)::numeric)));
```

## Indexes

```sql
CREATE UNIQUE INDEX classification_primary ON public.job_role_mappings USING btree (job_id) WHERE is_primary;
```

```sql
CREATE INDEX classification_role_jobs ON public.job_role_mappings USING btree (role_id, job_id);
```

```sql
CREATE UNIQUE INDEX job_role_mappings_pkey ON public.job_role_mappings USING btree (job_id, role_id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "intelligence_read",
    "roles": "{directapply_server,directapply_worker}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "intelligence_insert",
    "roles": "{directapply_server,directapply_worker}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  },
  {
    "policyname": "intelligence_update",
    "roles": "{directapply_server,directapply_worker}",
    "cmd": "UPDATE",
    "qual": "true",
    "with_check": "true"
  },
  {
    "policyname": "intelligence_delete",
    "roles": "{directapply_server,directapply_worker}",
    "cmd": "DELETE",
    "qual": "true",
    "with_check": null
  }
]
```

## Migration references

- [database/migrations/20261205010000_job_intelligence.sql](../../database/migrations/20261205010000_job_intelligence.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/customer/search.ts](../../server/customer/search.ts)
- [server/intelligence/matching.ts](../../server/intelligence/matching.ts)
- [server/intelligence/merge.ts](../../server/intelligence/merge.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
