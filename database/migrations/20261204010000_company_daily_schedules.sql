-- Company wall-clock schedules override legacy board interval schedules.
create table public.company_sync_schedules (
 company_id uuid primary key references public.companies(id) on delete cascade,
 enabled boolean not null default false,
 timezone text not null default 'Asia/Kolkata',
 daily_times time[] not null default array['09:00'::time,'21:00'::time],
 next_run_at timestamptz,
 last_queued_at timestamptz,
 version integer not null default 1 check(version>0),
 updated_at timestamptz not null default clock_timestamp(),
 updated_by uuid references directapply_auth."user"(id),
 check(cardinality(daily_times) between 1 and 3),
 check(array_position(daily_times,null) is null)
);
create index company_sync_due on public.company_sync_schedules(next_run_at) where enabled;
alter table public.company_sync_schedules enable row level security;
revoke all on public.company_sync_schedules from public;
grant select,insert,update on public.company_sync_schedules to directapply_server;
grant select on public.company_sync_schedules to directapply_worker;
grant update(next_run_at,last_queued_at) on public.company_sync_schedules to directapply_worker;
create policy company_schedule_web on public.company_sync_schedules to directapply_server using(true) with check(true);
create policy company_schedule_worker on public.company_sync_schedules to directapply_worker using(true) with check(true);
create function directapply_auth.next_company_sync(zone text, slots time[], after_at timestamptz) returns timestamptz language sql stable set search_path='' as $$
 select min(candidate) from (
 select (day::date + slot) at time zone zone as candidate
 from generate_series((after_at at time zone zone)::date::timestamp, (after_at at time zone zone)::date::timestamp+interval '2 days',interval '1 day') day
 cross join unnest(slots) slot
 ) candidates where candidate>after_at
$$;
revoke all on function directapply_auth.next_company_sync(text,time[],timestamptz) from public;
grant execute on function directapply_auth.next_company_sync(text,time[],timestamptz) to directapply_server,directapply_worker;
create function directapply_auth.guard_company_sync_schedule() returns trigger language plpgsql set search_path='' as $$
declare actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid;
begin
 if tg_op='UPDATE' and new.company_id<>old.company_id then raise exception 'Immutable company identity' using errcode='42501';end if;
 if tg_op='INSERT' or (new.enabled,new.timezone,new.daily_times,new.version,new.updated_by) is distinct from (old.enabled,old.timezone,old.daily_times,old.version,old.updated_by) then
  if not exists(select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified" and (not banned or "banExpires"<=now())) then raise exception 'Administrator required' using errcode='42501';end if;
 end if;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=new.timezone) then raise exception 'Invalid time zone' using errcode='23514';end if;
 if cardinality(new.daily_times)<>(select count(distinct slot) from unnest(new.daily_times) slot) then raise exception 'Duplicate daily times' using errcode='23514';end if;
 return new;
end $$;
revoke all on function directapply_auth.guard_company_sync_schedule() from public;
create trigger company_sync_guard before insert or update on public.company_sync_schedules for each row execute function directapply_auth.guard_company_sync_schedule();
insert into directapply_auth.schema_migrations values('company_daily_schedules_v1');
