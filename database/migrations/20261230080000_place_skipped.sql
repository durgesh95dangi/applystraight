-- 30 Dec 2026: a job read once and not stored because of its place
-- (server/jobs/place-filter.ts) is remembered, so later scans do not open its
-- page again.
alter table public.job_listings
  add column if not exists place_skipped boolean not null default false;

insert into directapply_auth.schema_migrations values ('place_skipped_v1') on conflict do nothing;
