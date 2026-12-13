-- Step 13 (Customer): Additive customer profile, onboarding and job preference tables.
-- Protected by PostgreSQL RLS scoped to verified Better Auth user identities.

create table public.customer_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references directapply_auth."user"(id) on delete cascade,
  display_name text check (display_name is null or length(btrim(display_name)) between 1 and 100),
  avatar_url text check (avatar_url is null or (length(avatar_url) <= 2048 and avatar_url ~ '^https?://[^[:space:]]+$')),
  current_job_title text check (current_job_title is null or length(btrim(current_job_title)) <= 160),
  current_country_code text check (current_country_code is null or current_country_code ~ '^[A-Z]{2}$'),
  current_city text check (current_city is null or length(btrim(current_city)) <= 120),
  experience_level text not null default 'open' check (
    experience_level in (
      'internship', 'entry', 'junior', 'mid', 'senior',
      'lead', 'staff', 'principal', 'manager', 'director',
      'executive', 'open'
    )
  ),
  onboarding_status text not null default 'not_started' check (
    onboarding_status in ('not_started', 'in_progress', 'completed')
  ),
  onboarding_current_step integer not null default 1 check (onboarding_current_step between 1 and 6),
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (onboarding_status <> 'completed' or onboarding_completed_at is not null),
  check (updated_at >= created_at)
);

create index customer_profiles_onboarding on public.customer_profiles (onboarding_status, user_id);

create table public.customer_job_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references directapply_auth."user"(id) on delete cascade,
  experience_level text not null default 'open' check (
    experience_level in (
      'internship', 'entry', 'junior', 'mid', 'senior',
      'lead', 'staff', 'principal', 'manager', 'director',
      'executive', 'open'
    )
  ),
  open_to_any_role boolean not null default false,
  open_to_any_location boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (updated_at >= created_at)
);

create table public.customer_preferred_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references directapply_auth."user"(id) on delete cascade,
  normalized_role_id text references public.job_roles(id) on delete restrict,
  custom_role_text text check (custom_role_text is null or length(btrim(custom_role_text)) between 1 and 120),
  preference_priority integer not null default 1 check (preference_priority between 1 and 20),
  created_at timestamptz not null default now(),
  check (
    (normalized_role_id is not null and custom_role_text is null)
    or (normalized_role_id is null and custom_role_text is not null)
  )
);

create unique index customer_pref_role_norm_key
  on public.customer_preferred_roles (user_id, normalized_role_id)
  where normalized_role_id is not null;

create unique index customer_pref_role_custom_key
  on public.customer_preferred_roles (user_id, lower(custom_role_text))
  where custom_role_text is not null;

create index customer_pref_roles_user on public.customer_preferred_roles (user_id, preference_priority);

create table public.customer_preferred_locations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references directapply_auth."user"(id) on delete cascade,
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  country_name text not null check (length(btrim(country_name)) between 1 and 120),
  state_or_region text check (state_or_region is null or length(btrim(state_or_region)) <= 120),
  city text check (city is null or length(btrim(city)) <= 120),
  location_type text not null check (location_type in ('country', 'region', 'city')),
  normalized_location_id text check (normalized_location_id is null or length(normalized_location_id) <= 200),
  preference_priority integer not null default 1 check (preference_priority between 1 and 20),
  created_at timestamptz not null default now()
);

create unique index customer_pref_location_unique
  on public.customer_preferred_locations (
    user_id,
    country_code,
    coalesce(lower(state_or_region), ''),
    coalesce(lower(city), ''),
    location_type
  );

create index customer_pref_locations_user on public.customer_preferred_locations (user_id, preference_priority);

create table public.customer_preferred_workplace_types (
  user_id uuid not null references directapply_auth."user"(id) on delete cascade,
  workplace_type text not null check (workplace_type in ('remote', 'hybrid', 'onsite', 'flexible')),
  created_at timestamptz not null default now(),
  primary key (user_id, workplace_type)
);

create table public.customer_preferred_employment_types (
  user_id uuid not null references directapply_auth."user"(id) on delete cascade,
  employment_type text not null check (
    employment_type in (
      'full_time', 'part_time', 'contract', 'temporary',
      'internship', 'freelance', 'no_preference'
    )
  ),
  created_at timestamptz not null default now(),
  primary key (user_id, employment_type)
);

-- Enable RLS and enforce per-customer row isolation on directapply_server queries.
do $$
declare
  tab text;
begin
  foreach tab in array array[
    'customer_profiles',
    'customer_job_preferences',
    'customer_preferred_roles',
    'customer_preferred_locations',
    'customer_preferred_workplace_types',
    'customer_preferred_employment_types'
  ] loop
    execute format('alter table public.%I enable row level security', tab);
    execute format('revoke all on public.%I from public', tab);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on public.%I from anon', tab);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on public.%I from authenticated', tab);
    end if;
    execute format('grant select, insert, update, delete on public.%I to directapply_server', tab);
    execute format(
      'create policy %I on public.%I for all to directapply_server using (user_id = nullif(current_setting(''directapply.customer_id'', true), '''')::uuid) with check (user_id = nullif(current_setting(''directapply.customer_id'', true), '''')::uuid)',
      tab || '_owner_isolation',
      tab
    );
  end loop;
end $$;

-- Automatically provision customer profile & preferences when new users register.
create or replace function directapply_auth.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id) values (new.id) on conflict (id) do nothing;
  insert into public.customer_profiles(user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.customer_job_preferences(user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;

-- Backfill existing users non-destructively.
insert into public.customer_profiles (user_id)
select id from directapply_auth."user"
on conflict (user_id) do nothing;

insert into public.customer_job_preferences (user_id)
select id from directapply_auth."user"
on conflict (user_id) do nothing;

insert into directapply_auth.schema_migrations values ('customer_foundation_v1');
