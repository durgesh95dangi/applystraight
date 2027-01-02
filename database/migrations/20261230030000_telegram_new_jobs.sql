-- New jobs sent to the administrator's private Telegram chat
-- (server/admin/telegram-jobs.ts). One row per job, so each job is sent once.
-- No reference to public.jobs: this is only a record of what was sent.
create table public.telegram_job_posts (
  job_id uuid primary key,
  -- False: Telegram refused this message, so the job is not tried again.
  delivered boolean not null default true,
  sent_at timestamptz not null default now()
);

-- One row: when sending first started. Jobs found before that are never sent.
create table public.telegram_job_feed (
  id boolean primary key default true check (id),
  started_at timestamptz not null default now()
);

alter table public.telegram_job_posts enable row level security;
alter table public.telegram_job_feed enable row level security;
revoke all on public.telegram_job_posts, public.telegram_job_feed from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.telegram_job_posts, public.telegram_job_feed from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.telegram_job_posts, public.telegram_job_feed from authenticated;
  end if;
end $$;
grant select, insert on public.telegram_job_posts, public.telegram_job_feed to directapply_server;
create policy telegram_job_posts_server on public.telegram_job_posts
  for all to directapply_server using (true) with check (true);
create policy telegram_job_feed_server on public.telegram_job_feed
  for all to directapply_server using (true) with check (true);

insert into directapply_auth.schema_migrations values ('telegram_new_jobs_v1');
