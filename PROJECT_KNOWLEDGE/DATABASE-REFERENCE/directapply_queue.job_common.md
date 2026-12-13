# directapply_queue.job_common

Application table in the directapply_queue schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **false**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| name | text | false | — |
| priority | integer | false | 0 |
| data | jsonb | true | — |
| state | directapply_queue.job_state | false | 'created'::directapply_queue.job_state |
| retry_limit | integer | false | 2 |
| retry_count | integer | false | 0 |
| retry_delay | integer | false | 0 |
| retry_backoff | boolean | false | false |
| retry_delay_max | integer | true | — |
| expire_seconds | integer | false | 900 |
| deletion_seconds | integer | false | 604800 |
| singleton_key | text | true | — |
| singleton_on | timestamp without time zone | true | — |
| group_id | text | true | — |
| group_tier | text | true | — |
| start_after | timestamp with time zone | false | now() |
| created_on | timestamp with time zone | false | now() |
| started_on | timestamp with time zone | true | — |
| completed_on | timestamp with time zone | true | — |
| keep_until | timestamp with time zone | false | (now() + '336:00:00'::interval) |
| output | jsonb | true | — |
| dead_letter | text | true | — |
| policy | text | true | — |
| heartbeat_on | timestamp with time zone | true | — |
| heartbeat_seconds | integer | true | — |
| blocked | boolean | false | false |
| blocking | boolean | false | false |
| pending_dependencies | integer | false | 0 |
| source_name | text | true | — |
| source_id | uuid | true | — |
| source_created_on | timestamp with time zone | true | — |
| source_retry_count | integer | true | — |
| source_output | jsonb | true | — |
| source_root_id | uuid | true | — |
| trace_context | jsonb | true | — |
| upsert_by_key | boolean | true | — |

## Constraints and deletion behavior

```sql
FOREIGN KEY (dead_letter) REFERENCES directapply_queue.queue(name) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
```

```sql
PRIMARY KEY (name, id);
```

```sql
CHECK ((NOT ((policy = 'key_strict_fifo'::text) AND (singleton_key IS NULL))));
```

```sql
FOREIGN KEY (name) REFERENCES directapply_queue.queue(name) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
```

## Indexes

```sql
CREATE UNIQUE INDEX job_common_i1 ON directapply_queue.job_common USING btree (name, COALESCE(singleton_key, ''::text)) WHERE ((state = 'created'::directapply_queue.job_state) AND (policy = 'short'::text));
```

```sql
CREATE INDEX job_common_i10 ON directapply_queue.job_common USING btree (name, singleton_key, state DESC, created_on, id) INCLUDE (start_after) WHERE ((state < 'active'::directapply_queue.job_state) AND (NOT blocked) AND (policy = 'key_strict_fifo'::text));
```

```sql
CREATE INDEX job_common_i11 ON directapply_queue.job_common USING btree (name, priority DESC, created_on, start_after) WHERE ((state < 'active'::directapply_queue.job_state) AND (NOT blocked));
```

```sql
CREATE INDEX job_common_i12 ON directapply_queue.job_common USING btree (source_root_id) WHERE (source_root_id IS NOT NULL);
```

```sql
CREATE UNIQUE INDEX job_common_i13 ON directapply_queue.job_common USING btree (name, singleton_key) WHERE ((state = 'created'::directapply_queue.job_state) AND upsert_by_key);
```

```sql
CREATE INDEX job_common_i14 ON directapply_queue.job_common USING btree (name, state, blocked, start_after) WHERE (state = ANY (ARRAY['created'::directapply_queue.job_state, 'retry'::directapply_queue.job_state, 'active'::directapply_queue.job_state, 'failed'::directapply_queue.job_state]));
```

```sql
CREATE INDEX job_common_i15 ON directapply_queue.job_common USING btree (name, created_on);
```

```sql
CREATE INDEX job_common_i16 ON directapply_queue.job_common USING btree (name, completed_on) WHERE (completed_on IS NOT NULL);
```

```sql
CREATE INDEX job_common_i17 ON directapply_queue.job_common USING btree (name, singleton_key, created_on) WHERE ((state < 'active'::directapply_queue.job_state) AND (singleton_key IS NOT NULL));
```

```sql
CREATE UNIQUE INDEX job_common_i2 ON directapply_queue.job_common USING btree (name, COALESCE(singleton_key, ''::text)) WHERE ((state = 'active'::directapply_queue.job_state) AND (policy = 'singleton'::text));
```

```sql
CREATE UNIQUE INDEX job_common_i3 ON directapply_queue.job_common USING btree (name, state, COALESCE(singleton_key, ''::text)) WHERE ((state <= 'active'::directapply_queue.job_state) AND (policy = 'stately'::text));
```

```sql
CREATE UNIQUE INDEX job_common_i4 ON directapply_queue.job_common USING btree (name, singleton_on, COALESCE(singleton_key, ''::text)) WHERE ((state <> 'cancelled'::directapply_queue.job_state) AND (singleton_on IS NOT NULL));
```

```sql
CREATE UNIQUE INDEX job_common_i6 ON directapply_queue.job_common USING btree (name, COALESCE(singleton_key, ''::text)) WHERE ((state <= 'active'::directapply_queue.job_state) AND (policy = 'exclusive'::text));
```

```sql
CREATE INDEX job_common_i7 ON directapply_queue.job_common USING btree (name, group_id) WHERE ((state = 'active'::directapply_queue.job_state) AND (group_id IS NOT NULL));
```

```sql
CREATE UNIQUE INDEX job_common_i8 ON directapply_queue.job_common USING btree (name, singleton_key) WHERE ((state = ANY (ARRAY['active'::directapply_queue.job_state, 'retry'::directapply_queue.job_state, 'failed'::directapply_queue.job_state])) AND (policy = 'key_strict_fifo'::text));
```

```sql
CREATE INDEX job_common_i9 ON directapply_queue.job_common USING btree (name, id) WHERE (blocking AND (state = 'completed'::directapply_queue.job_state));
```

```sql
CREATE UNIQUE INDEX job_common_pkey ON directapply_queue.job_common USING btree (name, id);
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
