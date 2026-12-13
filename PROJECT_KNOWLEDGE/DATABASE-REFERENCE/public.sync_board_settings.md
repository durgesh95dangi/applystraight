# public.sync_board_settings

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| board_id | uuid | false | — |
| version | integer | false | 1 |
| sync_enabled | boolean | false | false |
| interval_minutes | integer | true | — |
| priority | integer | false | 0 |
| publication_policy | text | false | 'inherit'::text |
| next_sync_at | timestamp with time zone | true | — |
| last_started_at | timestamp with time zone | true | — |
| last_completed_at | timestamp with time zone | true | — |
| last_success_at | timestamp with time zone | true | — |
| last_complete_snapshot_at | timestamp with time zone | true | — |
| last_failed_at | timestamp with time zone | true | — |
| consecutive_failures | integer | false | 0 |
| consecutive_empty | integer | false | 0 |
| paused_reason | text | true | — |
| updated_by | uuid | true | — |
| paused_at | timestamp with time zone | true | — |

## Constraints and deletion behavior

```sql
FOREIGN KEY (board_id) REFERENCES company_boards(id) ON DELETE RESTRICT;
```

```sql
CHECK (((interval_minutes >= 30) AND (interval_minutes <= 10080)));
```

```sql
PRIMARY KEY (board_id);
```

```sql
CHECK (((priority >= 0) AND (priority <= 100)));
```

```sql
CHECK ((publication_policy = ANY (ARRAY['inherit'::text, 'draft'::text, 'auto'::text])));
```

```sql
FOREIGN KEY (updated_by) REFERENCES directapply_auth."user"(id);
```

## Indexes

```sql
CREATE UNIQUE INDEX sync_board_settings_pkey ON public.sync_board_settings USING btree (board_id);
```

```sql
CREATE INDEX sync_due ON public.sync_board_settings USING btree (next_sync_at, priority DESC) WHERE sync_enabled;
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
- [database/migrations/20261204020000_company_only_scheduling.sql](../../database/migrations/20261204020000_company_only_scheduling.sql)

## Referencing modules

- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/sync/repository.ts](../../server/sync/repository.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/synchronization.spec.ts](../../tests/synchronization.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
