-- Funnel events for sign-up and onboarding (signup_viewed through
-- job_apply_clicked), so a simple count per event shows where people leave.
-- First-party only: no third-party analytics script. anonymous_id is a random
-- id the browser keeps in local storage until the person signs in; it is not
-- derived from the email, IP or device.
create table if not exists public.onboarding_events (
  id uuid primary key default gen_random_uuid(),
  event_name text not null check (
    event_name in (
      'signup_viewed',
      'signup_method_chosen',
      'code_sent',
      'code_verified',
      'code_failed',
      'google_completed',
      'name_completed',
      'role_viewed',
      'role_selected',
      'preferences_viewed',
      'preferences_completed',
      'preferences_skipped',
      'first_results_viewed',
      'job_apply_clicked'
    )
  ),
  user_id uuid references directapply_auth."user"(id) on delete set null,
  anonymous_id text check (anonymous_id is null or anonymous_id ~ '^[A-Za-z0-9-]{8,64}$'),
  properties jsonb not null default '{}' check (
    jsonb_typeof(properties) = 'object' and octet_length(properties::text) <= 2048
  ),
  created_at timestamptz not null default now()
);

create index if not exists onboarding_events_recent_idx
  on public.onboarding_events (created_at desc, event_name);

alter table public.onboarding_events enable row level security;
revoke all on public.onboarding_events from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.onboarding_events from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.onboarding_events from authenticated;
  end if;
end $$;
grant select, insert on public.onboarding_events to directapply_server;
drop policy if exists onboarding_events_select on public.onboarding_events;
create policy onboarding_events_select
  on public.onboarding_events
  for select to directapply_server using (true);
drop policy if exists onboarding_events_insert on public.onboarding_events;
create policy onboarding_events_insert
  on public.onboarding_events
  for insert to directapply_server with check (true);

insert into directapply_auth.schema_migrations values ('onboarding_events_v1')
on conflict do nothing;
