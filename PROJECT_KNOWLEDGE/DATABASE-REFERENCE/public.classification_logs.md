# public.classification_logs

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| job_id | uuid | true | — |
| actor_id | uuid | true | — |
| event | text | false | — |
| entity_id | text | true | — |
| details | jsonb | false | '{}'::jsonb |
| created_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
FOREIGN KEY (actor_id) REFERENCES directapply_auth."user"(id);
```

```sql
FOREIGN KEY (job_id) REFERENCES jobs(id);
```

```sql
PRIMARY KEY (id);
```

## Indexes

```sql
CREATE INDEX classification_log_entity ON public.classification_logs USING btree (entity_id, created_at DESC);
```

```sql
CREATE INDEX classification_log_recent ON public.classification_logs USING btree (created_at DESC);
```

```sql
CREATE INDEX classification_log_role ON public.classification_logs USING btree ((((details -> 'record'::text) ->> 'role_id'::text)), created_at DESC);
```

```sql
CREATE INDEX classification_log_skill ON public.classification_logs USING btree ((((details -> 'record'::text) ->> 'skill_id'::text)), created_at DESC);
```

```sql
CREATE UNIQUE INDEX classification_logs_pkey ON public.classification_logs USING btree (id);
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
  }
]
```

## Migration references

- [database/migrations/20261205010000_job_intelligence.sql](../../database/migrations/20261205010000_job_intelligence.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)

## Referencing modules

- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/intelligence/seed-db.ts](../../server/intelligence/seed-db.ts)
- [server/intelligence/service.ts](../../server/intelligence/service.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
