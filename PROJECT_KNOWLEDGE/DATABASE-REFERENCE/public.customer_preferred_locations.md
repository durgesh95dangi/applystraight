# public.customer_preferred_locations

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| user_id | uuid | false | — |
| country_code | text | false | — |
| country_name | text | false | — |
| state_or_region | text | true | — |
| city | text | true | — |
| location_type | text | false | — |
| normalized_location_id | text | true | — |
| preference_priority | integer | false | 1 |
| created_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
CHECK (((city IS NULL) OR (length(btrim(city)) <= 120)));
```

```sql
CHECK ((country_code ~ '^[A-Z]{2}$'::text));
```

```sql
CHECK (((length(btrim(country_name)) >= 1) AND (length(btrim(country_name)) <= 120)));
```

```sql
CHECK ((location_type = ANY (ARRAY['country'::text, 'region'::text, 'city'::text])));
```

```sql
CHECK (((normalized_location_id IS NULL) OR (length(normalized_location_id) <= 200)));
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK (((preference_priority >= 1) AND (preference_priority <= 20)));
```

```sql
CHECK (((state_or_region IS NULL) OR (length(btrim(state_or_region)) <= 120)));
```

```sql
FOREIGN KEY (user_id) REFERENCES directapply_auth."user"(id) ON DELETE CASCADE;
```

## Indexes

```sql
CREATE UNIQUE INDEX customer_pref_location_unique ON public.customer_preferred_locations USING btree (user_id, country_code, COALESCE(lower(state_or_region), ''::text), COALESCE(lower(city), ''::text), location_type);
```

```sql
CREATE INDEX customer_pref_locations_user ON public.customer_preferred_locations USING btree (user_id, preference_priority);
```

```sql
CREATE UNIQUE INDEX customer_preferred_locations_pkey ON public.customer_preferred_locations USING btree (id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "customer_preferred_locations_owner_isolation",
    "roles": "{directapply_server}",
    "cmd": "ALL",
    "qual": "(user_id = (NULLIF(current_setting('directapply.customer_id'::text, true), ''::text))::uuid)",
    "with_check": "(user_id = (NULLIF(current_setting('directapply.customer_id'::text, true), ''::text))::uuid)"
  }
]
```

## Migration references

- [database/migrations/20261205020000_customer_foundation.sql](../../database/migrations/20261205020000_customer_foundation.sql)

## Referencing modules

- [server/customer/repository.ts](../../server/customer/repository.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
