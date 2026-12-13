-- Sanitized executable function definitions from an isolated migrated database. No rows or secrets.

CREATE OR REPLACE FUNCTION directapply_auth.admin_customer_metrics()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.admin_queue_state()
 RETURNS TABLE(id uuid, state text, retrycount integer, startafter timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$select id,state::text,retry_count,start_after from directapply_queue.job where name='admin-operations'$function$
;

CREATE OR REPLACE FUNCTION directapply_auth.assert_admin_task()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare task public.admin_tasks;begin
 if current_setting('role',true)<>'directapply_worker' or not pg_has_role(session_user,'directapply_worker','member') then raise exception 'Worker role required' using errcode='42501';end if;
 select t.* into task from public.admin_tasks t join directapply_queue.job j on j.id=t.id and j.name='admin-operations' left join public.company_import_batches b on b.id=t.batch_id where t.id=nullif(current_setting('directapply.admin_task_id',true),'')::uuid and t.lease_token=nullif(current_setting('directapply.admin_task_token',true),'')::uuid and t.status='running' and not t.cancel_requested and t.lease_expires_at>clock_timestamp() and j.state='active' and j.retry_count+1=t.attempt and j.started_on+make_interval(secs=>j.expire_seconds)>clock_timestamp() and coalesce(j.heartbeat_on,j.started_on)+make_interval(secs=>j.heartbeat_seconds)>clock_timestamp() and (b.id is null or (not b.cancel_requested and (t.kind='company_validate' or b.confirmed_at is not null))) for share of t,j;
 if not exists(select 1 from directapply_auth."user" u where u.id=task.requested_by and u.role='admin' and u."emailVerified" and (not u.banned or (u."banExpires" is not null and u."banExpires"<=now()))) then raise exception 'Task requester is no longer an active administrator' using errcode='42501';end if;
 if task.id is null then raise exception 'Task lease lost' using errcode='42501';end if;
 if nullif(current_setting('directapply.actor_id',true),'')::uuid is distinct from task.requested_by then raise exception 'Invalid task attribution' using errcode='42501';end if;return task.batch_id;end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.assert_sync_lease()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare rid uuid:=nullif(current_setting('directapply.sync_run_id',true),'')::uuid;begin
 if current_setting('role',true)<>'directapply_worker' or not pg_has_role(session_user,'directapply_worker','member') then raise exception 'Worker role required' using errcode='42501';end if;
 perform 1 from public.sync_runs r join directapply_queue.job j on j.id=r.id and j.name='board-sync' where r.id=rid and r.status='running' and not r.cancel_requested and r.lease_token=nullif(current_setting('directapply.sync_token',true),'')::uuid and r.lease_expires_at>clock_timestamp() and j.state='active' and j.retry_count+1=r.attempt and j.started_on+make_interval(secs=>j.expire_seconds)>clock_timestamp() and (j.heartbeat_seconds is null or coalesce(j.heartbeat_on,j.started_on)+make_interval(secs=>j.heartbeat_seconds)>clock_timestamp()) for share of r,j;
 if not found then raise exception 'Sync lease lost' using errcode='42501';end if;return rid;end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.audit_board_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare event_name text;before_data jsonb:='{}';after_data jsonb;fields text[];
begin
 after_data:=jsonb_build_object('provider',new.provider,'region',new.api_region,'identifier',new.board_identifier,'name',new.board_name,'enabled',new.is_enabled,'connection_status',new.connection_status);
 if tg_op='INSERT' then event_name:='ats.board_created';else
 before_data:=jsonb_build_object('provider',old.provider,'region',old.api_region,'identifier',old.board_identifier,'name',old.board_name,'enabled',old.is_enabled,'connection_status',old.connection_status);
 event_name:=case when new.provider is distinct from old.provider or new.api_region is distinct from old.api_region or new.board_identifier is distinct from old.board_identifier or new.board_name is distinct from old.board_name or new.board_url is distinct from old.board_url then 'ats.board_updated' when new.is_enabled is distinct from old.is_enabled then case when new.is_enabled then 'ats.board_enabled' else 'ats.board_disabled' end when new.last_tested_at is distinct from old.last_tested_at then 'ats.connection_test' else 'ats.board_updated' end;end if;
 select array_agg(key) into fields from jsonb_each(after_data) where value is distinct from before_data->key;
 insert into directapply_auth.security_audit_log(event,outcome,actor_id,target_id,entity_type,changed_fields,previous_values,new_values) values(event_name,case when event_name='ats.connection_test' and new.connection_status='failed' then 'failure' else 'success' end,nullif(current_setting('directapply.actor_id',true),'')::uuid,new.id,'ats_board',coalesce(fields,'{}'),before_data,after_data);return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.audit_company_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare event_name text;before_data jsonb:='{}';after_data jsonb;fields text[];
begin
 after_data:=jsonb_build_object('name',new.name,'website_url',new.website_url,'status',new.status,'industry',new.industry,'company_size',new.company_size,'headquarters_country',new.headquarters_country,'headquarters_city',new.headquarters_city);
 if tg_op='INSERT' then event_name:='company.created';else
 before_data:=jsonb_build_object('name',old.name,'website_url',old.website_url,'status',old.status,'industry',old.industry,'company_size',old.company_size,'headquarters_country',old.headquarters_country,'headquarters_city',old.headquarters_city);
 event_name:=case when new.status is distinct from old.status then case when new.status='active' then 'company.activated' else 'company.deactivated' end else 'company.updated' end;end if;
 select array_agg(key) into fields from jsonb_each(after_data) where value is distinct from before_data->key;
 insert into directapply_auth.security_audit_log(event,outcome,actor_id,target_id,entity_type,changed_fields,previous_values,new_values) values(event_name,'success',nullif(current_setting('directapply.actor_id',true),'')::uuid,new.id,'company',coalesce(fields,'{}'),before_data,after_data);return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.audit_role_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from directapply_auth.session where "userId" = new.id;
  insert into directapply_auth.security_audit_log
    (event, outcome, target_id, old_role, new_role)
    values ('role.changed', 'success', new.id, old.role, new.role);
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.audit_sync_operation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.event in ('sync.enqueued','sync.cancel','sync.retry','sync.approve','sync.priority','task.completed','task.failed','task.retry_scheduled','worker.started','worker.stopped') then
  insert into directapply_auth.security_audit_log(event,outcome,actor_id,target_id,actor_type,entity_type,new_values,correlation_id)
  values(new.event,case when new.event='task.failed' then 'failure' else 'success' end,new.actor_id,new.run_id,case when new.actor_id is null then 'system' else 'administrator' end,'synchronization',jsonb_build_object('code',new.code,'run_id',new.run_id),new.run_id);
 end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.board_before_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid;
begin
 if actor is null or not exists(select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified" and (not banned or ("banExpires" is not null and "banExpires"<=now()))) then raise exception 'An authenticated administrator is required' using errcode='42501'; end if;
 if tg_op='INSERT' then
   if new.created_by<>actor then raise exception 'Invalid board creator' using errcode='42501'; end if;
 else
   if new.id is distinct from old.id or new.company_id is distinct from old.company_id or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then raise exception 'Board identity and creation fields are immutable' using errcode='42501'; end if;
   if new.provider is distinct from old.provider or new.api_region is distinct from old.api_region or new.board_identifier is distinct from old.board_identifier then
     new.connection_status:='untested';new.last_tested_at:=null;new.last_successful_test_at:=null;new.last_error_code:=null;new.last_error_message:=null;new.last_test_job_count:=null;new.last_http_status:=null;new.last_response_time_ms:=null;
   end if;
   new.updated_at:=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');new.version:=old.version+1;
 end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.classification_queue_state()
 RETURNS TABLE(id uuid, state text, start_after timestamp with time zone, started_on timestamp with time zone, completed_on timestamp with time zone, expire_seconds integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$select id,state::text,start_after,started_on,completed_on,expire_seconds from directapply_queue.job where name='job-classification'$function$
;

CREATE OR REPLACE FUNCTION directapply_auth.company_before_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid := nullif(current_setting('directapply.actor_id',true),'')::uuid;
begin
  if actor is null or not exists (
    select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified"
      and (not banned or ("banExpires" is not null and "banExpires" <= now()))
  ) then raise exception 'An authenticated administrator is required' using errcode='42501'; end if;
  if tg_op='INSERT' then
    if new.created_by <> actor then raise exception 'Invalid company creator' using errcode='42501'; end if;
  else
    if new.id is distinct from old.id or new.created_by is distinct from old.created_by
       or new.created_at is distinct from old.created_at or new.slug is distinct from old.slug then
      raise exception 'Company identity and creation fields are immutable' using errcode='42501';
    end if;
    new.updated_at := greatest(clock_timestamp(),old.updated_at + interval '1 microsecond');
    new.version := old.version + 1;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.create_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.profiles(id) values (new.id) on conflict (id) do nothing;
  insert into public.customer_profiles(user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.customer_job_preferences(user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.enqueue_classification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 insert into public.classification_tasks(job_id) values(new.id) on conflict(job_id) do update set generation=classification_tasks.generation+1,status='pending',attempts=0,error_code=null,requested_at=clock_timestamp();
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.enqueue_classification_override()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare target uuid := coalesce(new.job_id,old.job_id);
begin
 if coalesce(new.field_name,old.field_name) in ('title_normalized','normalized_role_id','description_html_sanitized','departments_normalized') then
  insert into public.classification_tasks(job_id) values(target) on conflict(job_id) do update set generation=classification_tasks.generation+1,status='pending',attempts=0,error_code=null,requested_at=clock_timestamp();
 end if;
 return coalesce(new,old);
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.enrich_audit_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 if current_setting('role',true)='directapply_worker' then new.actor_type:='system';new.correlation_id:=coalesce(nullif(current_setting('directapply.admin_task_id',true),'')::uuid,nullif(current_setting('directapply.sync_run_id',true),'')::uuid,new.correlation_id);end if;return new;end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.guard_classification_override()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if exists(select 1 from unnest(new.role_ids) r(id) where not exists(select 1 from public.job_roles where id=r.id)) or exists(select 1 from unnest(new.skill_ids) s(id) where not exists(select 1 from public.skills where id=s.id)) then
  raise exception 'Unknown override taxonomy reference' using errcode='23503';
 end if;
 if cardinality(new.role_ids)>10 or cardinality(new.skill_ids)>200 or cardinality(new.role_ids)<>(select count(distinct id) from unnest(new.role_ids) r(id)) or cardinality(new.skill_ids)<>(select count(distinct id) from unnest(new.skill_ids) s(id)) then
  raise exception 'Invalid override associations' using errcode='23514';
 end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.guard_company_sync_schedule()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid;
begin
 if tg_op='UPDATE' and new.company_id<>old.company_id then raise exception 'Immutable company identity' using errcode='42501';end if;
 if tg_op='INSERT' or (new.enabled,new.timezone,new.daily_times,new.version,new.updated_by) is distinct from (old.enabled,old.timezone,old.daily_times,old.version,old.updated_by) then
  if not exists(select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified" and (not banned or "banExpires"<=now())) then raise exception 'Administrator required' using errcode='42501';end if;
 end if;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=new.timezone) then raise exception 'Invalid time zone' using errcode='23514';end if;
 if cardinality(new.daily_times)<>(select count(distinct slot) from unnest(new.daily_times) slot) then raise exception 'Duplicate daily times' using errcode='23514';end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.guard_customer_matching_settings_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := nullif(current_setting('directapply.actor_id', true), '')::uuid;
begin
  if actor is null or not exists (
    select 1
    from directapply_auth."user"
    where id = actor
      and role = 'admin'
      and "emailVerified"
      and (not banned or ("banExpires" is not null and "banExpires" <= now()))
  ) then
    raise exception 'An authenticated administrator is required' using errcode = '42501';
  end if;
  new.version := coalesce(old.version, 0) + 1;
  new.updated_by := actor;
  new.updated_at := clock_timestamp();
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.guard_final_administrator()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 if old.role='admin' and old."emailVerified" and (not old.banned or (old."banExpires" is not null and old."banExpires"<=now())) and (tg_op='DELETE' or new.role<>'admin' or not new."emailVerified" or (new.banned and (new."banExpires" is null or new."banExpires">now()))) then
  perform pg_advisory_xact_lock(681430150);
  if not exists(select 1 from directapply_auth."user" u where u.id<>old.id and u.role='admin' and u."emailVerified" and (not u.banned or (u."banExpires" is not null and u."banExpires"<=now())))then raise exception 'Cannot disable the final usable administrator' using errcode='23514';end if;
 end if;return case when tg_op='DELETE' then old else new end;end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.guard_import_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare batch uuid;begin
 if current_setting('role',true)='directapply_worker' then batch:=directapply_auth.assert_admin_task();if tg_op='INSERT' then new.created_import_batch_id:=batch;end if;end if;
 if tg_op='UPDATE' and new.created_import_batch_id is distinct from old.created_import_batch_id then raise exception 'Immutable import attribution' using errcode='42501';end if;return new;end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.guard_job_admin_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid; op text:=coalesce(current_setting('directapply.job_operation',true),'');
begin
 if actor is null or not exists(select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified" and (not banned or ("banExpires" is not null and "banExpires"<=now())))then raise exception 'Administrator required' using errcode='42501';end if;
 if new.normalized_role_id is not null and not exists(select 1 from public.job_roles where id=new.normalized_role_id and category_id=new.job_category_id)then raise exception 'Role/category mismatch' using errcode='23514';end if;
 if tg_op='UPDATE' then
  if new.id is distinct from old.id or new.company_id is distinct from old.company_id or new.board_id is distinct from old.board_id or new.source_provider is distinct from old.source_provider or new.external_job_id is distinct from old.external_job_id or new.first_seen_at is distinct from old.first_seen_at or new.created_at is distinct from old.created_at then raise exception 'Job identity and discovery fields are immutable' using errcode='42501';end if;
  if op<>'admin' and (new.visibility_status is distinct from old.visibility_status or new.published_at is distinct from old.published_at or new.hidden_at is distinct from old.hidden_at or new.internal_notes is distinct from old.internal_notes or new.admin_blocked is distinct from old.admin_blocked or new.duplicate_suppressed is distinct from old.duplicate_suppressed or new.canonical_job_id is distinct from old.canonical_job_id)then raise exception 'Ingestion cannot change administrator fields' using errcode='42501';end if;
  if new.last_seen_at<old.last_seen_at or new.last_source_observed_at<old.last_source_observed_at then raise exception 'Observation cannot move backwards' using errcode='23514';end if;
  if new.source_updated_at<old.source_updated_at then raise exception 'Source update cannot move backwards' using errcode='23514';end if;
  if new.canonical_job_id is not null and not exists(select 1 from public.jobs j where j.id=new.canonical_job_id and j.company_id=new.company_id and j.canonical_job_id is null)then raise exception 'Canonical job must be a root in the same company' using errcode='23514';end if;
  if new.canonical_job_id is not null and exists(select 1 from public.jobs j where j.canonical_job_id=new.id)then raise exception 'Flatten canonical groups before changing the root' using errcode='23514';end if;
  new.admin_version:=old.admin_version+1;new.updated_at:=clock_timestamp();
 end if;return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.guard_job_report_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.guard_job_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare rid uuid;op text:=coalesce(current_setting('directapply.job_operation',true),'');actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid;begin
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
 end if;return new;end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.guard_normalization_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid := nullif(current_setting('directapply.actor_id',true),'')::uuid;
begin
 if actor is null or not exists(select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified" and (not banned or ("banExpires" is not null and "banExpires"<=now()))) then
   raise exception 'An authenticated administrator is required' using errcode='42501';
 end if;
 if tg_op='UPDATE' then
   if new.id is distinct from old.id or new.created_at is distinct from old.created_at or new.created_by is distinct from old.created_by then
     raise exception 'Normalization identity fields are immutable' using errcode='42501';
   end if;
   new.updated_at:=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');
 elsif new.created_by is distinct from actor then
   raise exception 'Invalid normalization creator' using errcode='42501';
 end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.guard_sync_operation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 if current_setting('role',true)='directapply_worker' and coalesce(current_setting('directapply.job_operation',true),'')='admin' then raise exception 'Worker cannot perform administrator operations' using errcode='42501';end if;return new;end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.guard_user_role()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if (tg_op = 'INSERT' and new.role <> 'user')
     or (tg_op = 'UPDATE' and new.role is distinct from old.role) then
    if not pg_has_role(current_user, 'directapply_role_manager', 'MEMBER') then
      raise exception 'Role assignment requires a trusted operator' using errcode = '42501';
    end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.new_company_daily_schedule()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid;
begin
 insert into public.company_sync_schedules(company_id,enabled,timezone,daily_times,next_run_at,updated_by)
 values(new.id,true,'Asia/Kolkata',array['09:00'::time,'21:00'::time],
 directapply_auth.next_company_sync('Asia/Kolkata',array['09:00'::time,'21:00'::time],clock_timestamp()),actor);
 insert into directapply_auth.security_audit_log(event,outcome,actor_id,target_id,entity_type,new_values)
 values('company.sync_schedule_created','success',actor,new.id,'company',
 jsonb_build_object('enabled',true,'timezone','Asia/Kolkata','daily_times',array['09:00','21:00']));
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.new_sync_board()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin insert into public.sync_board_settings(board_id) values(new.id);return new;end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.next_company_sync(zone text, slots time without time zone[], after_at timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select min(candidate) from (
 select (day::date + slot) at time zone zone as candidate
 from generate_series((after_at at time zone zone)::date::timestamp, (after_at at time zone zone)::date::timestamp+interval '2 days',interval '1 day') day
 cross join unnest(slots) slot
 ) candidates where candidate>after_at
$function$
;

CREATE OR REPLACE FUNCTION directapply_auth.recent_extractions()
 RETURNS TABLE(id uuid, event text, created_at timestamp with time zone, board_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select a.id,a.event,a.created_at,b.board_name
  from directapply_auth.security_audit_log a
  left join public.company_boards b on b.id=a.target_id
  where a.event in ('ats.extraction_success','ats.extraction_partial','ats.extraction_failed')
  order by a.created_at desc,a.id limit 5;
$function$
;

CREATE OR REPLACE FUNCTION directapply_auth.sync_priority(task_id uuid, new_priority integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 if new_priority<0 or new_priority>100 then raise exception 'Invalid priority' using errcode='23514';end if;
 update directapply_queue.job set priority=new_priority where name='board-sync' and id=task_id and state in ('created','retry');end $function$
;

CREATE OR REPLACE FUNCTION directapply_auth.sync_queue_state()
 RETURNS TABLE(id uuid, state text, retrycount integer, startafter timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$select id,state::text,retry_count,start_after from directapply_queue.job where name='board-sync'$function$
;

CREATE OR REPLACE FUNCTION directapply_queue.create_queue(queue_name text, options jsonb)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
    DECLARE
      tablename varchar := CASE WHEN options->>'partition' = 'true'
                            THEN 'j' || encode(sha224(queue_name::bytea), 'hex')
                            ELSE 'job_common'
                            END;
      queue_created_on timestamptz;
    BEGIN

      WITH q as (
        INSERT INTO directapply_queue.queue (
          name,
          policy,
          retry_limit,
          retry_delay,
          retry_backoff,
          retry_delay_max,
          expire_seconds,
          retention_seconds,
          deletion_seconds,
          warning_queued,
          dead_letter,
          partition,
          table_name,
          heartbeat_seconds,
          notify,
          created_on,
          updated_on
        )
        VALUES (
          queue_name,
          options->>'policy',
          COALESCE((options->>'retryLimit')::int, 2),
          COALESCE((options->>'retryDelay')::int, 0),
          COALESCE((options->>'retryBackoff')::bool, false),
          (options->>'retryDelayMax')::int,
          COALESCE((options->>'expireInSeconds')::int, 900),
          COALESCE((options->>'retentionSeconds')::int, 1209600),
          COALESCE((options->>'deleteAfterSeconds')::int, 604800),
          COALESCE((options->>'warningQueueSize')::int, 0),
          options->>'deadLetter',
          COALESCE((options->>'partition')::bool, false),
          tablename,
          (options->>'heartbeatSeconds')::int,
          COALESCE((options->>'notify')::bool, false),
          directapply_queue.job_now(),
          directapply_queue.job_now()
        )
        ON CONFLICT DO NOTHING
        RETURNING created_on
      )
      SELECT created_on into queue_created_on from q;

      IF queue_created_on IS NULL OR options->>'partition' IS DISTINCT FROM 'true' THEN
        RETURN;
      END IF;

      EXECUTE format('CREATE TABLE directapply_queue.%I (LIKE directapply_queue.job INCLUDING DEFAULTS)', tablename);

      EXECUTE directapply_queue.job_table_format($cmd$ALTER TABLE directapply_queue.job ADD PRIMARY KEY (name, id)$cmd$, tablename);
      EXECUTE directapply_queue.job_table_format($cmd$ALTER TABLE directapply_queue.job ADD CONSTRAINT q_fkey FOREIGN KEY (name) REFERENCES directapply_queue.queue (name) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED$cmd$, tablename);
      EXECUTE directapply_queue.job_table_format($cmd$ALTER TABLE directapply_queue.job ADD CONSTRAINT dlq_fkey FOREIGN KEY (dead_letter) REFERENCES directapply_queue.queue (name) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED$cmd$, tablename);

      EXECUTE directapply_queue.job_table_format($cmd$CREATE INDEX job_i11 ON directapply_queue.job (name, priority DESC, created_on, start_after) WHERE state < 'active' AND NOT blocked$cmd$, tablename);
      EXECUTE directapply_queue.job_table_format($cmd$CREATE UNIQUE INDEX job_i4 ON directapply_queue.job (name, singleton_on, COALESCE(singleton_key, '')) WHERE state <> 'cancelled' AND singleton_on IS NOT NULL$cmd$, tablename);
      EXECUTE directapply_queue.job_table_format($cmd$CREATE INDEX job_i7 ON directapply_queue.job (name, group_id) WHERE state = 'active' AND group_id IS NOT NULL$cmd$, tablename);
      EXECUTE directapply_queue.job_table_format($cmd$CREATE INDEX job_i9 ON directapply_queue.job (name, id) WHERE blocking AND state = 'completed'$cmd$, tablename);
      EXECUTE directapply_queue.job_table_format($cmd$CREATE INDEX job_i12 ON directapply_queue.job (source_root_id) WHERE source_root_id IS NOT NULL$cmd$, tablename);
      EXECUTE directapply_queue.job_table_format($cmd$CREATE UNIQUE INDEX job_i13 ON directapply_queue.job (name, singleton_key) WHERE state = 'created' AND upsert_by_key$cmd$, tablename);
      EXECUTE directapply_queue.job_table_format($cmd$CREATE INDEX job_i14 ON directapply_queue.job (name, state, blocked, start_after) WHERE state IN ('created', 'retry', 'active', 'failed')$cmd$, tablename);
      EXECUTE directapply_queue.job_table_format($cmd$CREATE INDEX job_i15 ON directapply_queue.job (name, created_on)$cmd$, tablename);
      EXECUTE directapply_queue.job_table_format($cmd$CREATE INDEX job_i16 ON directapply_queue.job (name, completed_on) WHERE completed_on IS NOT NULL$cmd$, tablename);
      EXECUTE directapply_queue.job_table_format($cmd$CREATE INDEX job_i17 ON directapply_queue.job (name, singleton_key, created_on) WHERE state < 'active' AND singleton_key IS NOT NULL$cmd$, tablename);

      IF options->>'policy' = 'short' THEN
        EXECUTE directapply_queue.job_table_format($cmd$CREATE UNIQUE INDEX job_i1 ON directapply_queue.job (name, COALESCE(singleton_key, '')) WHERE state = 'created' AND policy = 'short'$cmd$, tablename);
      ELSIF options->>'policy' = 'singleton' THEN
        EXECUTE directapply_queue.job_table_format($cmd$CREATE UNIQUE INDEX job_i2 ON directapply_queue.job (name, COALESCE(singleton_key, '')) WHERE state = 'active' AND policy = 'singleton'$cmd$, tablename);
      ELSIF options->>'policy' = 'stately' THEN
        EXECUTE directapply_queue.job_table_format($cmd$CREATE UNIQUE INDEX job_i3 ON directapply_queue.job (name, state, COALESCE(singleton_key, '')) WHERE state <= 'active' AND policy = 'stately'$cmd$, tablename);
      ELSIF options->>'policy' = 'exclusive' THEN
        EXECUTE directapply_queue.job_table_format($cmd$CREATE UNIQUE INDEX job_i6 ON directapply_queue.job (name, COALESCE(singleton_key, '')) WHERE state <= 'active' AND policy = 'exclusive'$cmd$, tablename);
      ELSIF options->>'policy' = 'key_strict_fifo' THEN
        EXECUTE directapply_queue.job_table_format($cmd$CREATE UNIQUE INDEX job_i8 ON directapply_queue.job (name, singleton_key) WHERE state IN ('active', 'retry', 'failed') AND policy = 'key_strict_fifo'$cmd$, tablename);
        EXECUTE directapply_queue.job_table_format($cmd$CREATE INDEX job_i10 ON directapply_queue.job (name, singleton_key, state DESC, created_on, id) INCLUDE (start_after) WHERE state < 'active' AND NOT blocked AND policy = 'key_strict_fifo'$cmd$, tablename);
        EXECUTE directapply_queue.job_table_format($cmd$ALTER TABLE directapply_queue.job ADD CONSTRAINT job_key_strict_fifo_singleton_key_check CHECK (NOT (policy = 'key_strict_fifo' AND singleton_key IS NULL))$cmd$, tablename);
      END IF;

      EXECUTE format('ALTER TABLE directapply_queue.%I ADD CONSTRAINT cjc CHECK (name=%L)', tablename, queue_name);
      EXECUTE format('ALTER TABLE directapply_queue.job ATTACH PARTITION directapply_queue.%I FOR VALUES IN (%L)', tablename, queue_name);
    END;
    $function$
;

CREATE OR REPLACE FUNCTION directapply_queue.delete_queue(queue_name text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
    DECLARE
      v_table varchar;
      v_partition bool;
    BEGIN
      
      SELECT table_name, partition
      FROM directapply_queue.queue
      WHERE name = queue_name
      INTO v_table, v_partition;

      IF v_partition THEN
        EXECUTE format('DROP TABLE IF EXISTS directapply_queue.%I', v_table);
      ELSE
        EXECUTE format('DELETE FROM directapply_queue.%I WHERE name = %L', v_table, queue_name);
      END IF;
    
      DELETE FROM directapply_queue.queue WHERE name = queue_name;
    END;
    $function$
;

CREATE OR REPLACE FUNCTION directapply_queue.job_now()
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE
AS $function$
      SELECT pg_catalog.now();
    $function$
;

CREATE OR REPLACE FUNCTION directapply_queue.job_table_format(command text, table_name text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
      SELECT format(
        regexp_replace(
          regexp_replace(command, '\.job\y', '.%1$I', 'g'),
          '\yjob_i(\d+)', '%1$s_i\1', 'g'
        ),
        table_name
      );
    $function$
;

CREATE OR REPLACE FUNCTION directapply_queue.job_table_run(command text, tbl_name text DEFAULT NULL::text, queue_name text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
    DECLARE
      tbl RECORD;
    BEGIN
      IF queue_name IS NOT NULL THEN
        SELECT table_name INTO tbl_name FROM directapply_queue.queue WHERE name = queue_name;
      END IF;

      IF tbl_name IS NOT NULL THEN
        EXECUTE directapply_queue.job_table_format(command, tbl_name);
        RETURN;
      END IF;

      EXECUTE directapply_queue.job_table_format(command, 'job_common');

      FOR tbl IN SELECT table_name FROM directapply_queue.queue WHERE partition = true
      LOOP
        EXECUTE directapply_queue.job_table_format(command, tbl.table_name);
      END LOOP;
    END;
    $function$
;

CREATE OR REPLACE FUNCTION directapply_queue.job_table_run_async(command_name text, version integer, command text, tbl_name text DEFAULT NULL::text, queue_name text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
    BEGIN
      IF queue_name IS NOT NULL THEN
        SELECT table_name INTO tbl_name FROM directapply_queue.queue WHERE name = queue_name;
      END IF;

      IF tbl_name IS NOT NULL THEN
        INSERT INTO directapply_queue.bam (name, version, status, queue, table_name, command)
        VALUES (
          command_name,
          version,
          'pending',
          queue_name,
          tbl_name,
          directapply_queue.job_table_format(command, tbl_name)
        );
        RETURN;
      END IF;

      INSERT INTO directapply_queue.bam (name, version, status, queue, table_name, command)
      SELECT
        command_name,
        version,
        'pending',
        NULL,
        'job_common',
        directapply_queue.job_table_format(command, 'job_common')
      UNION ALL
      SELECT
        command_name,
        version,
        'pending',
        queue.name,
        queue.table_name,
        directapply_queue.job_table_format(command, queue.table_name)
      FROM directapply_queue.queue
      WHERE partition = true;
    END;
    $function$
;