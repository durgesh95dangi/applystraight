-- 30 Dec 2026 (Durga): "if a job is 30 days old delete it", open or closed, with
-- no check whether it is still open. Sync events are kept 14 days and run history
-- 30 days, so the logs do not fill the disk.
-- public.job_listings (the listing index) is kept: it stops a deleted job from
-- coming back as a new one.

update public.sync_settings
   set configuration = (configuration - 'closed_job_days')
     || '{"log_retention_days":14,"retention_days":30,"job_keep_days":30}'::jsonb;

drop function if exists directapply_auth.prune_closed_jobs(integer, integer);
drop index if exists public.jobs_closed_retention;
create index if not exists jobs_age on public.jobs((coalesce(source_published_at, first_seen_at)));

-- Deletes up to batch_limit jobs posted more than keep_days ago (found, when the
-- posting date is unknown), with everything that belongs to them. Never fewer than 7 days, whatever is asked.
-- A job other jobs point to as their original goes after those jobs.
create or replace function directapply_auth.prune_old_jobs(
  keep_days integer default 30,
  batch_limit integer default 200
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
  deleted integer;
begin
  select array_agg(x.id) into ids from (
    select j.id
      from public.jobs j
     where coalesce(j.source_published_at, j.first_seen_at)
           < now() - make_interval(days => greatest(7, coalesce(keep_days, 30)))
       and not exists (select 1 from public.jobs child where child.canonical_job_id = j.id)
       and not exists (select 1 from public.sync_runs r where r.board_id = j.board_id and r.status = 'running')
       and not exists (select 1 from public.job_ingestion_runs i where i.board_id = j.board_id and i.status in ('pending', 'running'))
     order by coalesce(j.source_published_at, j.first_seen_at)
     limit greatest(1, least(coalesce(batch_limit, 200), 1000))
       for update of j skip locked
  ) x;
  if ids is null then return 0; end if;

  delete from public.job_duplicate_candidates
   where job_id = any(ids) or candidate_job_id = any(ids) or canonical_job_id = any(ids);
  -- Before classification_tasks: deleting an override queues a task.
  delete from public.job_overrides where job_id = any(ids);
  delete from public.classification_batch_jobs where job_id = any(ids);
  delete from public.classification_logs where job_id = any(ids);
  delete from public.classification_overrides where job_id = any(ids);
  delete from public.classification_tasks where job_id = any(ids);
  delete from public.job_activity_logs where job_id = any(ids);
  delete from public.job_classifications where job_id = any(ids);
  delete from public.job_departments where job_id = any(ids);
  delete from public.job_effective_locations where job_id = any(ids);
  delete from public.job_effective_values where job_id = any(ids);
  delete from public.job_locations where job_id = any(ids);
  delete from public.job_review_issues where job_id = any(ids);
  delete from public.job_role_mappings where job_id = any(ids);
  delete from public.job_salary_ranges where job_id = any(ids);
  delete from public.job_skills where job_id = any(ids);
  delete from directapply_auth.job_source_payloads where job_id = any(ids);
  -- Role tags, relevance flags, reports and apply clicks go by cascade.
  delete from public.jobs where id = any(ids);
  get diagnostics deleted = row_count;
  return deleted;
end $$;

-- Looks at the next batch_limit finished runs older than keep_days, after
-- after_at, and deletes those nothing refers to any more. Runs a job still
-- points to (created, last seen, last read) stay. Returns where to carry on;
-- next_at is null at the end of the list.
create or replace function directapply_auth.prune_sync_runs(
  keep_days integer,
  after_at timestamptz,
  batch_limit integer default 500,
  out deleted integer,
  out next_at text
)
language plpgsql security definer set search_path = '' as $$
declare
  size integer := greatest(1, least(coalesce(batch_limit, 500), 5000));
  seen uuid[];
  ids uuid[];
  last_at timestamptz;
begin
  deleted := 0;
  select array_agg(x.id), max(x.completed_at) into seen, last_at from (
    select r.id, r.completed_at
      from public.sync_runs r
     where r.completed_at < now() - make_interval(days => greatest(7, coalesce(keep_days, 30)))
       and r.completed_at > coalesce(after_at, '-infinity')
       and r.status not in ('pending', 'running', 'retry')
     order by r.completed_at
     limit size
  ) x;
  if seen is null then return; end if;
  if cardinality(seen) = size then next_at := last_at::text; end if;

  select array_agg(r.id) into ids
    from public.sync_runs r
   where r.id = any(seen)
     and not exists (select 1 from public.jobs j where j.created_sync_run_id = r.id)
     and not exists (select 1 from public.jobs j where j.last_seen_sync_run_id = r.id)
     and not exists (select 1 from public.jobs j where j.last_missing_sync_run_id = r.id)
     and not exists (select 1 from public.job_ingestion_runs i join public.jobs j on j.last_ingestion_run_id = i.id
                      where i.sync_run_id = r.id)
     and not exists (select 1 from public.job_activity_logs l where l.sync_run_id = r.id)
     and not exists (select 1 from public.sync_events e where e.run_id = r.id)
     and not exists (select 1 from public.sync_observations o where o.run_id = r.id)
     and not exists (select 1 from public.sync_job_results o where o.run_id = r.id);
  if ids is null then return; end if;

  delete from public.job_ingestion_runs where sync_run_id = any(ids);
  delete from directapply_queue.job
   where name in ('board-sync', 'board-sync-priority') and id = any(ids)
     and state in ('completed', 'cancelled', 'failed');
  delete from public.sync_runs where id = any(ids);
  get diagnostics deleted = row_count;
end $$;

revoke all on function directapply_auth.prune_old_jobs(integer, integer) from public;
revoke all on function directapply_auth.prune_sync_runs(integer, timestamptz, integer) from public;
grant execute on function directapply_auth.prune_old_jobs(integer, integer) to directapply_worker;
grant execute on function directapply_auth.prune_sync_runs(integer, timestamptz, integer) to directapply_worker;

insert into directapply_auth.schema_migrations values ('job_retention_v1') on conflict do nothing;
