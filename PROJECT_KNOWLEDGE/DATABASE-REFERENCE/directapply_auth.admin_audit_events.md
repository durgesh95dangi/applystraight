# directapply_auth.admin_audit_events

Application view in the directapply_auth schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | true | — |
| created_at | timestamp with time zone | true | — |
| actor_id | uuid | true | — |
| actor_type | text | true | — |
| actor_name | text | true | — |
| action | text | true | — |
| outcome | text | true | — |
| entity_id | uuid | true | — |
| entity_type | text | true | — |
| changed_fields | text[] | true | — |
| previous_values | jsonb | true | — |
| new_values | jsonb | true | — |
| reason | text | true | — |
| correlation_id | uuid | true | — |

## Constraints and deletion behavior

None on this object.

## Indexes

None on this object.

## Write guards / triggers

None on this object.

## Policies

```json
[]
```

## View definition

```sql
 SELECT a.id,
    a.created_at,
    a.actor_id,
    a.actor_type,
    COALESCE(u.name,
        CASE
            WHEN a.actor_type = 'system'::text THEN 'System worker'::text
            ELSE 'Trusted operator'::text
        END) AS actor_name,
    a.event AS action,
    a.outcome,
    a.target_id AS entity_id,
    COALESCE(a.entity_type, split_part(a.event, '.'::text, 1)) AS entity_type,
    a.changed_fields,
    a.previous_values,
    a.new_values,
    a.reason,
    a.correlation_id
   FROM directapply_auth.security_audit_log a
     LEFT JOIN directapply_auth."user" u ON u.id = a.actor_id
UNION ALL
 SELECT a.id,
    a.created_at,
    a.actor_id,
    a.actor_type,
    COALESCE(u.name, 'System worker'::text) AS actor_name,
    a.action,
    'success'::text AS outcome,
    a.job_id AS entity_id,
    'job'::text AS entity_type,
    a.changed_fields,
    a.previous_values,
    a.new_values,
    a.reason,
    a.sync_run_id AS correlation_id
   FROM job_activity_logs a
     LEFT JOIN directapply_auth."user" u ON u.id = a.actor_id;
```

## Migration references

- [database/migrations/20261202010000_admin_completion.sql](../../database/migrations/20261202010000_admin_completion.sql)

## Referencing modules

- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/companies.ts](../../server/companies.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
