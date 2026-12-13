# public.company_sync_schedules

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| company_id | uuid | false | — |
| enabled | boolean | false | false |
| timezone | text | false | 'Asia/Kolkata'::text |
| daily_times | time without time zone[] | false | ARRAY['09:00:00'::time without time zone, '21:00:00'::time without time zone] |
| next_run_at | timestamp with time zone | true | — |
| last_queued_at | timestamp with time zone | true | — |
| version | integer | false | 1 |
| updated_at | timestamp with time zone | false | clock_timestamp() |
| updated_by | uuid | true | — |

## Constraints and deletion behavior

```sql
FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
```

```sql
CHECK (((cardinality(daily_times) >= 1) AND (cardinality(daily_times) <= 3)));
```

```sql
CHECK ((array_position(daily_times, NULL::time without time zone) IS NULL));
```

```sql
PRIMARY KEY (company_id);
```

```sql
FOREIGN KEY (updated_by) REFERENCES directapply_auth."user"(id);
```

```sql
CHECK ((version > 0));
```

## Indexes

```sql
CREATE INDEX company_sync_due ON public.company_sync_schedules USING btree (next_run_at) WHERE enabled;
```

```sql
CREATE UNIQUE INDEX company_sync_schedules_pkey ON public.company_sync_schedules USING btree (company_id);
```

## Write guards / triggers

```sql
CREATE TRIGGER company_sync_guard BEFORE INSERT OR UPDATE ON public.company_sync_schedules FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_company_sync_schedule();
```

## Policies

```json
[
  {
    "policyname": "company_schedule_web",
    "roles": "{directapply_server}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  },
  {
    "policyname": "company_schedule_worker",
    "roles": "{directapply_worker}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261204010000_company_daily_schedules.sql](../../database/migrations/20261204010000_company_daily_schedules.sql)
- [database/migrations/20261204020000_company_only_scheduling.sql](../../database/migrations/20261204020000_company_only_scheduling.sql)
- [database/migrations/20261204030000_company_default_schedule.sql](../../database/migrations/20261204030000_company_default_schedule.sql)

## Referencing modules

- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/sync/company-schedules.ts](../../server/sync/company-schedules.ts)
- [server/sync/repository.ts](../../server/sync/repository.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/synchronization.spec.ts](../../tests/synchronization.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
