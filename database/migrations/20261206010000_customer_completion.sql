-- Step 15: Saved jobs, privacy-safe application click tracking,
-- customer job reporting, admin customer analytics, and public discovery indexes.

-- 1. Persistent Saved Jobs
create table if not exists public.saved_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references directapply_auth."user"(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  saved_at timestamptz not null default clock_timestamp(),
  unique (user_id, job_id)
);

create index if not exists saved_jobs_user_date_idx
  on public.saved_jobs (user_id, saved_at desc, id desc);

create index if not exists saved_jobs_job_idx
  on public.saved_jobs (job_id);

alter table public.saved_jobs enable row level security;
revoke all on public.saved_jobs from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.saved_jobs from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.saved_jobs from authenticated;
  end if;
end $$;
grant select, insert, delete on public.saved_jobs to directapply_server;
drop policy if exists saved_jobs_owner_isolation on public.saved_jobs;
create policy saved_jobs_owner_isolation
  on public.saved_jobs
  for all to directapply_server
  using (user_id = nullif(current_setting('directapply.customer_id', true), '')::uuid)
  with check (user_id = nullif(current_setting('directapply.customer_id', true), '')::uuid);

-- 2. Lightweight First-Party Application Outbound Click Tracking
-- Retains outbound click metrics without raw IPs, device fingerprints, or external tracking.
create table if not exists public.job_application_clicks (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  user_id uuid references directapply_auth."user"(id) on delete set null,
  source_context text not null default 'unknown' check (
    source_context in (
      'home',
      'for_you',
      'recent',
      'explore',
      'job_detail',
      'company_profile',
      'saved',
      'related',
      'unknown'
    )
  ),
  session_key text check (session_key is null or length(session_key) <= 64),
  clicked_at timestamptz not null default clock_timestamp()
);

create index if not exists job_app_clicks_job_time_idx
  on public.job_application_clicks (job_id, clicked_at desc);

create index if not exists job_app_clicks_time_idx
  on public.job_application_clicks (clicked_at desc);

alter table public.job_application_clicks enable row level security;
revoke all on public.job_application_clicks from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.job_application_clicks from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.job_application_clicks from authenticated;
  end if;
end $$;
grant select, insert on public.job_application_clicks to directapply_server;
drop policy if exists job_app_clicks_server_select on public.job_application_clicks;
create policy job_app_clicks_server_select
  on public.job_application_clicks
  for select to directapply_server using (true);
drop policy if exists job_app_clicks_server_insert on public.job_application_clicks;
create policy job_app_clicks_server_insert
  on public.job_application_clicks
  for insert to directapply_server with check (true);

-- 3. Customer Incorrect / Expired Job Reports
create table if not exists public.job_reports (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  reported_by_user_id uuid references directapply_auth."user"(id) on delete set null,
  reporter_key text check (reporter_key is null or length(reporter_key) <= 64),
  reason text not null check (
    reason in (
      'expired',
      'broken_link',
      'incorrect_location',
      'incorrect_information',
      'duplicate',
      'suspicious',
      'other'
    )
  ),
  description text check (
    description is null or length(btrim(description)) <= 1000
  ),
  status text not null default 'pending' check (
    status in ('pending', 'under_review', 'resolved', 'dismissed')
  ),
  created_at timestamptz not null default clock_timestamp(),
  reviewed_at timestamptz,
  reviewed_by uuid references directapply_auth."user"(id) on delete restrict,
  resolution_notes text check (
    resolution_notes is null or length(btrim(resolution_notes)) <= 1000
  ),
  version integer not null default 1 check (version > 0)
);

create index if not exists job_reports_status_created_idx
  on public.job_reports (status, created_at desc, id desc);

create index if not exists job_reports_job_created_idx
  on public.job_reports (job_id, created_at desc);

create unique index if not exists job_reports_user_open_uniq
  on public.job_reports (job_id, reported_by_user_id)
  where reported_by_user_id is not null and status in ('pending', 'under_review');

create unique index if not exists job_reports_guest_open_uniq
  on public.job_reports (job_id, reporter_key)
  where reported_by_user_id is null
    and reporter_key is not null
    and status in ('pending', 'under_review');

create or replace function directapply_auth.guard_job_report_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := nullif(current_setting('directapply.actor_id', true), '')::uuid;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending'
       or new.reviewed_at is not null
       or new.reviewed_by is not null
       or new.resolution_notes is not null then
      raise exception 'New reports must enter pending status without review metadata'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if actor is null or not exists (
    select 1
    from directapply_auth."user" u
    where u.id = actor
      and u.role = 'admin'
      and u."emailVerified"
      and (not u.banned or (u."banExpires" is not null and u."banExpires" <= now()))
  ) then
    raise exception 'An authenticated administrator is required to review job reports'
      using errcode = '42501';
  end if;

  if new.id is distinct from old.id
     or new.job_id is distinct from old.job_id
     or new.reported_by_user_id is distinct from old.reported_by_user_id
     or new.reporter_key is distinct from old.reporter_key
     or new.reason is distinct from old.reason
     or new.description is distinct from old.description
     or new.created_at is distinct from old.created_at then
    raise exception 'Submitted report details cannot be altered during review'
      using errcode = '42501';
  end if;

  new.version := old.version + 1;
  return new;
end $$;

revoke all on function directapply_auth.guard_job_report_write() from public;

drop trigger if exists job_reports_write_guard on public.job_reports;
create trigger job_reports_write_guard
  before insert or update on public.job_reports
  for each row execute function directapply_auth.guard_job_report_write();

alter table public.job_reports enable row level security;
revoke all on public.job_reports from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.job_reports from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.job_reports from authenticated;
  end if;
end $$;
grant select, insert, update on public.job_reports to directapply_server;
drop policy if exists job_reports_server_select on public.job_reports;
create policy job_reports_server_select
  on public.job_reports
  for select to directapply_server using (true);
drop policy if exists job_reports_server_insert on public.job_reports;
create policy job_reports_server_insert
  on public.job_reports
  for insert to directapply_server with check (true);
drop policy if exists job_reports_server_update on public.job_reports;
create policy job_reports_server_update
  on public.job_reports
  for update to directapply_server using (true) with check (true);

-- 4. Privacy-Safe Aggregate Customer Metrics for Admin Dashboard
-- Never returns individual saved-job lists, emails, or per-user histories.
create or replace function directapply_auth.admin_customer_metrics()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := nullif(current_setting('directapply.actor_id', true), '')::uuid;
  registered_count integer := 0;
  onboarded_count integer := 0;
  saved_count integer := 0;
  clicks_total integer := 0;
  clicks_7d integer := 0;
  pending_reports integer := 0;
  top_companies jsonb := '[]'::jsonb;
begin
  if actor is null or not exists (
    select 1
    from directapply_auth."user" u
    where u.id = actor
      and u.role = 'admin'
      and u."emailVerified"
      and (not u.banned or (u."banExpires" is not null and u."banExpires" <= now()))
  ) then
    raise exception 'An authenticated administrator is required' using errcode = '42501';
  end if;

  select count(*)::int into registered_count
  from directapply_auth."user"
  where role = 'user';

  select count(*)::int into onboarded_count
  from public.customer_profiles cp
  join directapply_auth."user" u on u.id = cp.user_id and u.role = 'user'
  where cp.onboarding_status = 'completed';

  select count(*)::int into saved_count
  from public.saved_jobs;

  select
    count(*)::int,
    count(*) filter (where clicked_at >= now() - interval '7 days')::int
  into clicks_total, clicks_7d
  from public.job_application_clicks;

  select count(*)::int into pending_reports
  from public.job_reports
  where status in ('pending', 'under_review');

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'company_id', t.company_id,
        'company_name', t.company_name,
        'company_slug', t.company_slug,
        'click_count', t.click_count
      )
      order by t.click_count desc, t.company_name asc
    ),
    '[]'::jsonb
  )
  into top_companies
  from (
    select
      c.id as company_id,
      c.name as company_name,
      c.slug as company_slug,
      count(*)::int as click_count
    from public.job_application_clicks ac
    join public.jobs j on j.id = ac.job_id
    join public.companies c on c.id = j.company_id
    where c.status = 'active'
    group by c.id, c.name, c.slug
    order by click_count desc, c.name asc
    limit 5
  ) t;

  return jsonb_build_object(
    'registered_customers', registered_count,
    'onboarded_customers', onboarded_count,
    'saved_jobs_total', saved_count,
    'outbound_apply_clicks', clicks_total,
    'outbound_apply_clicks_7d', clicks_7d,
    'pending_job_reports', pending_reports,
    'top_clicked_companies', top_companies
  );
end $$;

revoke all on function directapply_auth.admin_customer_metrics() from public;
grant execute on function directapply_auth.admin_customer_metrics() to directapply_server;

-- 5. Company Directory & Sitemap Performance Indexes
create index if not exists companies_active_name_idx
  on public.companies (lower(name), id)
  where status = 'active';

create index if not exists companies_active_created_idx
  on public.companies (created_at desc, id desc)
  where status = 'active';

create index if not exists jobs_customer_id_idx
  on public.jobs (id)
  where is_customer_eligible;

insert into directapply_auth.schema_migrations values ('customer_completion_v1')
on conflict do nothing;
