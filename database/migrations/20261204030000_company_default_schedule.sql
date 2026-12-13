-- Seed a company-owned default at creation, including background CSV imports.
-- Existing companies and explicitly configured schedules are unchanged.
create function directapply_auth.new_company_daily_schedule() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid;
begin
 insert into public.company_sync_schedules(company_id,enabled,timezone,daily_times,next_run_at,updated_by)
 values(new.id,true,'Asia/Kolkata',array['09:00'::time,'21:00'::time],
 directapply_auth.next_company_sync('Asia/Kolkata',array['09:00'::time,'21:00'::time],clock_timestamp()),actor);
 insert into directapply_auth.security_audit_log(event,outcome,actor_id,target_id,entity_type,new_values)
 values('company.sync_schedule_created','success',actor,new.id,'company',
 jsonb_build_object('enabled',true,'timezone','Asia/Kolkata','daily_times',array['09:00','21:00']));
 return new;
end $$;
revoke all on function directapply_auth.new_company_daily_schedule() from public;
create trigger new_company_daily_schedule after insert on public.companies
for each row execute function directapply_auth.new_company_daily_schedule();
insert into directapply_auth.schema_migrations(version) values('company_default_schedule_v1');
