-- Daily company schedules are the only source of recurring scraping eligibility.
-- Keep historical board configuration columns for existing history consumers;
-- their former scheduling flags/deadlines no longer drive scheduler or workers.
update public.sync_settings
set configuration=configuration-'paused'-'interval_minutes',version=version+1;
alter table public.sync_settings add constraint sync_no_global_scheduling
check (not (configuration ?| array['paused','interval_minutes']));
update public.sync_board_settings
set sync_enabled=false,interval_minutes=null,next_sync_at=null,paused_reason=null,paused_at=null;
-- Cancel queued automatic work that lacks an enabled company schedule, including
-- legacy import-triggered scraping. Running work and historical results remain.
update public.sync_runs r set cancel_requested=true
where status in ('pending','retry') and
  (trigger_type='initial_sync' or (trigger_type='scheduled' and not exists(
    select 1 from public.company_sync_schedules cs
    where cs.company_id=r.company_id and cs.enabled)));
insert into directapply_auth.schema_migrations(version) values('company_only_scheduling_v1');
