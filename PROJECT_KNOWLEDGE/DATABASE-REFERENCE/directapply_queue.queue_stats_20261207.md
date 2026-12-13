# directapply_queue.queue_stats_20261207

Application table in the directapply_queue schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| name | text | false | — |
| deferred_count | integer | false | 0 |
| queued_count | integer | false | 0 |
| ready_count | integer | false | 0 |
| active_count | integer | false | 0 |
| failed_count | integer | false | 0 |
| total_count | integer | false | 0 |
| created_delta | integer | true | — |
| completed_delta | integer | true | — |
| failed_delta | integer | true | — |
| delta_seconds | integer | true | — |
| delta_on | timestamp with time zone | true | — |
| wait_bins | integer[] | true | — |
| run_bins | integer[] | true | — |
| ready_oldest_seconds | integer | true | — |
| captured_on | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
PRIMARY KEY (id, captured_on);
```

## Indexes

```sql
CREATE INDEX queue_stats_20261207_name_captured_on_deferred_count_queued_idx ON directapply_queue.queue_stats_20261207 USING btree (name, captured_on DESC) INCLUDE (deferred_count, queued_count, ready_count, active_count, failed_count, total_count);
```

```sql
CREATE UNIQUE INDEX queue_stats_20261207_pkey ON directapply_queue.queue_stats_20261207 USING btree (id, captured_on);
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
