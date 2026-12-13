# public.normalization_rule_versions

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| version | integer | false | — |
| configuration_snapshot | jsonb | false | — |
| created_by | uuid | true | — |
| created_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
CHECK ((jsonb_typeof(configuration_snapshot) = 'object'::text));
```

```sql
FOREIGN KEY (created_by) REFERENCES directapply_auth."user"(id) ON DELETE RESTRICT;
```

```sql
PRIMARY KEY (version);
```

```sql
CHECK ((version > 0));
```

## Indexes

```sql
CREATE UNIQUE INDEX normalization_rule_versions_pkey ON public.normalization_rule_versions USING btree (version);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "normalization_select",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "normalization_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  },
  {
    "policyname": "sync_read",
    "roles": "{directapply_worker}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  }
]
```

## Migration references

- [database/migrations/20261130020000_normalization.sql](../../database/migrations/20261130020000_normalization.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)

## Referencing modules

- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/intelligence/seed-db.ts](../../server/intelligence/seed-db.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/normalization/seed-db.ts](../../server/normalization/seed-db.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/normalization-integration.spec.ts](../../tests/normalization-integration.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
