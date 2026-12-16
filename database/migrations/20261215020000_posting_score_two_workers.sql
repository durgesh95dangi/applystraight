-- 15 Dec 2026: posting score + grades, and two scan lanes (Durga).
--
-- * Daily lane: every active, enabled company is scanned once per daily_hours
--   (24h) by the main worker (directapply-sync). It skips a company that was
--   already scanned inside that window, so nobody is scanned twice in a cycle.
-- * Priority lane: only active companies graded A, B or C, scanned every
--   grade_a/b/c_hours (4/8/12h) by a second worker (directapply-sync-priority),
--   on its own pg-boss queue so a daily backlog can't delay busy companies.
--
-- Posting score = 3 x new jobs in the last 7 days + 2 x new jobs 8-14 days ago
-- + 1 x new jobs 15-30 days ago (new = non-baseline job_listings by
-- first_seen_at). Grade A/B/C/D from cutoffs in sync_settings; a company only
-- drops a grade once its score is below 80% of its current grade's cutoff.
-- Burst: burst_jobs+ new jobs in the last 24h after 30 quiet days lifts the
-- company to at least grade B for burst_days.
--
-- Nothing is deleted. The old tier columns stay; they are no longer used to
-- schedule scans.

-- 1. Settings (merged into the existing JSON configuration; existing keys win).
update public.sync_settings
   set configuration = '{"daily_hours":24,"grade_a_hours":4,"grade_b_hours":8,"grade_c_hours":12,"grade_a_score":30,"grade_b_score":12,"grade_c_score":4,"priority_concurrency":2,"burst_jobs":3,"burst_days":3}'::jsonb || configuration;

-- 2. Score and grade per company.
alter table public.company_sync_schedules
  add column if not exists posting_score integer not null default 0,
  add column if not exists score_grade text not null default 'D' check (score_grade in ('A','B','C','D')),
  add column if not exists grade text not null default 'D' check (grade in ('A','B','C','D')),
  add column if not exists grade_override text check (grade_override is null or grade_override in ('A','B','C','D')),
  add column if not exists boost_until timestamptz,
  add column if not exists new_jobs_7d integer not null default 0,
  add column if not exists new_jobs_30d integer not null default 0,
  add column if not exists grade_updated_at timestamptz,
  add column if not exists priority_next_run_at timestamptz,
  add column if not exists priority_last_queued_at timestamptz;

-- Old pinned tiers become pinned grades with the closest cycle
-- (busy 8h -> B, normal 12h -> C, quiet/dormant -> D = daily only).
update public.company_sync_schedules
   set grade_override = case tier_override when 'busy' then 'B' when 'normal' then 'C' else 'D' end
 where tier_override is not null and grade_override is null;

grant update (posting_score, score_grade, grade, boost_until, new_jobs_7d, new_jobs_30d,
              grade_updated_at, priority_next_run_at, priority_last_queued_at)
  on public.company_sync_schedules to directapply_worker;
create index if not exists company_sync_priority_due on public.company_sync_schedules(priority_next_run_at)
  where enabled and priority_next_run_at is not null;

-- 3. Lane per sync run, and the worker kind for the priority worker.
alter table public.sync_runs
  add column if not exists lane text not null default 'daily' check (lane in ('daily','priority'));
create index if not exists sync_run_company_completed on public.sync_runs(company_id, completed_at desc)
  where status = 'completed';
alter table public.sync_workers drop constraint if exists sync_workers_kind_check;
alter table public.sync_workers add constraint sync_workers_kind_check check (kind in ('worker','scheduler','priority'));

-- 4. Second native queue. Same policy as board-sync.
select directapply_queue.create_queue('board-sync-priority',
  '{"policy":"standard","retryLimit":3,"retryDelay":300,"retryBackoff":true,"expireInSeconds":180,"heartbeatSeconds":60}'::jsonb)
 where not exists (select 1 from directapply_queue.queue where name = 'board-sync-priority');

-- Queue helpers learn the second queue name.
create or replace function directapply_auth.assert_sync_lease() returns uuid language plpgsql security definer set search_path='' as $$declare rid uuid:=nullif(current_setting('directapply.sync_run_id',true),'')::uuid;begin
 if current_setting('role',true)<>'directapply_worker' or not pg_has_role(session_user,'directapply_worker','member') then raise exception 'Worker role required' using errcode='42501';end if;
 perform 1 from public.sync_runs r join directapply_queue.job j on j.id=r.id and j.name in ('board-sync','board-sync-priority') where r.id=rid and r.status='running' and not r.cancel_requested and r.lease_token=nullif(current_setting('directapply.sync_token',true),'')::uuid and r.lease_expires_at>clock_timestamp() and j.state='active' and j.retry_count+1=r.attempt and j.started_on+make_interval(secs=>j.expire_seconds)>clock_timestamp() and (j.heartbeat_seconds is null or coalesce(j.heartbeat_on,j.started_on)+make_interval(secs=>j.heartbeat_seconds)>clock_timestamp()) for share of r,j;
 if not found then raise exception 'Sync lease lost' using errcode='42501';end if;return rid;end $$;
create or replace function directapply_auth.sync_priority(task_id uuid,new_priority integer) returns void language plpgsql security definer set search_path='' as $$begin
 if new_priority<0 or new_priority>100 then raise exception 'Invalid priority' using errcode='23514';end if;
 update directapply_queue.job set priority=new_priority where name in ('board-sync','board-sync-priority') and id=task_id and state in ('created','retry');end $$;
create or replace function directapply_auth.sync_queue_state() returns table(id uuid,state text,retrycount integer,startafter timestamptz) language sql security definer set search_path='' as $$select id,state::text,retry_count,start_after from directapply_queue.job where name in ('board-sync','board-sync-priority')$$;

-- 5. Settings readers.
create or replace function directapply_auth.scan_setting(setting text, fallback numeric) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce((select (configuration->>setting)::numeric from public.sync_settings where id), fallback)
$$;

create or replace function directapply_auth.grade_hours(grade text) returns numeric
language sql stable set search_path = '' as $$
  select case grade
    when 'A' then directapply_auth.scan_setting('grade_a_hours', 4)
    when 'B' then directapply_auth.scan_setting('grade_b_hours', 8)
    when 'C' then directapply_auth.scan_setting('grade_c_hours', 12)
    else directapply_auth.scan_setting('daily_hours', 24) end
$$;

create or replace function directapply_auth.grade_cutoff(grade text) returns numeric
language sql stable set search_path = '' as $$
  select case grade
    when 'A' then directapply_auth.scan_setting('grade_a_score', 30)
    when 'B' then directapply_auth.scan_setting('grade_b_score', 12)
    when 'C' then directapply_auth.scan_setting('grade_c_score', 4)
    else 0 end
$$;

create or replace function directapply_auth.grade_rank(grade text) returns integer
language sql immutable set search_path = '' as $$
  select case grade when 'A' then 3 when 'B' then 2 when 'C' then 1 else 0 end
$$;

-- Daily lane next run: fixed = next wall-clock slot; otherwise 95-100% of
-- daily_hours, so a company is never left longer than the daily cycle.
create or replace function directapply_auth.next_daily_run(mode text, zone text, slots time[], after_at timestamptz)
returns timestamptz language sql volatile set search_path = '' as $$
  select case when mode = 'fixed'
    then directapply_auth.next_company_sync(zone, slots, after_at)
    else after_at + make_interval(secs => directapply_auth.scan_setting('daily_hours', 24) * 3600 * (0.95 + random() * 0.05))
  end
$$;

-- Priority lane next run: 90-100% of the grade's cycle.
create or replace function directapply_auth.next_priority_run(grade text, after_at timestamptz)
returns timestamptz language sql volatile set search_path = '' as $$
  select after_at + make_interval(secs => directapply_auth.grade_hours(grade) * 3600 * (0.9 + random() * 0.1))
$$;

-- 6. Recompute scores and grades. Returns the number of companies whose
-- score or grade changed. A company that moves up into A/B/C is rescanned within 30
-- minutes; one that drops to D leaves the priority lane.
create or replace function directapply_auth.refresh_company_grades() returns integer
language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
  with counts as (
    select cs.company_id, cs.score_grade prev_grade,
      count(l.*) filter (where l.first_seen_at >= clock_timestamp() - interval '7 days')::int n7,
      count(l.*) filter (where l.first_seen_at < clock_timestamp() - interval '7 days'
                           and l.first_seen_at >= clock_timestamp() - interval '14 days')::int n14,
      count(l.*) filter (where l.first_seen_at < clock_timestamp() - interval '14 days'
                           and l.first_seen_at >= clock_timestamp() - interval '30 days')::int n30,
      count(l.*) filter (where l.first_seen_at >= clock_timestamp() - interval '24 hours')::int n24,
      count(l.*) filter (where l.first_seen_at < clock_timestamp() - interval '24 hours')::int before24
    from public.company_sync_schedules cs
    left join public.job_listings l
      on l.company_id = cs.company_id and not l.is_baseline
     and l.first_seen_at >= clock_timestamp() - interval '31 days'
    group by cs.company_id
  ), scored as (
    select c.*, 3 * n7 + 2 * n14 + n30 score,
      case when 3 * n7 + 2 * n14 + n30 >= directapply_auth.grade_cutoff('A') then 'A'
           when 3 * n7 + 2 * n14 + n30 >= directapply_auth.grade_cutoff('B') then 'B'
           when 3 * n7 + 2 * n14 + n30 >= directapply_auth.grade_cutoff('C') then 'C'
           else 'D' end raw_grade
    from counts c
  ), graded as (
    select s.*,
      case when directapply_auth.grade_rank(raw_grade) < directapply_auth.grade_rank(prev_grade)
                and score >= 0.8 * directapply_auth.grade_cutoff(prev_grade)
           then prev_grade else raw_grade end new_score_grade,
      (n24 >= directapply_auth.scan_setting('burst_jobs', 3) and before24 = 0) burst
    from scored s
  ), boosted as (
    select g.*,
      case when g.burst
           then greatest(cs.boost_until, clock_timestamp() + make_interval(days => directapply_auth.scan_setting('burst_days', 3)::int))
           else cs.boost_until end new_boost
    from graded g join public.company_sync_schedules cs on cs.company_id = g.company_id
  ), next as (
    select b.*,
      case when b.new_boost > clock_timestamp() and directapply_auth.grade_rank(b.new_score_grade) < 2
           then 'B' else b.new_score_grade end new_grade
    from boosted b
  )
  update public.company_sync_schedules cs
     set posting_score = n.score,
         score_grade = n.new_score_grade,
         new_jobs_7d = n.n7,
         new_jobs_30d = n.n7 + n.n14 + n.n30,
         boost_until = n.new_boost,
         grade = n.new_grade,
         grade_updated_at = case when cs.grade is distinct from n.new_grade then clock_timestamp() else cs.grade_updated_at end
    from next n
   where cs.company_id = n.company_id
     and (cs.posting_score, cs.score_grade, cs.new_jobs_7d, cs.new_jobs_30d, cs.boost_until, cs.grade)
         is distinct from
         (n.score, n.new_score_grade, n.n7, n.n7 + n.n14 + n.n30, n.new_boost, n.new_grade);
  get diagnostics changed = row_count;

  -- Priority lane membership follows the effective grade (pin wins).
  update public.company_sync_schedules
     set priority_next_run_at = null
   where priority_next_run_at is not null
     and directapply_auth.grade_rank(coalesce(grade_override, grade)) = 0;
  update public.company_sync_schedules
     set priority_next_run_at = clock_timestamp() + random() * interval '30 minutes'
   where enabled
     and directapply_auth.grade_rank(coalesce(grade_override, grade)) > 0
     and (priority_next_run_at is null
          -- Moved up a grade: the current wait may be longer than the new cycle.
          or priority_next_run_at > coalesce(priority_last_queued_at, clock_timestamp())
               + make_interval(secs => directapply_auth.grade_hours(coalesce(grade_override, grade)) * 3600) + interval '30 minutes');
  return changed;
end $$;
revoke all on function directapply_auth.refresh_company_grades() from public;
grant execute on function directapply_auth.scan_setting(text, numeric) to directapply_server, directapply_worker;
grant execute on function directapply_auth.grade_hours(text) to directapply_server, directapply_worker;
grant execute on function directapply_auth.grade_cutoff(text) to directapply_server, directapply_worker;
grant execute on function directapply_auth.grade_rank(text) to directapply_server, directapply_worker;
grant execute on function directapply_auth.next_daily_run(text, text, time[], timestamptz) to directapply_server, directapply_worker;
grant execute on function directapply_auth.next_priority_run(text, timestamptz) to directapply_server, directapply_worker;
grant execute on function directapply_auth.refresh_company_grades() to directapply_server, directapply_worker;

-- 7. First grading, and pull daily scans that were set further out (dormant
-- tier was every 3 days) into the next 24 hours.
select directapply_auth.refresh_company_grades();
update public.company_sync_schedules
   set next_run_at = clock_timestamp() + random() * interval '24 hours'
 where enabled and frequency_mode = 'adaptive'
   and next_run_at > clock_timestamp() + interval '24 hours';

insert into directapply_auth.schema_migrations values ('posting_score_two_workers_v1') on conflict do nothing;
