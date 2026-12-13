# public.sync_settings

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | boolean | false | true |
| version | integer | false | 1 |
| configuration | jsonb | false | — |
| updated_at | timestamp with time zone | false | now() |
| updated_by | uuid | true | — |

## Constraints and deletion behavior

```sql
CHECK ((NOT (configuration ?| ARRAY['paused'::text, 'interval_minutes'::text])));
```

```sql
CHECK (id);
```

```sql
PRIMARY KEY (id);
```

```sql
FOREIGN KEY (updated_by) REFERENCES directapply_auth."user"(id);
```

## Indexes

```sql
CREATE UNIQUE INDEX sync_settings_pkey ON public.sync_settings USING btree (id);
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
- [database/migrations/20261201030000_synchronization_controls.sql](../../database/migrations/20261201030000_synchronization_controls.sql)
- [database/migrations/20261201040000_synchronization_worker_lock.sql](../../database/migrations/20261201040000_synchronization_worker_lock.sql)
- [database/migrations/20261204020000_company_only_scheduling.sql](../../database/migrations/20261204020000_company_only_scheduling.sql)

## Referencing modules

- [server/imports/worker.ts](../../server/imports/worker.ts)
- [server/sync/company-schedules.ts](../../server/sync/company-schedules.ts)
- [server/sync/repository.ts](../../server/sync/repository.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
