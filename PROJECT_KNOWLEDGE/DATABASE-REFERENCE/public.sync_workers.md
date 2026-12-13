# public.sync_workers

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | — |
| kind | text | false | — |
| started_at | timestamp with time zone | false | now() |
| heartbeat_at | timestamp with time zone | false | now() |
| stopped_at | timestamp with time zone | true | — |
| completed | integer | false | 0 |
| failed | integer | false | 0 |
| scheduler_last_at | timestamp with time zone | true | — |
| scheduler_duration_ms | integer | true | — |
| scheduler_next_at | timestamp with time zone | true | — |
| configured_concurrency | integer | true | — |

## Constraints and deletion behavior

```sql
CHECK ((kind = ANY (ARRAY['worker'::text, 'scheduler'::text])));
```

```sql
PRIMARY KEY (id);
```

## Indexes

```sql
CREATE UNIQUE INDEX sync_workers_pkey ON public.sync_workers USING btree (id);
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
- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)

## Referencing modules

- [scripts/qa-live-worker.mjs](../../scripts/qa-live-worker.mjs)
- [scripts/sync-health.mjs](../../scripts/sync-health.mjs)
- [scripts/sync-worker.mjs](../../scripts/sync-worker.mjs)
- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-production-runtime.mjs](../../scripts/verify-production-runtime.mjs)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/sync/repository.ts](../../server/sync/repository.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
