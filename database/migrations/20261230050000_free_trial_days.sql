-- How many free days a new account gets (server/customer/trial-days.ts). The
-- administrator changes it on the Settings page. Every change is a new row, so
-- the number that was offered when somebody signed up stays known.
create table public.free_trial_days (
  id bigint generated always as identity primary key,
  days integer not null check (days between 2 and 365),
  effective_from timestamptz not null default clock_timestamp(),
  changed_by uuid
);
-- 14 days for every account so far.
insert into public.free_trial_days (days, effective_from) values (14, '2000-01-01T00:00:00Z');

alter table public.free_trial_days enable row level security;
revoke all on public.free_trial_days from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.free_trial_days from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.free_trial_days from authenticated;
  end if;
end $$;
grant select, insert on public.free_trial_days to directapply_server;
create policy free_trial_days_server on public.free_trial_days
  for all to directapply_server using (true) with check (true);

insert into directapply_auth.schema_migrations values ('free_trial_days_v1');
