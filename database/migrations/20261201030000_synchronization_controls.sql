-- Harden attempts independently of the initial additive migration.
alter table public.sync_board_settings add column paused_at timestamptz;
alter table public.sync_runs add column normalization_only_updates integer not null default 0,add column processing_version integer,add column max_attempts integer not null default 4,add column observation_completed_at timestamptz;
alter table public.sync_job_results drop constraint sync_job_results_outcome_check;
alter table public.sync_job_results add constraint sync_job_results_outcome_check check(outcome in ('new','updated','normalization','unchanged'));
update public.sync_settings set configuration=configuration||'{"minimum_interval_minutes":30,"retry_first_minutes":5,"retry_second_minutes":15,"retry_third_minutes":60,"log_retention_days":90,"empty_snapshot_protection":true}'::jsonb;
create or replace function directapply_auth.assert_sync_lease() returns uuid language plpgsql security definer set search_path='' as $$declare rid uuid:=nullif(current_setting('directapply.sync_run_id',true),'')::uuid;begin
 if current_setting('role',true)<>'directapply_worker' or not pg_has_role(session_user,'directapply_worker','member') then raise exception 'Worker role required' using errcode='42501';end if;
 perform 1 from public.sync_runs r join directapply_queue.job j on j.id=r.id and j.name='board-sync' where r.id=rid and r.status='running' and not r.cancel_requested and r.lease_token=nullif(current_setting('directapply.sync_token',true),'')::uuid and r.lease_expires_at>clock_timestamp() and j.state='active' and j.retry_count+1=r.attempt and j.started_on+make_interval(secs=>j.expire_seconds)>clock_timestamp() and (j.heartbeat_seconds is null or coalesce(j.heartbeat_on,j.started_on)+make_interval(secs=>j.heartbeat_seconds)>clock_timestamp()) for share of r,j;
 if not found then raise exception 'Sync lease lost' using errcode='42501';end if;return rid;end $$;
create function directapply_auth.sync_priority(task_id uuid,new_priority integer) returns void language plpgsql security definer set search_path='' as $$begin
 if new_priority<0 or new_priority>100 then raise exception 'Invalid priority' using errcode='23514';end if;
 update directapply_queue.job set priority=new_priority where name='board-sync' and id=task_id and state in ('created','retry');end $$;
revoke all on function directapply_auth.sync_priority(uuid,integer) from public;
grant execute on function directapply_auth.sync_priority(uuid,integer) to directapply_server,directapply_worker;
-- A worker cannot opt into the administrator bypass by changing a session GUC.
create function directapply_auth.guard_sync_operation() returns trigger language plpgsql security definer set search_path='' as $$begin
 if current_setting('role',true)='directapply_worker' and coalesce(current_setting('directapply.job_operation',true),'')='admin' then raise exception 'Worker cannot perform administrator operations' using errcode='42501';end if;return new;end $$;
revoke all on function directapply_auth.guard_sync_operation() from public;
create trigger guard_0_sync_operation before insert or update on public.jobs for each row execute function directapply_auth.guard_sync_operation();
create index sync_run_provider_history on public.sync_runs(provider,scheduled_at desc);
create index sync_events_retention on public.sync_events(created_at);
insert into directapply_auth.schema_migrations values('synchronization_controls_v2');
