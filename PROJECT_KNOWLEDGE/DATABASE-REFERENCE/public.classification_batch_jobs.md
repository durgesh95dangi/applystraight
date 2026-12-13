# public.classification_batch_jobs

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| batch_id | uuid | false | — |
| job_id | uuid | false | — |
| status | text | false | 'pending'::text |

## Constraints and deletion behavior

```sql
FOREIGN KEY (batch_id) REFERENCES classification_batches(id);
```

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id);
```

```sql
PRIMARY KEY (batch_id, job_id);
```

## Indexes

```sql
CREATE INDEX classification_batch_job ON public.classification_batch_jobs USING btree (job_id) WHERE (status = 'pending'::text);
```

```sql
CREATE UNIQUE INDEX classification_batch_jobs_pkey ON public.classification_batch_jobs USING btree (batch_id, job_id);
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

- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/intelligence/worker.ts](../../server/intelligence/worker.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
