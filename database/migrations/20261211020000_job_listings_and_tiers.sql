-- 11 Dec 2026: thin listing index for every listed job (all roles) + adaptive per-company scheduling.

-- 1. Thin listing index. One row per board + external job ID, kept while open and
--    closed (never deleted) when it disappears from a complete snapshot.
create table if not exists public.job_listings (
  board_id uuid not null references public.company_boards(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  external_job_id text not null check (length(external_job_id) between 1 and 200),
  title text not null default '' check (length(title) <= 500),
  title_key text not null default '' check (length(title_key) <= 500),
  job_url text check (job_url is null or length(job_url) <= 2000),
  location text check (location is null or length(location) <= 500),
  source_published_at timestamptz,
  first_seen_at timestamptz not null default clock_timestamp(),
  last_seen_at timestamptz not null default clock_timestamp(),
  closed_at timestamptz,
  is_baseline boolean not null default false,
  role_ids text[] not null default '{}',
  classified_version integer,
  primary key (board_id, external_job_id)
);
create index if not exists job_listings_unmatched on public.job_listings(title_key)
  where closed_at is null and cardinality(role_ids) = 0;
create index if not exists job_listings_company_new on public.job_listings(company_id, first_seen_at desc)
  where not is_baseline;
create index if not exists job_listings_reclassify on public.job_listings(classified_version)
  where closed_at is null;
create index if not exists job_listings_roles on public.job_listings using gin(role_ids)
  where closed_at is null;
alter table public.job_listings enable row level security;
revoke all on public.job_listings from public;
grant select on public.job_listings to directapply_server;
grant select, insert, update on public.job_listings to directapply_worker;
drop policy if exists job_listings_server on public.job_listings;
drop policy if exists job_listings_worker on public.job_listings;
create policy job_listings_server on public.job_listings for select to directapply_server using (true);
create policy job_listings_worker on public.job_listings to directapply_worker using (true) with check (true);

-- 2. Adaptive scheduling. 'adaptive' runs every tier interval with jitter; 'fixed'
--    keeps the existing wall-clock daily_times. tier_override pins a tier.
alter table public.company_sync_schedules
  add column if not exists frequency_mode text not null default 'adaptive'
    check (frequency_mode in ('adaptive', 'fixed')),
  add column if not exists tier text not null default 'normal'
    check (tier in ('busy', 'normal', 'quiet', 'dormant')),
  add column if not exists tier_override text
    check (tier_override is null or tier_override in ('busy', 'normal', 'quiet', 'dormant')),
  add column if not exists new_jobs_14d integer not null default 0,
  add column if not exists tier_updated_at timestamptz;

-- Companies on the old default (09:00 + 21:00) become adaptive; custom times stay fixed.
update public.company_sync_schedules
   set frequency_mode = case
         when daily_times = array['09:00'::time, '21:00'::time] then 'adaptive'
         else 'fixed' end;

grant update (next_run_at, last_queued_at, tier, new_jobs_14d, tier_updated_at)
  on public.company_sync_schedules to directapply_worker;

create or replace function directapply_auth.tier_interval(tier text) returns interval
language sql immutable set search_path = '' as $$
  select case tier
    when 'busy' then interval '8 hours'
    when 'normal' then interval '12 hours'
    when 'quiet' then interval '24 hours'
    when 'dormant' then interval '72 hours'
    else interval '12 hours' end
$$;

-- Next run: fixed = next wall-clock slot; adaptive = tier interval with +/-10% jitter.
create or replace function directapply_auth.next_company_run(
  mode text, tier text, zone text, slots time[], after_at timestamptz
) returns timestamptz
language sql volatile set search_path = '' as $$
  select case when mode = 'fixed'
    then directapply_auth.next_company_sync(zone, slots, after_at)
    else after_at + directapply_auth.tier_interval(tier) * (0.9 + random() * 0.2)
  end
$$;

-- Recompute tiers from new (non-baseline) listings in the last 14 days.
create or replace function directapply_auth.refresh_company_tiers() returns integer
language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
  with stats as (
    select cs.company_id,
      (select count(*) from public.job_listings l
        where l.company_id = cs.company_id and not l.is_baseline
          and l.first_seen_at >= clock_timestamp() - interval '14 days')::int new14,
      (select count(*) from public.job_listings l
        where l.company_id = cs.company_id and not l.is_baseline
          and l.first_seen_at >= clock_timestamp() - interval '30 days')::int new30,
      (select min(l.first_seen_at) from public.job_listings l
        where l.company_id = cs.company_id) tracked_since
    from public.company_sync_schedules cs
  ), next as (
    select company_id, new14,
      case
        when new14 >= 10 then 'busy'
        when new14 >= 2 then 'normal'
        when new30 = 0 and tracked_since < clock_timestamp() - interval '30 days' then 'dormant'
        else 'quiet' end tier
    from stats
  )
  update public.company_sync_schedules cs
     set tier = next.tier, new_jobs_14d = next.new14, tier_updated_at = clock_timestamp()
    from next
   where cs.company_id = next.company_id
     and (cs.tier, cs.new_jobs_14d) is distinct from (next.tier, next.new14);
  get diagnostics changed = row_count;
  return changed;
end $$;
revoke all on function directapply_auth.refresh_company_tiers() from public;
grant execute on function directapply_auth.tier_interval(text) to directapply_server, directapply_worker;
grant execute on function directapply_auth.next_company_run(text, text, text, time[], timestamptz) to directapply_server, directapply_worker;
grant execute on function directapply_auth.refresh_company_tiers() to directapply_worker;

-- Spread adaptive companies over the next 12 hours instead of all firing at 09:00/21:00.
update public.company_sync_schedules
   set next_run_at = clock_timestamp() + random() * interval '12 hours'
 where enabled and frequency_mode = 'adaptive';

insert into directapply_auth.schema_migrations values ('job_listings_and_tiers_v1') on conflict do nothing;
