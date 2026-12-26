-- What we told Google's Indexing API (server/customer/google-indexing.ts).
-- One row per request, so each job page is sent once, a closed one is taken
-- back, and the daily limit holds across restarts. No reference to
-- public.jobs: a deleted job's requests still count for the day.

create table public.google_indexing_log (
  id bigint generated always as identity primary key,
  job_id uuid not null,
  url text not null check (length(url) between 1 and 2048),
  type text not null check (type in ('URL_UPDATED', 'URL_DELETED')),
  -- Google's HTTP answer; null when there was none.
  http_status smallint,
  sent_at timestamptz not null default now()
);
create index google_indexing_log_job on public.google_indexing_log (job_id, sent_at desc);
create index google_indexing_log_sent on public.google_indexing_log (sent_at);

alter table public.google_indexing_log enable row level security;
revoke all on public.google_indexing_log from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.google_indexing_log from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.google_indexing_log from authenticated;
  end if;
end $$;
grant select, insert on public.google_indexing_log to directapply_server;
create policy google_indexing_log_server on public.google_indexing_log
  for all to directapply_server using (true) with check (true);

insert into directapply_auth.schema_migrations values ('google_indexing_log_v1');
