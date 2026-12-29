-- 29 Dec 2026: resumable listing for boards too large for one run (Workday).
-- When a scheduled run's time budget runs out mid-listing, the worker stores
-- where it stopped and the IDs it saw so far. The next run continues from that
-- offset; only the run that reaches the end of the list may close jobs, using
-- every ID seen across the chunks. A cursor older than 24 hours is ignored and
-- the listing restarts from the first page.
create table if not exists public.sync_listing_cursors(
  board_id uuid primary key references public.company_boards on delete cascade,
  next_offset integer not null check (next_offset > 0 and next_offset <= 100000),
  observed_ids text[] not null default '{}' check (cardinality(observed_ids) <= 20000),
  warning_count integer not null default 0 check (warning_count >= 0),
  started_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.sync_listing_cursors enable row level security;
grant select, insert, update, delete on public.sync_listing_cursors to directapply_worker;
drop policy if exists sync_backend on public.sync_listing_cursors;
create policy sync_backend on public.sync_listing_cursors to directapply_worker using (true) with check (true);
