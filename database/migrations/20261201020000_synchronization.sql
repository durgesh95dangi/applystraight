-- Additive Step 11. Existing boards intentionally remain unscheduled.
do $$begin if not exists(select 1 from pg_roles where rolname='directapply_worker')then create role directapply_worker nologin;end if;end $$;
create table public.sync_settings(id boolean primary key default true check(id),version integer not null default 1,configuration jsonb not null,updated_at timestamptz not null default now(),updated_by uuid references directapply_auth."user");
insert into public.sync_settings(configuration) values('{"paused":true,"interval_minutes":360,"poll_seconds":60,"concurrency":3,"provider_concurrency":2,"request_timeout_seconds":10,"max_attempts":4,"missing_confirmations":2,"missing_hours":6,"mass_closure_percent":50,"publication_policy":"draft","retention_days":90}');
create table public.sync_board_settings(board_id uuid primary key references public.company_boards on delete restrict,version integer not null default 1,sync_enabled boolean not null default false,interval_minutes integer check(interval_minutes between 30 and 10080),priority integer not null default 0 check(priority between 0 and 100),publication_policy text not null default 'inherit' check(publication_policy in ('inherit','draft','auto')),next_sync_at timestamptz,last_started_at timestamptz,last_completed_at timestamptz,last_success_at timestamptz,last_complete_snapshot_at timestamptz,last_failed_at timestamptz,consecutive_failures integer not null default 0,consecutive_empty integer not null default 0,paused_reason text,updated_by uuid references directapply_auth."user");
insert into public.sync_board_settings(board_id) select id from public.company_boards;
create function directapply_auth.new_sync_board() returns trigger language plpgsql security definer set search_path='' as $$begin insert into public.sync_board_settings(board_id) values(new.id);return new;end $$;
create trigger new_sync_board after insert on public.company_boards for each row execute function directapply_auth.new_sync_board();
create table public.sync_workers(id uuid primary key,kind text not null check(kind in ('worker','scheduler')),started_at timestamptz not null default now(),heartbeat_at timestamptz not null default now(),stopped_at timestamptz,completed integer not null default 0,failed integer not null default 0);
create table public.sync_runs(id uuid primary key default gen_random_uuid(),board_id uuid not null references public.company_boards,company_id uuid not null references public.companies,provider text not null check(provider in ('greenhouse','lever','ashby')),trigger_type text not null check(trigger_type in ('scheduled','manual_sync')),requested_by uuid references directapply_auth."user",priority integer not null default 0 check(priority between 0 and 100),status text not null default 'pending' check(status in ('pending','running','retry','completed','partial','failed','cancelled','skipped')),enqueued_at timestamptz,scheduled_at timestamptz not null default now(),started_at timestamptz,completed_at timestamptz,attempt integer not null default 0,worker_id uuid references public.sync_workers,lease_token uuid,lease_expires_at timestamptz,cancel_requested boolean not null default false,ingestion_run_id uuid,source_records integer,observed_count integer,extracted_count integer,new_jobs integer not null default 0,updated_jobs integer not null default 0,unchanged_jobs integer not null default 0,skipped_jobs integer not null default 0,failed_jobs integer not null default 0,missing_jobs integer not null default 0,closed_jobs integer not null default 0,reopened_jobs integer not null default 0,published_jobs integer not null default 0,snapshot_complete boolean not null default false,identity_complete boolean not null default false,reconciled_at timestamptz,anomaly boolean not null default false,anomaly_ids uuid[] not null default '{}',anomaly_approved_by uuid references directapply_auth."user",anomaly_approved_at timestamptz,review_reason text,error_code text,warnings jsonb not null default '[]',check(jsonb_array_length(warnings)<=20));
create unique index sync_one_active_board on public.sync_runs(board_id) where status in ('pending','running','retry');
create index sync_run_history on public.sync_runs(completed_at desc,id);
create index sync_run_queue on public.sync_runs(status,scheduled_at,priority desc);
create index sync_run_board_history on public.sync_runs(board_id,scheduled_at desc,id);
create index sync_due on public.sync_board_settings(next_sync_at,priority desc) where sync_enabled;
create table public.sync_observations(run_id uuid not null references public.sync_runs,external_job_id text not null check(length(external_job_id) between 1 and 200),primary key(run_id,external_job_id));
create table public.sync_job_results(run_id uuid not null references public.sync_runs,external_job_id text not null,outcome text not null check(outcome in ('new','updated','unchanged')),primary key(run_id,external_job_id));
alter table public.sync_job_results enable row level security;
grant select,insert,update,delete on public.sync_job_results to directapply_worker;
create policy sync_results on public.sync_job_results to directapply_worker using(true) with check(true);
create table public.sync_events(id bigint generated always as identity primary key,run_id uuid references public.sync_runs,worker_id uuid references public.sync_workers,actor_id uuid references directapply_auth."user",event text not null check(length(event)<=80),code text,created_at timestamptz not null default now());
create index sync_events_run on public.sync_events(run_id,created_at,id);
alter table public.jobs add column last_seen_sync_run_id uuid references public.sync_runs,add column last_missing_sync_run_id uuid references public.sync_runs,add column first_missing_at timestamptz,add column last_missing_at timestamptz,add column consecutive_missing integer not null default 0 check(consecutive_missing>=0),add column closure_reason text,add column last_reopened_at timestamptz,add column reopen_count integer not null default 0,add column created_sync_run_id uuid references public.sync_runs;
create index jobs_missing on public.jobs(board_id,consecutive_missing,first_missing_at) where source_provider<>'manual' and source_status='active';
alter table public.job_ingestion_runs alter column triggered_by drop not null;
alter table public.job_ingestion_runs drop constraint job_ingestion_runs_trigger_type_check;
alter table public.job_ingestion_runs add constraint job_ingestion_runs_trigger_type_check check(trigger_type in ('manual','scheduled','manual_sync'));
alter table public.job_ingestion_runs add column sync_run_id uuid references public.sync_runs;
alter table public.job_activity_logs alter column actor_id drop not null;
alter table public.job_activity_logs drop constraint job_activity_logs_actor_type_check;
alter table public.job_activity_logs add constraint job_activity_logs_actor_type_check check(actor_type in ('administrator','ingestion','system'));
alter table public.job_activity_logs add column sync_run_id uuid references public.sync_runs,add column worker_id uuid references public.sync_workers;
-- A GUC alone cannot grant worker privileges: only the separate worker SQL role
-- and the current, uncancelled, unexpired attempt may write source jobs.
create function directapply_auth.assert_sync_lease() returns uuid language plpgsql security definer set search_path='' as $$declare rid uuid:=nullif(current_setting('directapply.sync_run_id',true),'')::uuid;begin
 if current_setting('role',true)<>'directapply_worker' or not pg_has_role(session_user,'directapply_worker','member') then raise exception 'Worker role required' using errcode='42501';end if;
 perform 1 from public.sync_runs r where r.id=rid and r.status='running' and not r.cancel_requested and r.lease_token=nullif(current_setting('directapply.sync_token',true),'')::uuid and r.lease_expires_at>clock_timestamp() for share;
 if not found then raise exception 'Sync lease lost' using errcode='42501';end if;return rid;end $$;
revoke all on function directapply_auth.assert_sync_lease() from public;
grant execute on function directapply_auth.assert_sync_lease() to directapply_worker;
-- Preserve the existing administrator guard; a wrapper authenticates the service
-- principal and constrains its platform changes before invoking common invariants.
alter function directapply_auth.guard_job_write() rename to guard_job_admin_write;
create function directapply_auth.guard_job_write() returns trigger language plpgsql security definer set search_path='' as $$declare rid uuid;op text:=coalesce(current_setting('directapply.job_operation',true),'');actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid;begin
 if current_setting('role',true)='directapply_worker' then
  rid:=directapply_auth.assert_sync_lease();
  if not exists(select 1 from public.sync_runs r where r.id=rid and r.board_id=new.board_id and r.company_id=new.company_id and r.provider=new.source_provider) then raise exception 'Wrong sync board' using errcode='42501';end if;
 else
  if actor is null or not exists(select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified" and (not banned or ("banExpires" is not null and "banExpires"<=now())))then raise exception 'Administrator required' using errcode='42501';end if;
 end if;
 if new.normalized_role_id is not null and not exists(select 1 from public.job_roles where id=new.normalized_role_id and category_id=new.job_category_id)then raise exception 'Role/category mismatch' using errcode='23514';end if;
 if tg_op='UPDATE' then
  if new.id is distinct from old.id or new.company_id is distinct from old.company_id or new.board_id is distinct from old.board_id or new.source_provider is distinct from old.source_provider or new.external_job_id is distinct from old.external_job_id or new.first_seen_at is distinct from old.first_seen_at or new.created_at is distinct from old.created_at then raise exception 'Immutable identity' using errcode='42501';end if;
  if op<>'admin' and (new.internal_notes is distinct from old.internal_notes or new.admin_blocked is distinct from old.admin_blocked or new.duplicate_suppressed is distinct from old.duplicate_suppressed or new.canonical_job_id is distinct from old.canonical_job_id or new.hidden_at is distinct from old.hidden_at or new.last_admin_modified_at is distinct from old.last_admin_modified_at) then raise exception 'Protected administrator fields' using errcode='42501';end if;
  if op<>'admin' and (new.visibility_status is distinct from old.visibility_status or new.published_at is distinct from old.published_at) and not(rid is not null and op='sync_publish' and old.created_sync_run_id=rid and old.last_admin_modified_at is null and old.visibility_status='draft' and new.visibility_status='published' and new.effective_publication_valid and not new.admin_blocked and not new.duplicate_suppressed and new.source_status='active')then raise exception 'Protected publication' using errcode='42501';end if;
  if new.last_seen_at<old.last_seen_at or new.last_source_observed_at<old.last_source_observed_at or new.source_updated_at<old.source_updated_at then raise exception 'Observation cannot move backwards' using errcode='23514';end if;
  if new.canonical_job_id is not null and not exists(select 1 from public.jobs j where j.id=new.canonical_job_id and j.company_id=new.company_id and j.canonical_job_id is null)then raise exception 'Canonical root required' using errcode='23514';end if;
  if new.canonical_job_id is not null and exists(select 1 from public.jobs j where j.canonical_job_id=new.id)then raise exception 'Flatten canonical groups' using errcode='23514';end if;
  new.admin_version:=old.admin_version+1;new.updated_at:=clock_timestamp();
 elsif rid is not null then new.created_sync_run_id:=rid;
 end if;return new;end $$;
drop trigger guard_job_write on public.jobs;
create trigger guard_job_write before insert or update on public.jobs for each row execute function directapply_auth.guard_job_write();
revoke all on function directapply_auth.guard_job_write() from public;
-- Reporting is read-only for the web role; only the background role sees the queue.
create function directapply_auth.sync_queue_state() returns table(id uuid,state text,retrycount integer,startafter timestamptz) language sql security definer set search_path='' as $$select id,state::text,retry_count,start_after from directapply_queue.job where name='board-sync'$$;
revoke all on function directapply_auth.sync_queue_state() from public;
grant execute on function directapply_auth.sync_queue_state() to directapply_server;
grant usage on schema directapply_auth,directapply_queue to directapply_worker;
revoke all on schema directapply_queue from public;
revoke all on all tables in schema directapply_queue from public;
revoke all on all functions in schema directapply_queue from public;
grant select,insert,update,delete on all tables in schema directapply_queue to directapply_worker;
grant usage,select on all sequences in schema directapply_queue to directapply_worker;
grant execute on all functions in schema directapply_queue to directapply_worker;
grant select on public.companies,public.company_boards,public.normalization_rule_versions,public.job_categories,public.job_roles,public.normalization_rules to directapply_worker;
-- SELECT FOR SHARE needs UPDATE on a column. The existing write triggers still
-- deny service-principal company/board edits, including no-op ID writes.
grant update(id) on public.companies,public.company_boards to directapply_worker;
create policy sync_company_lock on public.companies for update to directapply_worker using(true) with check(false);
create policy sync_board_lock on public.company_boards for update to directapply_worker using(true) with check(false);
do $$declare tab text;begin
 foreach tab in array array['companies','company_boards','normalization_rule_versions','job_categories','job_roles','normalization_rules']loop execute format('create policy sync_read on public.%I for select to directapply_worker using(true)',tab);end loop;
 foreach tab in array array['sync_settings','sync_board_settings','sync_runs','sync_workers','sync_observations','sync_events']loop
 execute format('alter table public.%I enable row level security',tab);
 execute format('revoke all on public.%I from public',tab);
 execute format('grant select,insert,update on public.%I to directapply_server,directapply_worker',tab);
 execute format('create policy sync_backend on public.%I to directapply_server,directapply_worker using(true) with check(true)',tab);
 end loop;
 foreach tab in array array['jobs','job_locations','job_departments','job_salary_ranges','job_ingestion_runs','job_duplicate_candidates','job_review_issues','job_effective_values','job_effective_locations']loop
 execute format('grant select,insert,update on public.%I to directapply_worker',tab);
 execute format('create policy sync_backend on public.%I to directapply_worker using(true) with check(true)',tab);
 end loop;
 foreach tab in array array['job_locations','job_departments','job_salary_ranges','job_effective_locations']loop execute format('grant delete on public.%I to directapply_worker',tab);end loop;
end $$;
drop trigger guard_job_write on public.jobs;
create trigger guard_job_write before insert or update on public.jobs for each row execute function directapply_auth.guard_job_write();
revoke all on function directapply_auth.guard_job_write() from public;
grant select,update(needs_review) on public.job_overrides to directapply_worker;
create policy sync_override_review on public.job_overrides to directapply_worker using(true) with check(true);
grant select,insert on public.job_activity_logs to directapply_worker;
create policy sync_activity on public.job_activity_logs to directapply_worker using(true) with check(true);
grant select,insert,update on directapply_auth.job_source_payloads to directapply_worker;
create policy sync_payload on directapply_auth.job_source_payloads to directapply_worker using(true) with check(true);
grant insert on directapply_auth.security_audit_log to directapply_worker;
create policy sync_audit on directapply_auth.security_audit_log for insert to directapply_worker with check(true);
grant usage,select on sequence public.sync_events_id_seq to directapply_server,directapply_worker;
-- Retention is background-only; never remove permanent job records or active runs.
grant delete on public.sync_events,public.sync_observations to directapply_worker;
revoke update on public.sync_events from directapply_server,directapply_worker;
revoke insert,update on public.sync_workers from directapply_server;
revoke insert,update on public.sync_settings from directapply_worker;
revoke all on public.sync_observations from directapply_server;
insert into directapply_auth.schema_migrations values('synchronization_v1');
