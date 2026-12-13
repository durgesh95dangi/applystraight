# directapply_queue.instance

Application table in the directapply_queue schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | — |
| name | text | true | — |
| host | text | false | — |
| pid | integer | false | — |
| version | text | false | — |
| node_version | text | false | — |
| application_name | text | true | — |
| heartbeat_seconds | integer | false | — |
| supervise | boolean | false | — |
| schedule | boolean | false | — |
| migrate | boolean | false | — |
| persist_queue_stats | boolean | false | — |
| persist_warnings | boolean | false | — |
| pool_max | integer | true | — |
| pool_total | integer | true | — |
| pool_idle | integer | true | — |
| pool_waiting | integer | true | — |
| workers | jsonb | false | '[]'::jsonb |
| metrics | jsonb | true | — |
| config | jsonb | false | '{}'::jsonb |
| crash_restarts | integer | false | 0 |
| crash_restarts_since | timestamp with time zone | true | — |
| started_on | timestamp with time zone | false | now() |
| heartbeat_on | timestamp with time zone | false | now() |
| stopped_on | timestamp with time zone | true | — |

## Constraints and deletion behavior

```sql
PRIMARY KEY (id);
```

## Indexes

```sql
CREATE UNIQUE INDEX instance_pkey ON directapply_queue.instance USING btree (id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[]
```

## Migration references

pg-boss construction plans in scripts/migrate.mjs create queue internals.

## Referencing modules

Managed through database functions, Better Auth, pg-boss or generated SQL; inspect function definitions.

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
