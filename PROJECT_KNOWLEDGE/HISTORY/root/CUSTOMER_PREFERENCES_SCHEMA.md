# Historical document: CUSTOMER_PREFERENCES_SCHEMA.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](CUSTOMER_PREFERENCES_SCHEMA.md.original.txt).

---

# Customer Preferences & Profile Schema — Step 13 (`customer_foundation_v1`)

Migration file: [supabase/migrations/20261205020000_customer_foundation.sql](../../../database/migrations/20261205020000_customer_foundation.sql), registered in `scripts/migrate.mjs` as `customer_foundation_v1`. All changes are additive and non-destructive to existing Better Auth and admin tables.

## Tables & Constraints

### 1. `public.customer_profiles`
One record per Better Auth user (`directapply_auth."user".id`, `ON DELETE CASCADE`).
- `id`: `uuid primary key default gen_random_uuid()`
- `user_id`: `uuid not null unique references directapply_auth."user"(id) on delete cascade`
- `display_name`: `text` (`null` or trimmed length `1..100`)
- `avatar_url`: `text` (`null` or `https?://` URL `<= 2048` chars)
- `current_job_title`: `text` (`null` or trimmed length `<= 160`)
- `current_country_code`: `text` (`null` or ISO alpha-2 `^[A-Z]{2}$`)
- `current_city`: `text` (`null` or trimmed length `<= 120`)
- `experience_level`: `text not null default 'open'` (`internship | entry | junior | mid | senior | lead | staff | principal | manager | director | executive | open`)
- `onboarding_status`: `text not null default 'not_started'` (`not_started | in_progress | completed`)
- `onboarding_current_step`: `integer not null default 1 check (onboarding_current_step between 1 and 6)`
- `onboarding_completed_at`: `timestamptz` (required when `onboarding_status = 'completed'`)
- `created_at`, `updated_at`: `timestamptz not null default now()` (`updated_at >= created_at`)
- Index: `customer_profiles_onboarding (onboarding_status, user_id)`

### 2. `public.customer_job_preferences`
Top-level preference flags and experience tier (`1:1` per user).
- `id`: `uuid primary key default gen_random_uuid()`
- `user_id`: `uuid not null unique references directapply_auth."user"(id) on delete cascade`
- `experience_level`: `text not null default 'open'` (same enum as `customer_profiles`)
- `open_to_any_role`: `boolean not null default false`
- `open_to_any_location`: `boolean not null default false`
- `created_at`, `updated_at`: `timestamptz not null default now()` (`updated_at >= created_at`)

### 3. `public.customer_preferred_roles`
Ordered preferred roles linking to `public.job_roles(id)` OR holding custom role text.
- `id`: `uuid primary key default gen_random_uuid()`
- `user_id`: `uuid not null references directapply_auth."user"(id) on delete cascade`
- `normalized_role_id`: `text references public.job_roles(id) on delete restrict`
- `custom_role_text`: `text check (custom_role_text is null or length(btrim(custom_role_text)) between 1 and 120)`
- `preference_priority`: `integer not null default 1 check (preference_priority between 1 and 20)`
- Check constraint ensures XOR ownership (`normalized_role_id` vs `custom_role_text`).
- Partial unique indexes prevent duplicate normalized role IDs (`customer_pref_role_norm_key`) or case-insensitive custom text (`customer_pref_role_custom_key`) per user.

### 4. `public.customer_preferred_locations`
- `id`, `user_id` (`ON DELETE CASCADE`)
- `country_code` (`^[A-Z]{2}$`), `country_name` (`1..120` chars), `state_or_region` (`<= 120`), `city` (`<= 120`)
- `location_type`: `'country' | 'region' | 'city'`
- `normalized_location_id`: `text` (`<= 200`)
- `preference_priority`: `integer not null default 1 check (1..20)`
- Unique index `customer_pref_location_unique (user_id, country_code, coalesce(lower(state_or_region), ''), coalesce(lower(city), ''), location_type)`.

### 5. `public.customer_preferred_workplace_types`
- Composite primary key `(user_id, workplace_type)` where `workplace_type in ('remote', 'hybrid', 'onsite', 'flexible')`.

### 6. `public.customer_preferred_employment_types`
- Composite primary key `(user_id, employment_type)` where `employment_type in ('full_time', 'part_time', 'contract', 'temporary', 'internship', 'freelance', 'no_preference')`.

## Row-Level Security, Triggers & Backfill

- **RLS Enforcement:** Every customer table enables PostgreSQL Row-Level Security (`alter table ... enable row level security`), revokes `public`/`anon`/`authenticated` privileges, and restricts `directapply_server` via `user_id = nullif(current_setting('directapply.customer_id', true), '')::uuid`. Server repository methods execute inside transactions setting `set_config('directapply.customer_id', userId, true)`.
- **Auto-Provisioning & Backfill:** `directapply_auth.create_profile()` inserts rows into `public.profiles`, `public.customer_profiles`, and `public.customer_job_preferences` whenever a Better Auth user is created. Existing users were backfilled safely with `ON CONFLICT (user_id) DO NOTHING`.
