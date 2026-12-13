# public.operational_alerts

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| dedup_key | text | false | — |
| type | text | false | — |
| severity | text | false | — |
| status | text | false | 'open'::text |
| message | text | false | — |
| company_id | uuid | true | — |
| board_id | uuid | true | — |
| task_id | uuid | true | — |
| first_detected_at | timestamp with time zone | false | now() |
| last_detected_at | timestamp with time zone | false | now() |
| occurrences | integer | false | 1 |
| last_notified_at | timestamp with time zone | false | now() |
| acknowledged_by | uuid | true | — |
| acknowledged_at | timestamp with time zone | true | — |
| resolved_by | uuid | true | — |
| resolved_at | timestamp with time zone | true | — |
| resolution_note | text | true | — |
| version | integer | false | 1 |

## Constraints and deletion behavior

```sql
FOREIGN KEY (acknowledged_by) REFERENCES directapply_auth."user"(id);
```

```sql
FOREIGN KEY (board_id) REFERENCES company_boards(id);
```

```sql
FOREIGN KEY (company_id) REFERENCES companies(id);
```

```sql
UNIQUE (dedup_key);
```

```sql
PRIMARY KEY (id);
```

```sql
FOREIGN KEY (resolved_by) REFERENCES directapply_auth."user"(id);
```

```sql
CHECK ((severity = ANY (ARRAY['information'::text, 'warning'::text, 'critical'::text])));
```

```sql
CHECK ((status = ANY (ARRAY['open'::text, 'acknowledged'::text, 'resolved'::text])));
```

## Indexes

```sql
CREATE INDEX operational_alert_status ON public.operational_alerts USING btree (status, severity, last_detected_at DESC);
```

```sql
CREATE UNIQUE INDEX operational_alerts_dedup_key_key ON public.operational_alerts USING btree (dedup_key);
```

```sql
CREATE UNIQUE INDEX operational_alerts_pkey ON public.operational_alerts USING btree (id);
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

- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [server/companies.ts](../../server/companies.ts)
- [server/imports/worker.ts](../../server/imports/worker.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
