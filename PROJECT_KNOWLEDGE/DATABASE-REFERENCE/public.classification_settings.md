# public.classification_settings

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | boolean | false | true |
| version | integer | false | 1 |
| matching_version | integer | false | 1 |
| configuration | jsonb | false | '{"batch_size": 50, "max_attempts": 3, "skill_weight": 30, "title_weight": 70, "ambiguity_margin": 8, "assign_threshold": 65, "review_threshold": 75, "secondary_threshold": 70}'::jsonb |
| updated_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
CHECK (id);
```

```sql
PRIMARY KEY (id);
```

## Indexes

```sql
CREATE UNIQUE INDEX classification_settings_pkey ON public.classification_settings USING btree (id);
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

## Referencing modules

- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/intelligence/seed-db.ts](../../server/intelligence/seed-db.ts)
- [server/intelligence/service.ts](../../server/intelligence/service.ts)
- [server/intelligence/worker.ts](../../server/intelligence/worker.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
