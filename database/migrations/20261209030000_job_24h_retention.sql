-- Missing FK indexes on job/sync references and automatic 24-hour job retention helper.
create index if not exists classification_logs_job_id_idx
  on public.classification_logs(job_id);
create index if not exists job_duplicate_candidates_candidate_job_id_idx
  on public.job_duplicate_candidates(candidate_job_id);
create index if not exists job_duplicate_candidates_canonical_job_id_idx
  on public.job_duplicate_candidates(canonical_job_id);
create index if not exists job_activity_logs_sync_run_id_idx
  on public.job_activity_logs(sync_run_id) where sync_run_id is not null;
create index if not exists job_ingestion_runs_sync_run_id_idx
  on public.job_ingestion_runs(sync_run_id) where sync_run_id is not null;
create index if not exists jobs_last_ingestion_run_id_idx
  on public.jobs(last_ingestion_run_id);
create index if not exists jobs_created_sync_run_id_idx
  on public.jobs(created_sync_run_id) where created_sync_run_id is not null;
create index if not exists jobs_last_seen_sync_run_id_idx
  on public.jobs(last_seen_sync_run_id) where last_seen_sync_run_id is not null;
create index if not exists jobs_last_missing_sync_run_id_idx
  on public.jobs(last_missing_sync_run_id) where last_missing_sync_run_id is not null;

create or replace function directapply_auth.prune_expired_jobs(
  retention_hours integer default 24,
  batch_limit integer default 1000
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  cutoff timestamptz := clock_timestamp() - make_interval(hours => greatest(1, coalesce(retention_hours, 24)));
  ids uuid[];
  dup_deleted integer := 0;
  root_deleted integer := 0;
begin
  select array(
    select j.id
    from public.jobs j
    where j.first_seen_at < cutoff
      and not exists (
        select 1 from public.jobs child
        where child.canonical_job_id = j.id
          and child.first_seen_at >= cutoff
      )
      and not exists (
        select 1 from public.sync_runs sr
        where sr.board_id = j.board_id
          and sr.status in ('pending', 'running')
      )
      and not exists (
        select 1 from public.job_ingestion_runs ir
        where ir.board_id = j.board_id
          and ir.status in ('pending', 'running')
      )
    order by (j.canonical_job_id is null) asc, j.first_seen_at asc
    limit greatest(1, least(coalesce(batch_limit, 1000), 10000))
  ) into ids;

  if ids is null or array_length(ids, 1) is null then
    return 0;
  end if;

  delete from public.job_duplicate_candidates
  where job_id = any(ids)
     or candidate_job_id = any(ids)
     or canonical_job_id = any(ids);

  -- Delete job_overrides before classification_tasks because classification_legacy_override enqueues on delete.
  delete from public.job_overrides where job_id = any(ids);
  delete from public.classification_batch_jobs where job_id = any(ids);
  delete from public.classification_logs where job_id = any(ids);
  delete from public.classification_overrides where job_id = any(ids);
  delete from public.classification_tasks where job_id = any(ids);
  delete from public.job_activity_logs where job_id = any(ids);
  delete from public.job_application_clicks where job_id = any(ids);
  delete from public.job_classifications where job_id = any(ids);
  delete from public.job_departments where job_id = any(ids);
  delete from public.job_effective_locations where job_id = any(ids);
  delete from public.job_effective_values where job_id = any(ids);
  delete from public.job_locations where job_id = any(ids);
  delete from public.job_reports where job_id = any(ids);
  delete from public.job_review_issues where job_id = any(ids);
  delete from public.job_role_mappings where job_id = any(ids);
  delete from public.job_salary_ranges where job_id = any(ids);
  delete from public.job_skills where job_id = any(ids);
  delete from public.saved_jobs where job_id = any(ids);
  delete from directapply_auth.job_source_payloads where job_id = any(ids);

  delete from public.jobs
  where id = any(ids)
    and canonical_job_id is not null;
  get diagnostics dup_deleted = row_count;

  delete from public.jobs j
  where j.id = any(ids)
    and not exists (
      select 1 from public.jobs c where c.canonical_job_id = j.id
    );
  get diagnostics root_deleted = row_count;

  return dup_deleted + root_deleted;
end $$;

revoke all on function directapply_auth.prune_expired_jobs(integer, integer) from public;
grant execute on function directapply_auth.prune_expired_jobs(integer, integer) to directapply_worker;

insert into directapply_auth.schema_migrations values ('job_24h_retention_v1') on conflict do nothing;
