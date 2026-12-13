# public.skill_aliases

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | text | false | — |
| skill_id | text | false | — |
| name | text | false | — |
| normalized_name | text | false | — |
| context | text | false | ''::text |
| is_enabled | boolean | false | true |
| created_by | uuid | true | — |
| created_at | timestamp with time zone | false | now() |
| updated_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
FOREIGN KEY (created_by) REFERENCES directapply_auth."user"(id);
```

```sql
PRIMARY KEY (id);
```

```sql
FOREIGN KEY (skill_id) REFERENCES skills(id);
```

```sql
UNIQUE (skill_id, normalized_name);
```

## Indexes

```sql
CREATE INDEX skill_alias_lookup ON public.skill_aliases USING btree (normalized_name) WHERE is_enabled;
```

```sql
CREATE UNIQUE INDEX skill_aliases_pkey ON public.skill_aliases USING btree (id);
```

```sql
CREATE UNIQUE INDEX skill_aliases_skill_id_normalized_name_key ON public.skill_aliases USING btree (skill_id, normalized_name);
```

## Write guards / triggers

```sql
CREATE TRIGGER intelligence_write BEFORE INSERT OR UPDATE ON public.skill_aliases FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_normalization_write();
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

- [server/intelligence/merge.ts](../../server/intelligence/merge.ts)
- [server/intelligence/seed-db.ts](../../server/intelligence/seed-db.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
