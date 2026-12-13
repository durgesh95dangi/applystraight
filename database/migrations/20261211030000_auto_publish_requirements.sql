-- 11 Dec 2026: auto-publish completeness rule.
-- 1. Sync auto-publish may publish any never-published, never-admin-edited draft
--    on the run's own board (not only jobs created by that run), so a job that
--    becomes complete on a later scrape is published then.
create or replace function directapply_auth.guard_job_write() returns trigger language plpgsql security definer set search_path='' as $$declare rid uuid;op text:=coalesce(current_setting('directapply.job_operation',true),'');actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid;begin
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
  if op<>'admin' and (new.visibility_status is distinct from old.visibility_status or new.published_at is distinct from old.published_at) and not(rid is not null and op='sync_publish' and old.board_id=(select r.board_id from public.sync_runs r where r.id=rid) and old.published_at is null and old.last_admin_modified_at is null and old.visibility_status='draft' and new.visibility_status='published' and new.effective_publication_valid and not new.admin_blocked and not new.duplicate_suppressed and new.source_status='active')then raise exception 'Protected publication' using errcode='42501';end if;
  if new.last_seen_at<old.last_seen_at or new.last_source_observed_at<old.last_source_observed_at or new.source_updated_at<old.source_updated_at then raise exception 'Observation cannot move backwards' using errcode='23514';end if;
  if new.canonical_job_id is not null and not exists(select 1 from public.jobs j where j.id=new.canonical_job_id and j.company_id=new.company_id and j.canonical_job_id is null)then raise exception 'Canonical root required' using errcode='23514';end if;
  if new.canonical_job_id is not null and exists(select 1 from public.jobs j where j.canonical_job_id=new.id)then raise exception 'Flatten canonical groups' using errcode='23514';end if;
  new.admin_version:=old.admin_version+1;new.updated_at:=clock_timestamp();
 elsif rid is not null then new.created_sync_run_id:=rid;
 end if;return new;end $$;

-- 2. Turn auto-publish on (Durga, 11 Dec 2026) with the recommended required fields.
update public.sync_settings
   set configuration = configuration
       || jsonb_build_object('publication_policy', 'auto')
       || jsonb_build_object('publication_requirements', coalesce(configuration->'publication_requirements',
            '{"role":true,"location":true,"employment_type":false,"seniority":false,"no_open_warnings":false}'::jsonb)),
       version = version + 1,
       updated_at = clock_timestamp()
 where id;

insert into directapply_auth.schema_migrations values ('auto_publish_requirements_v1') on conflict do nothing;
