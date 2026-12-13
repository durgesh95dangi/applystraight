-- Step 14: Additive PostgreSQL search indexes, dynamic matching settings,
-- and privacy-safe search/recommendation analytics for customer job discovery.

-- Partial indexes scoped cleanly to customer-eligible jobs
create index if not exists jobs_customer_discovered_idx
  on public.jobs (first_seen_at desc, id desc)
  where is_customer_eligible;

create index if not exists jobs_customer_published_idx
  on public.jobs (source_published_at desc nulls last, first_seen_at desc, id desc)
  where is_customer_eligible;

create index if not exists jobs_customer_company_idx
  on public.jobs (company_id, first_seen_at desc, id desc)
  where is_customer_eligible;

-- Trigram & composite effective search indexes using existing pg_trgm schema
do $$
declare
  extension_schema text;
begin
  select n.nspname into extension_schema
  from pg_extension e
  join pg_namespace n on n.oid = e.extnamespace
  where e.extname = 'pg_trgm';

  execute format(
    'create index if not exists jobs_orig_title_trgm_idx on public.jobs using gin (lower(title_original) %1$I.gin_trgm_ops)',
    extension_schema
  );
  execute format(
    'create index if not exists effective_title_trgm_idx on public.job_effective_values using gin (lower(title_normalized) %1$I.gin_trgm_ops)',
    extension_schema
  );
  execute format(
    'create index if not exists role_aliases_trgm_idx on public.role_aliases using gin (normalized_title %1$I.gin_trgm_ops) where is_enabled',
    extension_schema
  );
end $$;

create index if not exists effective_cat_role_attrs_idx
  on public.job_effective_values (
    job_category_id,
    normalized_role_id,
    workplace_type,
    employment_type,
    seniority_level
  );

create index if not exists effective_loc_country_city_idx
  on public.job_effective_locations (
    country_code,
    lower(city),
    lower(state_or_region),
    job_id
  );

create index if not exists job_dept_norm_idx
  on public.job_departments (job_id, kind, lower(normalized_name));

create index if not exists job_salary_comp_idx
  on public.job_salary_ranges (
    job_id,
    currency,
    period,
    minimum_amount,
    maximum_amount
  );

create index if not exists job_review_blocking_open_idx
  on public.job_review_issues (job_id)
  where severity = 'blocking' and status = 'open';

-- Admin-configurable personalized matching weights (singleton table)
create table if not exists public.customer_matching_settings (
  id boolean primary key default true check (id),
  version integer not null default 1 check (version > 0),
  weights jsonb not null default '{
    "role_weight": 40,
    "location_weight": 25,
    "workplace_weight": 15,
    "employment_weight": 10,
    "experience_weight": 5,
    "freshness_weight": 5,
    "freshness_24h": 5,
    "freshness_3d": 4,
    "freshness_7d": 3,
    "freshness_14d": 2,
    "freshness_30d": 1,
    "related_role_factor": 0.7,
    "family_role_factor": 0.55,
    "category_role_factor": 0.35,
    "custom_title_factor": 0.85,
    "min_recommendation_score": 25
  }'::jsonb,
  updated_by uuid references directapply_auth."user"(id) on delete restrict,
  updated_at timestamptz not null default now()
);

insert into public.customer_matching_settings (id)
values (true)
on conflict (id) do nothing;

create or replace function directapply_auth.guard_customer_matching_settings_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := nullif(current_setting('directapply.actor_id', true), '')::uuid;
begin
  if actor is null or not exists (
    select 1
    from directapply_auth."user"
    where id = actor
      and role = 'admin'
      and "emailVerified"
      and (not banned or ("banExpires" is not null and "banExpires" <= now()))
  ) then
    raise exception 'An authenticated administrator is required' using errcode = '42501';
  end if;
  new.version := coalesce(old.version, 0) + 1;
  new.updated_by := actor;
  new.updated_at := clock_timestamp();
  return new;
end $$;

revoke all on function directapply_auth.guard_customer_matching_settings_write() from public;

drop trigger if exists customer_matching_settings_write on public.customer_matching_settings;
create trigger customer_matching_settings_write
  before update on public.customer_matching_settings
  for each row execute function directapply_auth.guard_customer_matching_settings_write();

-- Privacy-safe search & discovery analytics foundation
create table if not exists public.customer_search_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (
    event_type in (
      'search_performed',
      'filters_applied',
      'no_result_search',
      'recommendation_viewed',
      'preference_updated'
    )
  ),
  user_id uuid references directapply_auth."user"(id) on delete set null,
  filter_meta jsonb not null default '{}' check (
    jsonb_typeof(filter_meta) = 'object' and octet_length(filter_meta::text) <= 4096
  ),
  result_count integer not null default 0 check (result_count >= 0),
  created_at timestamptz not null default now()
);

create index if not exists customer_search_events_recent_idx
  on public.customer_search_events (created_at desc, event_type);

-- Backend-only access via directapply_server (RLS enabled; public/anon/authenticated revoked)
alter table public.customer_matching_settings enable row level security;
revoke all on public.customer_matching_settings from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.customer_matching_settings from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.customer_matching_settings from authenticated;
  end if;
end $$;
grant select, update on public.customer_matching_settings to directapply_server;
drop policy if exists customer_matching_settings_read on public.customer_matching_settings;
create policy customer_matching_settings_read
  on public.customer_matching_settings
  for select to directapply_server using (true);
drop policy if exists customer_matching_settings_update on public.customer_matching_settings;
create policy customer_matching_settings_update
  on public.customer_matching_settings
  for update to directapply_server using (true) with check (true);

alter table public.customer_search_events enable row level security;
revoke all on public.customer_search_events from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.customer_search_events from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.customer_search_events from authenticated;
  end if;
end $$;
grant select, insert on public.customer_search_events to directapply_server;
drop policy if exists customer_search_events_select on public.customer_search_events;
create policy customer_search_events_select
  on public.customer_search_events
  for select to directapply_server using (true);
drop policy if exists customer_search_events_insert on public.customer_search_events;
create policy customer_search_events_insert
  on public.customer_search_events
  for insert to directapply_server with check (true);

insert into directapply_auth.schema_migrations values ('customer_search_v1')
on conflict do nothing;
