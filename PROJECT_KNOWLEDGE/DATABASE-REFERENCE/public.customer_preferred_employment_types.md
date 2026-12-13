# public.customer_preferred_employment_types

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| user_id | uuid | false | — |
| employment_type | text | false | — |
| created_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
CHECK ((employment_type = ANY (ARRAY['full_time'::text, 'part_time'::text, 'contract'::text, 'temporary'::text, 'internship'::text, 'freelance'::text, 'no_preference'::text])));
```

```sql
PRIMARY KEY (user_id, employment_type);
```

```sql
FOREIGN KEY (user_id) REFERENCES directapply_auth."user"(id) ON DELETE CASCADE;
```

## Indexes

```sql
CREATE UNIQUE INDEX customer_preferred_employment_types_pkey ON public.customer_preferred_employment_types USING btree (user_id, employment_type);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "customer_preferred_employment_types_owner_isolation",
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
