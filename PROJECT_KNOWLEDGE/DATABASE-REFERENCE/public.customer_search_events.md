# public.customer_search_events

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| event_type | text | false | — |
| user_id | uuid | true | — |
| filter_meta | jsonb | false | '{}'::jsonb |
| result_count | integer | false | 0 |
| created_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
CHECK ((event_type = ANY (ARRAY['search_performed'::text, 'filters_applied'::text, 'no_result_search'::text, 'recommendation_viewed'::text, 'preference_updated'::text])));
```

```sql
CHECK (((jsonb_typeof(filter_meta) = 'object'::text) AND (octet_length((filter_meta)::text) <= 4096)));
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK ((result_count >= 0));
```

```sql
FOREIGN KEY (user_id) REFERENCES directapply_auth."user"(id) ON DELETE SET NULL;
```

## Indexes

```sql
CREATE UNIQUE INDEX customer_search_events_pkey ON public.customer_search_events USING btree (id);
```

```sql
CREATE INDEX customer_search_events_recent_idx ON public.customer_search_events USING btree (created_at DESC, event_type);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "customer_search_events_select",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "customer_search_events_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261205030000_customer_search.sql](../../database/migrations/20261205030000_customer_search.sql)

## Referencing modules

- [server/customer/search.ts](../../server/customer/search.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
