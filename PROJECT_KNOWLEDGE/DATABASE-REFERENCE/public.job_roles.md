# public.job_roles

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | text | false | — |
| category_id | text | false | — |
| role_family | text | false | — |
| name | text | false | — |
| slug | text | false | — |
| description | text | true | — |
| is_enabled | boolean | false | true |
| created_by | uuid | true | — |
| created_at | timestamp with time zone | false | now() |
| updated_at | timestamp with time zone | false | now() |
| family_id | text | true | — |
| onboarding_enabled | boolean | false | true |
| settings | jsonb | false | '{"related_threshold": 70}'::jsonb |

## Constraints and deletion behavior

```sql
FOREIGN KEY (category_id) REFERENCES job_categories(id) ON DELETE RESTRICT;
```

```sql
FOREIGN KEY (created_by) REFERENCES directapply_auth."user"(id) ON DELETE RESTRICT;
```

```sql
CHECK ((length(description) <= 2000));
```

```sql
FOREIGN KEY (family_id, category_id) REFERENCES role_families(id, category_id);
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
CHECK (((length(btrim(role_family)) >= 1) AND (length(btrim(role_family)) <= 160)));
```

```sql
UNIQUE (slug);
```

## Indexes

```sql
CREATE INDEX job_roles_category ON public.job_roles USING btree (category_id, is_enabled);
```

```sql
CREATE UNIQUE INDEX job_roles_pkey ON public.job_roles USING btree (id);
```

```sql
CREATE UNIQUE INDEX job_roles_slug_key ON public.job_roles USING btree (slug);
```

## Write guards / triggers

```sql
CREATE TRIGGER normalization_write BEFORE INSERT OR UPDATE ON public.job_roles FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_normalization_write();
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
  }
]
```

## Migration references

- [database/migrations/20261130020000_normalization.sql](../../database/migrations/20261130020000_normalization.sql)
- [database/migrations/20261130030000_job_ingestion.sql](../../database/migrations/20261130030000_job_ingestion.sql)
- [database/migrations/20261130040000_job_management.sql](../../database/migrations/20261130040000_job_management.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261205010000_job_intelligence.sql](../../database/migrations/20261205010000_job_intelligence.sql)
- [database/migrations/20261205020000_customer_foundation.sql](../../database/migrations/20261205020000_customer_foundation.sql)
- [database/migrations/20261209020000_role_import_policy.sql](../../database/migrations/20261209020000_role_import_policy.sql)

## Referencing modules

- [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs)
- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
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
- [tests/customer-completion.spec.ts](../../tests/customer-completion.spec.ts)
- [tests/customer-discovery.spec.ts](../../tests/customer-discovery.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
