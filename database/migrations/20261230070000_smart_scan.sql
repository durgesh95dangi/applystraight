-- 30 Dec 2026 (Durga): scrape less. When a board's whole list was last read,
-- and the ETag it came with: sent back on the next scan, the provider answers
-- "304 Not Modified" when nothing changed. No ETag after a read with warnings.
-- state_key covers everything else that decides what a list means (board,
-- roles, rules); when it differs the list is read again.
create table if not exists public.board_list_state(
  board_id uuid primary key references public.company_boards on delete cascade,
  etag text check (length(etag) between 1 and 300),
  state_key text not null check (length(state_key) between 1 and 200),
  full_read_at timestamptz not null default clock_timestamp()
);
alter table public.board_list_state enable row level security;
grant select, insert, update, delete on public.board_list_state to directapply_worker;
drop policy if exists board_list_state_worker on public.board_list_state;
create policy board_list_state_worker on public.board_list_state to directapply_worker using (true) with check (true);

insert into directapply_auth.schema_migrations values ('smart_scan_v1') on conflict do nothing;
