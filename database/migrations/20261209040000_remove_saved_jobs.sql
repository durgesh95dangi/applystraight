-- Remove saved jobs table, update 24h job pruning helper, and remove saved_jobs_total from admin metrics.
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

create or replace function directapply_auth.admin_customer_metrics()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := nullif(current_setting('directapply.actor_id', true), '')::uuid;
  registered_count integer := 0;
  onboarded_count integer := 0;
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
    'outbound_apply_clicks', clicks_total,
    'outbound_apply_clicks_7d', clicks_7d,
    'pending_job_reports', pending_reports,
    'top_clicked_companies', top_companies
  );
end $$;

drop table if exists public.saved_jobs;

insert into directapply_auth.schema_migrations values ('remove_saved_jobs_v1') on conflict do nothing;
