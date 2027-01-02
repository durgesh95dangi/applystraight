# public.sync_observations

**No longer written (29 December 2026).** Nothing reads it; the worker only deletes its old rows. See [Job pipeline](../JOB-PIPELINE.md), "Fields we keep".

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| run_id | uuid | false | — |
| external_job_id | text | false | — |

## Constraints and deletion behavior

```sql
CHECK (((length(external_job_id) >= 1) AND (length(external_job_id) <= 200)));
```

```sql
PRIMARY KEY (run_id, external_job_id);
```

```sql
FOREIGN KEY (run_id) REFERENCES sync_runs(id);
```

## Indexes

```sql
CREATE UNIQUE INDEX sync_observations_pkey ON public.sync_observations USING btree (run_id, external_job_id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "sync_backend",
    "roles": "{directapply_server,directapply_worker}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)

## Referencing modules

- [server/sync/worker.ts](../../server/sync/worker.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
