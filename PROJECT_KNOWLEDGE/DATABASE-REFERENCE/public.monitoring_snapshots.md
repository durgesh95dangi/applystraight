# public.monitoring_snapshots

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | boolean | false | true |
| sampled_at | timestamp with time zone | false | now() |
| data | jsonb | false | — |

## Constraints and deletion behavior

```sql
CHECK (id);
```

```sql
PRIMARY KEY (id);
```

## Indexes

```sql
CREATE UNIQUE INDEX monitoring_snapshots_pkey ON public.monitoring_snapshots USING btree (id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "admin_backend",
    "roles": "{directapply_server,directapply_worker}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)

## Referencing modules

- [scripts/sync-health.mjs](../../scripts/sync-health.mjs)
- [server/companies.ts](../../server/companies.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
