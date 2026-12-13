# public.role_relationships

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | text | false | — |
| role_id | text | false | — |
| related_role_id | text | false | — |
| weight | integer | false | 100 |
| is_enabled | boolean | false | true |
| description | text | true | — |
| created_by | uuid | true | — |
| created_at | timestamp with time zone | false | now() |
| updated_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
CHECK ((role_id <> related_role_id));
```

```sql
FOREIGN KEY (created_by) REFERENCES directapply_auth."user"(id);
```

```sql
PRIMARY KEY (id);
```

```sql
FOREIGN KEY (related_role_id) REFERENCES job_roles(id);
```

```sql
FOREIGN KEY (role_id) REFERENCES job_roles(id);
```

```sql
UNIQUE (role_id, related_role_id);
```

```sql
CHECK (((weight >= 0) AND (weight <= 100)));
```

## Indexes

```sql
CREATE UNIQUE INDEX role_relationships_pkey ON public.role_relationships USING btree (id);
```

```sql
CREATE UNIQUE INDEX role_relationships_role_id_related_role_id_key ON public.role_relationships USING btree (role_id, related_role_id);
```

## Write guards / triggers

```sql
CREATE TRIGGER intelligence_write BEFORE INSERT OR UPDATE ON public.role_relationships FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_normalization_write();
```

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

## Referencing modules

- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/intelligence/merge.ts](../../server/intelligence/merge.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/intelligence/seed-db.ts](../../server/intelligence/seed-db.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
