-- 29 Dec 2026: new roles the AI role check suggests. Durga: "if we found new
-- role it should define it". When a job title fits no existing role, the AI
-- may give a role name and a one-sentence definition. Same names (ignoring
-- case and punctuation) share one row, which counts the jobs and keeps up to
-- five example titles. Roles are never created automatically: an
-- administrator creates the role in Job Intelligence or dismisses the
-- suggestion. Nothing is deleted.
create table if not exists public.role_suggestions(
  key text primary key check (length(key) between 1 and 80),
  name text not null check (length(name) between 3 and 80),
  definition text not null check (length(definition) between 1 and 300),
  example_titles text[] not null default '{}' check (cardinality(example_titles) <= 5),
  job_count integer not null default 0 check (job_count >= 0),
  status text not null default 'open' check (status in ('open', 'created', 'dismissed')),
  role_id text references public.job_roles(id) on delete set null,
  decided_by uuid references directapply_auth."user"(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index if not exists role_suggestions_open on public.role_suggestions(job_count desc) where status = 'open';
alter table public.role_suggestions enable row level security;
grant select, insert, update on public.role_suggestions to directapply_server, directapply_worker;
drop policy if exists role_suggestions_backend on public.role_suggestions;
create policy role_suggestions_backend on public.role_suggestions to directapply_server, directapply_worker using (true) with check (true);
