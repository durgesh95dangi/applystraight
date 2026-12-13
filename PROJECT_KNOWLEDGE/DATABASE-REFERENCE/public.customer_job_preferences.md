# public.customer_job_preferences

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| user_id | uuid | false | — |
| experience_level | text | false | 'open'::text |
| open_to_any_role | boolean | false | false |
| open_to_any_location | boolean | false | false |
| created_at | timestamp with time zone | false | now() |
| updated_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
CHECK ((updated_at >= created_at));
```

```sql
CHECK ((experience_level = ANY (ARRAY['internship'::text, 'entry'::text, 'junior'::text, 'mid'::text, 'senior'::text, 'lead'::text, 'staff'::text, 'principal'::text, 'manager'::text, 'director'::text, 'executive'::text, 'open'::text])));
```

```sql
PRIMARY KEY (id);
```

```sql
FOREIGN KEY (user_id) REFERENCES directapply_auth."user"(id) ON DELETE CASCADE;
```

```sql
UNIQUE (user_id);
```

## Indexes

```sql
CREATE UNIQUE INDEX customer_job_preferences_pkey ON public.customer_job_preferences USING btree (id);
```

```sql
CREATE UNIQUE INDEX customer_job_preferences_user_id_key ON public.customer_job_preferences USING btree (user_id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "customer_job_preferences_owner_isolation",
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
