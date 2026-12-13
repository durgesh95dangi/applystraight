-- Switch 24-hour job retention and discovery window to a fixed daily 9:00 AM - 9:00 AM cycle (Asia/Kolkata).
create or replace function directapply_auth.daily_job_window_start(
  ref timestamptz default clock_timestamp(),
  cutoff_hour integer default 9,
  tz text default 'Asia/Kolkata'
) returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (
    (
      date_trunc(
        'day',
        (coalesce(ref, clock_timestamp()) at time zone coalesce(nullif(tz, ''), 'Asia/Kolkata'))
        - make_interval(hours => greatest(0, least(coalesce(cutoff_hour, 9), 23)))
      )
      + make_interval(hours => greatest(0, least(coalesce(cutoff_hour, 9), 23)))
    ) at time zone coalesce(nullif(tz, ''), 'Asia/Kolkata')
  );
$$;

revoke all on function directapply_auth.daily_job_window_start(timestamptz, integer, text) from public;
grant execute on function directapply_auth.daily_job_window_start(timestamptz, integer, text) to directapply_server, directapply_worker;

create or replace function directapply_auth.prune_expired_jobs(
  retention_hours integer default 24,
  batch_limit integer default 1000
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  cutoff timestamptz := case
    when coalesce(retention_hours, 24) = 24
      then directapply_auth.daily_job_window_start(clock_timestamp(), 9, 'Asia/Kolkata')
    else clock_timestamp() - make_interval(hours => greatest(1, retention_hours))
  end;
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

insert into directapply_auth.schema_migrations values ('fixed_daily_24h_window_v1') on conflict do nothing;
