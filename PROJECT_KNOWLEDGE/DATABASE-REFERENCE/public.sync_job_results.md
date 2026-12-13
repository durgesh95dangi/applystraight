# public.sync_job_results

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| run_id | uuid | false | — |
| external_job_id | text | false | — |
| outcome | text | false | — |

## Constraints and deletion behavior

```sql
CHECK ((outcome = ANY (ARRAY['new'::text, 'updated'::text, 'normalization'::text, 'unchanged'::text])));
```

```sql
PRIMARY KEY (run_id, external_job_id);
```

```sql
FOREIGN KEY (run_id) REFERENCES sync_runs(id);
```

## Indexes

```sql
CREATE UNIQUE INDEX sync_job_results_pkey ON public.sync_job_results USING btree (run_id, external_job_id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "sync_results",
    "roles": "{directapply_worker}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261201030000_synchronization_controls.sql](../../database/migrations/20261201030000_synchronization_controls.sql)

## Referencing modules

- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
