# public.job_categories

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | text | false | — |
| name | text | false | — |
| slug | text | false | — |
| description | text | true | — |
| is_enabled | boolean | false | true |
| created_by | uuid | true | — |
| created_at | timestamp with time zone | false | now() |
| updated_at | timestamp with time zone | false | now() |
| display_order | integer | false | 0 |

## Constraints and deletion behavior

```sql
FOREIGN KEY (created_by) REFERENCES directapply_auth."user"(id) ON DELETE RESTRICT;
```

```sql
CHECK ((length(description) <= 2000));
```

```sql
CHECK ((id ~ '^[a-z0-9][a-z0-9-]{0,79}$'::text));
```

```sql
CHECK (((length(btrim(name)) >= 1) AND (length(btrim(name)) <= 160)));
```

```sql
PRIMARY KEY (id);
```

```sql
UNIQUE (slug);
```

## Indexes

```sql
CREATE UNIQUE INDEX job_categories_pkey ON public.job_categories USING btree (id);
```

```sql
CREATE UNIQUE INDEX job_categories_slug_key ON public.job_categories USING btree (slug);
```

## Write guards / triggers

```sql
CREATE TRIGGER normalization_write BEFORE INSERT OR UPDATE ON public.job_categories FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_normalization_write();
```

## Policies

```json
[
  {
    "policyname": "normalization_select",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "normalization_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  },
  {
    "policyname": "normalization_update",
    "roles": "{directapply_server}",
    "cmd": "UPDATE",
    "qual": "true",
    "with_check": "true"
  },
  {
    "policyname": "sync_read",
    "roles": "{directapply_worker}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "intelligence_category_delete",
    "roles": "{directapply_server}",
    "cmd": "DELETE",
    "qual": "true",
    "with_check": null
  }
]
```

## Migration references

- [database/migrations/20261130020000_normalization.sql](../../database/migrations/20261130020000_normalization.sql)
- [database/migrations/20261130030000_job_ingestion.sql](../../database/migrations/20261130030000_job_ingestion.sql)
- [database/migrations/20261130040000_job_management.sql](../../database/migrations/20261130040000_job_management.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261205010000_job_intelligence.sql](../../database/migrations/20261205010000_job_intelligence.sql)

## Referencing modules

- [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/customer/repository.ts](../../server/customer/repository.ts)
- [server/customer/search.ts](../../server/customer/search.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/intelligence/seed-db.ts](../../server/intelligence/seed-db.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/normalization/seed-db.ts](../../server/normalization/seed-db.ts)
- [tests/intelligence.spec.ts](../../tests/intelligence.spec.ts)
- [tests/normalization-integration.spec.ts](../../tests/normalization-integration.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
