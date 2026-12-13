-- 11 Dec 2026: the schedule guard checked the timezone against pg_timezone_names
-- (slow) on every update, so tier refreshes and next_run_at updates across ~6,700
-- companies took minutes. Validate timezone and daily times only when they change.
create or replace function directapply_auth.guard_company_sync_schedule() returns trigger language plpgsql set search_path='' as $$
declare actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid;
begin
 if tg_op='UPDATE' and new.company_id<>old.company_id then raise exception 'Immutable company identity' using errcode='42501';end if;
 if tg_op='INSERT' or (new.enabled,new.timezone,new.daily_times,new.version,new.updated_by) is distinct from (old.enabled,old.timezone,old.daily_times,old.version,old.updated_by) then
  if not exists(select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified" and (not banned or "banExpires"<=now())) then raise exception 'Administrator required' using errcode='42501';end if;
 end if;
 if (tg_op='INSERT' or new.timezone is distinct from old.timezone) and not exists(select 1 from pg_catalog.pg_timezone_names where name=new.timezone) then raise exception 'Invalid time zone' using errcode='23514';end if;
 if (tg_op='INSERT' or new.daily_times is distinct from old.daily_times) and cardinality(new.daily_times)<>(select count(distinct slot) from unnest(new.daily_times) slot) then raise exception 'Duplicate daily times' using errcode='23514';end if;
 return new;
end $$;

insert into directapply_auth.schema_migrations values ('schedule_guard_fast_v1') on conflict do nothing;
