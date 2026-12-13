# public.customer_profiles

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| user_id | uuid | false | — |
| display_name | text | true | — |
| avatar_url | text | true | — |
| current_job_title | text | true | — |
| current_country_code | text | true | — |
| current_city | text | true | — |
| experience_level | text | false | 'open'::text |
| onboarding_status | text | false | 'not_started'::text |
| onboarding_current_step | integer | false | 1 |
| onboarding_completed_at | timestamp with time zone | true | — |
| created_at | timestamp with time zone | false | now() |
| updated_at | timestamp with time zone | false | now() |

## Constraints and deletion behavior

```sql
CHECK (((avatar_url IS NULL) OR ((length(avatar_url) <= 2048) AND (avatar_url ~ '^https?://[^[:space:]]+$'::text))));
```

```sql
CHECK (((onboarding_status <> 'completed'::text) OR (onboarding_completed_at IS NOT NULL)));
```

```sql
CHECK ((updated_at >= created_at));
```

```sql
CHECK (((current_city IS NULL) OR (length(btrim(current_city)) <= 120)));
```

```sql
CHECK (((current_country_code IS NULL) OR (current_country_code ~ '^[A-Z]{2}$'::text)));
```

```sql
CHECK (((current_job_title IS NULL) OR (length(btrim(current_job_title)) <= 160)));
```

```sql
CHECK (((display_name IS NULL) OR ((length(btrim(display_name)) >= 1) AND (length(btrim(display_name)) <= 100))));
```

```sql
CHECK ((experience_level = ANY (ARRAY['internship'::text, 'entry'::text, 'junior'::text, 'mid'::text, 'senior'::text, 'lead'::text, 'staff'::text, 'principal'::text, 'manager'::text, 'director'::text, 'executive'::text, 'open'::text])));
```

```sql
CHECK (((onboarding_current_step >= 1) AND (onboarding_current_step <= 6)));
```

```sql
CHECK ((onboarding_status = ANY (ARRAY['not_started'::text, 'in_progress'::text, 'completed'::text])));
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
CREATE INDEX customer_profiles_onboarding ON public.customer_profiles USING btree (onboarding_status, user_id);
```

```sql
CREATE UNIQUE INDEX customer_profiles_pkey ON public.customer_profiles USING btree (id);
```

```sql
CREATE UNIQUE INDEX customer_profiles_user_id_key ON public.customer_profiles USING btree (user_id);
```

## Write guards / triggers

None on this object.

## Policies

```json
[
  {
    "policyname": "customer_profiles_owner_isolation",
    "roles": "{directapply_server}",
    "cmd": "ALL",
    "qual": "(user_id = (NULLIF(current_setting('directapply.customer_id'::text, true), ''::text))::uuid)",
    "with_check": "(user_id = (NULLIF(current_setting('directapply.customer_id'::text, true), ''::text))::uuid)"
  }
]
```

## Migration references

- [database/migrations/20261205020000_customer_foundation.sql](../../database/migrations/20261205020000_customer_foundation.sql)
- [database/migrations/20261206010000_customer_completion.sql](../../database/migrations/20261206010000_customer_completion.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)

## Referencing modules

- [server/customer/repository.ts](../../server/customer/repository.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
