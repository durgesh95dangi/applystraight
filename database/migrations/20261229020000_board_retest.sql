-- 29 Dec 2026: a board whose connection test fails is tested again by itself.
-- Durga: "once I have added a company it should get connected automatically".
-- After a failed test (status Not verified) the board gets a retest row; the
-- sync worker retests it on a backoff (15 min, 1 h, 6 h, then daily, at most
-- 8 tries). A pass makes it Verified and queues its first fetch, which makes it
-- Connected. next_at null means the retries stopped; the last reason is kept.
-- Nothing is deleted except a board's own retest row once it passes.
create table if not exists public.board_retests(
  board_id uuid primary key references public.company_boards on delete cascade,
  attempts integer not null default 0 check (attempts between 0 and 100),
  next_at timestamptz,
  last_error_code text check (length(last_error_code) <= 80),
  last_error_message text check (length(last_error_message) <= 500),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index if not exists board_retests_due on public.board_retests(next_at) where next_at is not null;
alter table public.board_retests enable row level security;
grant select, insert, update, delete on public.board_retests to directapply_server, directapply_worker;
drop policy if exists board_retests_backend on public.board_retests;
create policy board_retests_backend on public.board_retests to directapply_server, directapply_worker using (true) with check (true);

-- The worker may not write company_boards (row policy, admin-only trigger).
-- This function stores one retest result on the board, recorded in the audit
-- log as the board's creator (or the administrator), and changes nothing else.
create or replace function directapply_auth.record_board_retest(p_board uuid, p_result jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid;
begin
  if p_result->>'status' not in ('connected', 'failed') then
    raise exception 'Invalid retest status' using errcode = '22023';
  end if;
  select u.id into actor from public.company_boards b
    join directapply_auth."user" u on u.id = b.created_by
    where b.id = p_board and u.role = 'admin' and u."emailVerified" and not coalesce(u.banned, false);
  if actor is null then
    select id into actor from directapply_auth."user"
      where role = 'admin' and "emailVerified" and not coalesce(banned, false)
      order by "createdAt" limit 1;
  end if;
  if actor is null then
    raise exception 'No administrator to record the retest' using errcode = '42501';
  end if;
  perform set_config('directapply.actor_id', actor::text, true);
  update public.company_boards set
    connection_status = p_result->>'status',
    last_tested_at = (p_result->>'tested_at')::timestamptz,
    last_error_code = left(p_result->>'error_code', 80),
    last_error_message = left(p_result->>'error_message', 500),
    last_http_status = (p_result->>'http_status')::integer,
    last_response_time_ms = (p_result->>'response_time_ms')::integer,
    last_successful_test_at = case when p_result->>'status' = 'connected'
      then (p_result->>'tested_at')::timestamptz else last_successful_test_at end,
    last_test_job_count = case when p_result->>'status' = 'connected'
      then (p_result->>'job_count')::integer else last_test_job_count end
  where id = p_board and is_enabled;
end $$;
revoke all on function directapply_auth.record_board_retest(uuid, jsonb) from public;
grant execute on function directapply_auth.record_board_retest(uuid, jsonb) to directapply_worker, directapply_server;
