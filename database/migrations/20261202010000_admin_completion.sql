-- Step 12: additive staging, operations, monitoring and administrator completion.
create table public.admin_settings(id boolean primary key default true check(id),version integer not null default 1,configuration jsonb not null,updated_by uuid references directapply_auth."user",updated_at timestamptz not null default now());
insert into public.admin_settings(configuration) values('{"application_name":"DirectApply","csv_max_bytes":10485760,"csv_max_rows":10000,"upload_ttl_hours":24,"artifact_retention_days":30,"monitor_poll_seconds":60,"worker_warning_seconds":120,"worker_unavailable_seconds":300,"scheduler_warning_seconds":180,"queue_warning_seconds":1800,"board_failure_threshold":3,"stale_interval_multiplier":2,"alert_cooldown_seconds":900,"provider_failure_percent":50,"provider_min_boards":2,"quality_blocking_percent":20,"alert_retention_days":90,"notifications":"in_app"}');
create table public.company_import_batches(id uuid primary key default gen_random_uuid(),filename text not null check(length(filename)<=200),status text not null default 'uploaded' check(status in ('uploaded','validating','preview','pending','running','completed','partial','failed','cancelled','expired')),version integer not null default 1,total_rows integer not null check(total_rows between 1 and 10000),valid_rows integer not null default 0,invalid_rows integer not null default 0,processed_rows integer not null default 0,companies_created integer not null default 0,companies_updated integer not null default 0,companies_reused integer not null default 0,boards_created integer not null default 0,boards_reused integer not null default 0,skipped_rows integer not null default 0,failed_rows integer not null default 0,headers jsonb not null,column_mapping jsonb not null default '{}',import_configuration jsonb not null default '{}',created_by uuid not null references directapply_auth."user",created_at timestamptz not null default now(),confirmed_at timestamptz,started_at timestamptz,completed_at timestamptz,cancel_requested boolean not null default false,error_summary text,parse_ms integer,validation_ms integer,duplicate_ms integer);
create index import_batch_history on public.company_import_batches(created_at desc,id);
create table public.company_import_rows(id uuid primary key default gen_random_uuid(),batch_id uuid not null references public.company_import_batches,row_number integer not null,source_values jsonb not null,validated_input jsonb,domain_key text,board_key text,identity_hash text,company_id uuid references public.companies,board_id uuid references public.company_boards,validation_status text not null default 'pending' check(validation_status in ('pending','valid','invalid','duplicate','conflict')),processing_status text not null default 'pending' check(processing_status in ('pending','completed','skipped','failed','excluded')),is_excluded boolean not null default false,company_action text,board_action text,error_code text,error_message text,warnings jsonb not null default '[]',processed_at timestamptz,unique(batch_id,row_number),check(octet_length(source_values::text)<=262144));
create index import_row_progress on public.company_import_rows(batch_id,processing_status,row_number);
create index import_row_validation on public.company_import_rows(batch_id,validation_status,row_number);
create index import_row_identity on public.company_import_rows(batch_id,identity_hash);
create table public.admin_tasks(id uuid primary key default gen_random_uuid(),kind text not null check(kind in ('company_validate','company_import','connection_verify')),batch_id uuid references public.company_import_batches,board_id uuid references public.company_boards,row_id uuid references public.company_import_rows on delete set null,requested_by uuid not null references directapply_auth."user",status text not null default 'pending' check(status in ('pending','running','retry','completed','failed','cancelled')),priority integer not null default 0,created_at timestamptz not null default now(),enqueued_at timestamptz,started_at timestamptz,completed_at timestamptz,worker_id uuid references public.sync_workers,lease_token uuid,lease_expires_at timestamptz,attempt integer not null default 0,cancel_requested boolean not null default false,error_code text,result jsonb not null default '{}');
create unique index admin_task_batch_active on public.admin_tasks(batch_id,kind) where status in ('pending','running','retry') and kind<>'connection_verify';
create unique index admin_task_board_active on public.admin_tasks(board_id) where status in ('pending','running','retry') and kind='connection_verify';
create index admin_task_queue on public.admin_tasks(status,created_at,id);
create index admin_task_batch on public.admin_tasks(batch_id,kind,status);
alter table public.companies add column created_import_batch_id uuid references public.company_import_batches;
alter table public.company_boards add column created_import_batch_id uuid references public.company_import_batches;
alter table public.sync_runs drop constraint sync_runs_trigger_type_check;
alter table public.sync_runs add constraint sync_runs_trigger_type_check check(trigger_type in ('scheduled','manual_sync','initial_sync'));
alter table public.job_ingestion_runs drop constraint job_ingestion_runs_trigger_type_check;
alter table public.job_ingestion_runs add constraint job_ingestion_runs_trigger_type_check check(trigger_type in ('manual','scheduled','manual_sync','initial_sync'));
alter table public.sync_runs add column import_batch_id uuid references public.company_import_batches,add column request_count integer,add column response_bytes bigint,add column retrieval_ms double precision;
alter table public.sync_workers add column scheduler_last_at timestamptz,add column scheduler_duration_ms integer,add column scheduler_next_at timestamptz,add column configured_concurrency integer;
create table public.monitoring_snapshots(id boolean primary key default true check(id),sampled_at timestamptz not null default now(),data jsonb not null);
create table public.operational_alerts(id uuid primary key default gen_random_uuid(),dedup_key text not null unique,type text not null,severity text not null check(severity in ('information','warning','critical')),status text not null default 'open' check(status in ('open','acknowledged','resolved')),message text not null,company_id uuid references public.companies,board_id uuid references public.company_boards,task_id uuid,first_detected_at timestamptz not null default now(),last_detected_at timestamptz not null default now(),occurrences integer not null default 1,last_notified_at timestamptz not null default now(),acknowledged_by uuid references directapply_auth."user",acknowledged_at timestamptz,resolved_by uuid references directapply_auth."user",resolved_at timestamptz,resolution_note text,version integer not null default 1);
create index operational_alert_status on public.operational_alerts(status,severity,last_detected_at desc);
alter table directapply_auth.security_audit_log add column actor_type text not null default 'administrator' check(actor_type in ('administrator','system')),add column entity_type text,add column changed_fields text[] not null default '{}',add column previous_values jsonb not null default '{}',add column new_values jsonb not null default '{}',add column reason text,add column correlation_id uuid;
alter table directapply_auth.security_audit_log add constraint bounded_audit_details check(octet_length(previous_values::text)+octet_length(new_values::text)<=16000 and length(reason)<=1000);
grant insert(actor_type,entity_type,changed_fields,previous_values,new_values,reason,correlation_id) on directapply_auth.security_audit_log to directapply_server;
create function directapply_auth.assert_admin_task() returns uuid language plpgsql security definer set search_path='' as $$declare task public.admin_tasks;begin
 if current_setting('role',true)<>'directapply_worker' or not pg_has_role(session_user,'directapply_worker','member') then raise exception 'Worker role required' using errcode='42501';end if;
 select t.* into task from public.admin_tasks t join directapply_queue.job j on j.id=t.id and j.name='admin-operations' left join public.company_import_batches b on b.id=t.batch_id where t.id=nullif(current_setting('directapply.admin_task_id',true),'')::uuid and t.lease_token=nullif(current_setting('directapply.admin_task_token',true),'')::uuid and t.status='running' and not t.cancel_requested and t.lease_expires_at>clock_timestamp() and j.state='active' and j.retry_count+1=t.attempt and j.started_on+make_interval(secs=>j.expire_seconds)>clock_timestamp() and coalesce(j.heartbeat_on,j.started_on)+make_interval(secs=>j.heartbeat_seconds)>clock_timestamp() and (b.id is null or (not b.cancel_requested and (t.kind='company_validate' or b.confirmed_at is not null))) for share of t,j;
 if not exists(select 1 from directapply_auth."user" u where u.id=task.requested_by and u.role='admin' and u."emailVerified" and (not u.banned or (u."banExpires" is not null and u."banExpires"<=now()))) then raise exception 'Task requester is no longer an active administrator' using errcode='42501';end if;
 if task.id is null then raise exception 'Task lease lost' using errcode='42501';end if;
 if nullif(current_setting('directapply.actor_id',true),'')::uuid is distinct from task.requested_by then raise exception 'Invalid task attribution' using errcode='42501';end if;return task.batch_id;end $$;
revoke all on function directapply_auth.assert_admin_task() from public;
grant execute on function directapply_auth.assert_admin_task() to directapply_worker;
create function directapply_auth.guard_import_write() returns trigger language plpgsql security definer set search_path='' as $$declare batch uuid;begin
 if current_setting('role',true)='directapply_worker' then batch:=directapply_auth.assert_admin_task();if tg_op='INSERT' then new.created_import_batch_id:=batch;end if;end if;
 if tg_op='UPDATE' and new.created_import_batch_id is distinct from old.created_import_batch_id then raise exception 'Immutable import attribution' using errcode='42501';end if;return new;end $$;
revoke all on function directapply_auth.guard_import_write() from public;
create trigger guard_0_company_import before insert or update on public.companies for each row execute function directapply_auth.guard_import_write();
create trigger guard_0_board_import before insert or update on public.company_boards for each row execute function directapply_auth.guard_import_write();
create function directapply_auth.enrich_audit_event() returns trigger language plpgsql security definer set search_path='' as $$begin
 if current_setting('role',true)='directapply_worker' then new.actor_type:='system';new.correlation_id:=coalesce(nullif(current_setting('directapply.admin_task_id',true),'')::uuid,nullif(current_setting('directapply.sync_run_id',true),'')::uuid,new.correlation_id);end if;return new;end $$;
revoke all on function directapply_auth.enrich_audit_event() from public;
create trigger enrich_audit_event before insert on directapply_auth.security_audit_log for each row execute function directapply_auth.enrich_audit_event();

-- Safe bounded before/after data for company and board edits; notes and payloads excluded.
create or replace function directapply_auth.audit_company_write() returns trigger language plpgsql security definer set search_path='' as $body$
declare event_name text;before_data jsonb:='{}';after_data jsonb;fields text[];
begin
 after_data:=jsonb_build_object('name',new.name,'website_url',new.website_url,'status',new.status,'industry',new.industry,'company_size',new.company_size,'headquarters_country',new.headquarters_country,'headquarters_city',new.headquarters_city);
 if tg_op='INSERT' then event_name:='company.created';else
 before_data:=jsonb_build_object('name',old.name,'website_url',old.website_url,'status',old.status,'industry',old.industry,'company_size',old.company_size,'headquarters_country',old.headquarters_country,'headquarters_city',old.headquarters_city);
 event_name:=case when new.status is distinct from old.status then case when new.status='active' then 'company.activated' else 'company.deactivated' end else 'company.updated' end;end if;
 select array_agg(key) into fields from jsonb_each(after_data) where value is distinct from before_data->key;
 insert into directapply_auth.security_audit_log(event,outcome,actor_id,target_id,entity_type,changed_fields,previous_values,new_values) values(event_name,'success',nullif(current_setting('directapply.actor_id',true),'')::uuid,new.id,'company',coalesce(fields,'{}'),before_data,after_data);return new;
end $body$;
create or replace function directapply_auth.audit_board_write() returns trigger language plpgsql security definer set search_path='' as $body$
declare event_name text;before_data jsonb:='{}';after_data jsonb;fields text[];
begin
 after_data:=jsonb_build_object('provider',new.provider,'region',new.api_region,'identifier',new.board_identifier,'name',new.board_name,'enabled',new.is_enabled,'connection_status',new.connection_status);
 if tg_op='INSERT' then event_name:='ats.board_created';else
 before_data:=jsonb_build_object('provider',old.provider,'region',old.api_region,'identifier',old.board_identifier,'name',old.board_name,'enabled',old.is_enabled,'connection_status',old.connection_status);
 event_name:=case when new.provider is distinct from old.provider or new.api_region is distinct from old.api_region or new.board_identifier is distinct from old.board_identifier or new.board_name is distinct from old.board_name or new.board_url is distinct from old.board_url then 'ats.board_updated' when new.is_enabled is distinct from old.is_enabled then case when new.is_enabled then 'ats.board_enabled' else 'ats.board_disabled' end when new.last_tested_at is distinct from old.last_tested_at then 'ats.connection_test' else 'ats.board_updated' end;end if;
 select array_agg(key) into fields from jsonb_each(after_data) where value is distinct from before_data->key;
 insert into directapply_auth.security_audit_log(event,outcome,actor_id,target_id,entity_type,changed_fields,previous_values,new_values) values(event_name,case when event_name='ats.connection_test' and new.connection_status='failed' then 'failure' else 'success' end,nullif(current_setting('directapply.actor_id',true),'')::uuid,new.id,'ats_board',coalesce(fields,'{}'),before_data,after_data);return new;
end $body$;

-- Serialize every loss of usable-administrator status, including trusted SQL.
create function directapply_auth.guard_final_administrator() returns trigger language plpgsql security definer set search_path='' as $$begin
 if old.role='admin' and old."emailVerified" and (not old.banned or (old."banExpires" is not null and old."banExpires"<=now())) and (tg_op='DELETE' or new.role<>'admin' or not new."emailVerified" or (new.banned and (new."banExpires" is null or new."banExpires">now()))) then
  perform pg_advisory_xact_lock(681430150);
  if not exists(select 1 from directapply_auth."user" u where u.id<>old.id and u.role='admin' and u."emailVerified" and (not u.banned or (u."banExpires" is not null and u."banExpires"<=now())))then raise exception 'Cannot disable the final usable administrator' using errcode='23514';end if;
 end if;return case when tg_op='DELETE' then old else new end;end $$;
revoke all on function directapply_auth.guard_final_administrator() from public;
create trigger guard_final_administrator before update or delete on directapply_auth."user" for each row execute function directapply_auth.guard_final_administrator();
-- Fixed allowlisted audit projection: no authentication rows or private payloads.
create view directapply_auth.admin_audit_events with(security_barrier=true) as
 select a.id,a.created_at,a.actor_id,a.actor_type,coalesce(u.name,case when a.actor_type='system' then 'System worker' else 'Trusted operator' end) actor_name,a.event action,a.outcome,a.target_id entity_id,coalesce(a.entity_type,split_part(a.event,'.',1)) entity_type,a.changed_fields,a.previous_values,a.new_values,a.reason,a.correlation_id from directapply_auth.security_audit_log a left join directapply_auth."user" u on u.id=a.actor_id
 union all select a.id,a.created_at,a.actor_id,a.actor_type,coalesce(u.name,'System worker'),a.action,'success',a.job_id,'job',a.changed_fields,a.previous_values,a.new_values,a.reason,a.sync_run_id from public.job_activity_logs a left join directapply_auth."user" u on u.id=a.actor_id;
revoke all on directapply_auth.admin_audit_events from public;
grant select on directapply_auth.admin_audit_events to directapply_server;
create or replace function directapply_auth.admin_queue_state() returns table(id uuid,state text,retrycount integer,startafter timestamptz) language sql security definer set search_path='' as $$select id,state::text,retry_count,start_after from directapply_queue.job where name='admin-operations'$$;
revoke all on function directapply_auth.admin_queue_state() from public;
grant execute on function directapply_auth.admin_queue_state() to directapply_server;
grant execute on function directapply_auth.admin_queue_state(),directapply_auth.sync_queue_state() to directapply_worker;
do $$declare tab text;begin foreach tab in array array['admin_settings','company_import_batches','company_import_rows','admin_tasks','monitoring_snapshots','operational_alerts']loop
 execute format('alter table public.%I enable row level security',tab);execute format('revoke all on public.%I from public',tab);
 execute format('grant select,insert,update on public.%I to directapply_server,directapply_worker',tab);execute format('create policy admin_backend on public.%I to directapply_server,directapply_worker using(true) with check(true)',tab);
end loop;end $$;
revoke insert,update on public.admin_settings from directapply_worker;
grant update(id) on public.admin_settings to directapply_worker;
grant insert,update on public.companies,public.company_boards to directapply_worker;
create policy import_company_writes on public.companies to directapply_worker using(true) with check(true);
create policy import_board_writes on public.company_boards to directapply_worker using(true) with check(true);
grant insert(event,outcome,actor_id,target_id,actor_type,entity_type,changed_fields,previous_values,new_values,reason,correlation_id) on directapply_auth.security_audit_log to directapply_worker;
-- Only temporary staging/artifacts and resolved operational alerts may be pruned.
grant delete on public.company_import_rows,public.operational_alerts to directapply_worker;
select directapply_queue.create_queue('admin-operations','{"policy":"standard","retryLimit":3,"retryDelay":300,"expireInSeconds":180,"heartbeatSeconds":60,"deleteAfterSeconds":7776000}'::jsonb);
grant select,insert,update,delete on all tables in schema directapply_queue to directapply_worker;
insert into directapply_auth.schema_migrations values('admin_completion_v1');
