# public.role_aliases

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | text | false | — |
| role_id | text | false | — |
| title | text | false | — |
| normalized_title | text | false | — |
| match_type | text | false | 'normalized'::text |
| context | text | false | ''::text |
| priority | integer | false | 100 |
| is_enabled | boolean | false | true |
| created_by | uuid | true | — |
| created_at | timestamp with time zone | false | now() |
| updated_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
FOREIGN KEY (created_by) REFERENCES directapply_auth."user"(id);
```

```sql
CHECK ((match_type = ANY (ARRAY['exact'::text, 'normalized'::text, 'phrase'::text])));
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK (((priority >= 0) AND (priority <= 10000)));
```

```sql
FOREIGN KEY (role_id) REFERENCES job_roles(id);
```

```sql
UNIQUE (role_id, normalized_title, match_type, context);
```

## Indexes

```sql
CREATE INDEX role_alias_lookup ON public.role_aliases USING btree (normalized_title) WHERE is_enabled;
```

```sql
CREATE UNIQUE INDEX role_aliases_pkey ON public.role_aliases USING btree (id);
```

```sql
CREATE UNIQUE INDEX role_aliases_role_id_normalized_title_match_type_context_key ON public.role_aliases USING btree (role_id, normalized_title, match_type, context);
```

```sql
CREATE INDEX role_aliases_trgm_idx ON public.role_aliases USING gin (normalized_title gin_trgm_ops) WHERE is_enabled;
```

## Write guards / triggers

```sql
CREATE TRIGGER intelligence_write BEFORE INSERT OR UPDATE ON public.role_aliases FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_normalization_write();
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
- [database/migrations/20261205030000_customer_search.sql](../../database/migrations/20261205030000_customer_search.sql)

## Referencing modules

- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [server/customer/repository.ts](../../server/customer/repository.ts)
- [server/customer/search.ts](../../server/customer/search.ts)
- [server/intelligence/merge.ts](../../server/intelligence/merge.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/intelligence/seed-db.ts](../../server/intelligence/seed-db.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
