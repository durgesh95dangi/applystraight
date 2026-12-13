# public.customer_preferred_roles

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| user_id | uuid | false | — |
| normalized_role_id | text | true | — |
| custom_role_text | text | true | — |
| preference_priority | integer | false | 1 |
| created_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
CHECK ((((normalized_role_id IS NOT NULL) AND (custom_role_text IS NULL)) OR ((normalized_role_id IS NULL) AND (custom_role_text IS NOT NULL))));
```

```sql
CHECK (((custom_role_text IS NULL) OR ((length(btrim(custom_role_text)) >= 1) AND (length(btrim(custom_role_text)) <= 120))));
```

```sql
FOREIGN KEY (normalized_role_id) REFERENCES job_roles(id) ON DELETE RESTRICT;
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK (((preference_priority >= 1) AND (preference_priority <= 20)));
```

```sql
FOREIGN KEY (user_id) REFERENCES directapply_auth."user"(id) ON DELETE CASCADE;
```

## Indexes

```sql
CREATE UNIQUE INDEX customer_pref_role_custom_key ON public.customer_preferred_roles USING btree (user_id, lower(custom_role_text)) WHERE (custom_role_text IS NOT NULL);
```

```sql
CREATE UNIQUE INDEX customer_pref_role_norm_key ON public.customer_preferred_roles USING btree (user_id, normalized_role_id) WHERE (normalized_role_id IS NOT NULL);
```

```sql
CREATE INDEX customer_pref_roles_user ON public.customer_preferred_roles USING btree (user_id, preference_priority);
```

```sql
CREATE UNIQUE INDEX customer_preferred_roles_pkey ON public.customer_preferred_roles USING btree (id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "customer_preferred_roles_owner_isolation",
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
