-- Jobs a person saved or hid on the jobs page (Durga, 2 Jan 2027).
create table if not exists public.customer_saved_jobs (
  user_id uuid not null references directapply_auth."user"(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_id, job_id)
);
create index if not exists customer_saved_jobs_job on public.customer_saved_jobs(job_id);

create table if not exists public.customer_hidden_jobs (
  user_id uuid not null references directapply_auth."user"(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_id, job_id)
);
create index if not exists customer_hidden_jobs_job on public.customer_hidden_jobs(job_id);

do $$
declare tab text;
begin
  foreach tab in array array[
    'customer_saved_jobs', 'customer_hidden_jobs'
  ] loop
    execute format('alter table public.%I enable row level security', tab);
    execute format('revoke all on public.%I from public', tab);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on public.%I from anon', tab);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on public.%I from authenticated', tab);
    end if;
    execute format('grant select, insert, update, delete on public.%I to directapply_server', tab);
    execute format('drop policy if exists %I on public.%I', tab || '_owner', tab);
    execute format(
      'create policy %I on public.%I for all to directapply_server
         using (user_id = nullif(current_setting(''directapply.customer_id'', true), '''')::uuid)
         with check (user_id = nullif(current_setting(''directapply.customer_id'', true), '''')::uuid)',
      tab || '_owner', tab);
  end loop;
end $$;

insert into directapply_auth.schema_migrations values ('saved_jobs_v1') on conflict do nothing;
