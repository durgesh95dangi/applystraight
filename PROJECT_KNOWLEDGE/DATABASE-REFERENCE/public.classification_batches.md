# public.classification_batches

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| scope | jsonb | false | — |
| total | integer | false | — |
| status | text | false | 'pending'::text |
| requested_by | uuid | false | — |
| created_at | timestamp with time zone | false | now() |
| completed_at | timestamp with time zone | true | — |

## Constraints and deletion behavior

```sql
PRIMARY KEY (id);
```

```sql
FOREIGN KEY (requested_by) REFERENCES directapply_auth."user"(id);
```

## Indexes

```sql
CREATE UNIQUE INDEX classification_batches_pkey ON public.classification_batches USING btree (id);
```

```sql
CREATE UNIQUE INDEX one_classification_batch ON public.classification_batches USING btree ((true)) WHERE (status = 'pending'::text);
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
- [server/intelligence/worker.ts](../../server/intelligence/worker.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
