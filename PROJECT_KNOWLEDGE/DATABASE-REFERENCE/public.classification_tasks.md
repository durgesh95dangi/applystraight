# public.classification_tasks

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| job_id | uuid | false | — |
| generation | integer | false | 1 |
| queue_id | uuid | true | — |
| enqueued_generation | integer | true | — |
| status | text | false | 'pending'::text |
| attempts | integer | false | 0 |
| error_code | text | true | — |
| requested_at | timestamp with time zone | false | now() |
| completed_at | timestamp with time zone | true | — |

## Constraints and deletion behavior

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id);
```

```sql
PRIMARY KEY (job_id);
```

```sql
CHECK ((status = ANY (ARRAY['pending'::text, 'running'::text, 'completed'::text, 'failed'::text])));
```

## Indexes

```sql
CREATE INDEX classification_task_pending ON public.classification_tasks USING btree (requested_at) WHERE (status = 'pending'::text);
```

```sql
CREATE UNIQUE INDEX classification_tasks_pkey ON public.classification_tasks USING btree (job_id);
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
- [server/intelligence/merge.ts](../../server/intelligence/merge.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/intelligence/service.ts](../../server/intelligence/service.ts)
- [server/intelligence/worker.ts](../../server/intelligence/worker.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
