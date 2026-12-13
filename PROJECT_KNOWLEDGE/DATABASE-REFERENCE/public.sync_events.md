# public.sync_events

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | bigint | false | — |
| run_id | uuid | true | — |
| worker_id | uuid | true | — |
| actor_id | uuid | true | — |
| event | text | false | — |
| code | text | true | — |
| created_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
FOREIGN KEY (actor_id) REFERENCES directapply_auth."user"(id);
```

```sql
CHECK ((length(event) <= 80));
```

```sql
PRIMARY KEY (id);
```

```sql
FOREIGN KEY (run_id) REFERENCES sync_runs(id);
```

```sql
FOREIGN KEY (worker_id) REFERENCES sync_workers(id);
```

## Indexes

```sql
CREATE UNIQUE INDEX sync_events_pkey ON public.sync_events USING btree (id);
```

```sql
CREATE INDEX sync_events_retention ON public.sync_events USING btree (created_at);
```

```sql
CREATE INDEX sync_events_run ON public.sync_events USING btree (run_id, created_at, id);
```

## Write guards / triggers

```sql
CREATE TRIGGER audit_sync_operation AFTER INSERT ON public.sync_events FOR EACH ROW EXECUTE FUNCTION directapply_auth.audit_sync_operation();
```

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
- [database/migrations/20261201030000_synchronization_controls.sql](../../database/migrations/20261201030000_synchronization_controls.sql)
- [database/migrations/20261202020000_admin_audit_sync.sql](../../database/migrations/20261202020000_admin_audit_sync.sql)

## Referencing modules

- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [server/sync/repository.ts](../../server/sync/repository.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
