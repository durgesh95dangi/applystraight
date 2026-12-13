-- Role tags from the editable title rules (server/roles/role-rules.config.ts).
-- One row per job: the cleaned title, the rule result, the cached AI answer for
-- unclear titles, and the final role customers are filtered on. Kept in its own
-- table so the guarded public.jobs rows are never rewritten; no job data is
-- deleted. Customer role filters (/explore, onboarding results) read role_id
-- here only, never raw title text.
create table if not exists public.job_role_tags (
  job_id uuid primary key references public.jobs(id) on delete cascade,
  title_clean text not null,
  rule_status text not null check (rule_status in ('matched', 'none', 'multiple')),
  rule_role_id text,
  rule_candidates text[] not null default '{}',
  rules_version text not null,
  -- AI step: runs once per job input (input_hash) and the answer is cached.
  ai_input_hash text,
  ai_role_id text,
  ai_answer text,
  ai_model text,
  ai_classified_at timestamptz,
  role_id text references public.job_roles(id) on delete set null,
  match_source text not null check (match_source in ('rule', 'ai', 'none')),
  tagged_at timestamptz not null default clock_timestamp(),
  check ((match_source = 'none') = (role_id is null))
);
create index if not exists job_role_tags_role on public.job_role_tags(role_id, job_id)
  where role_id is not null;
create index if not exists job_role_tags_unclear on public.job_role_tags(job_id)
  where match_source = 'none';
create index if not exists job_role_tags_version on public.job_role_tags(rules_version);

-- "Not relevant" flags from customers: one per user and job, with the role the
-- user was browsing so admins can see which titles leak into which role.
create table if not exists public.job_relevance_flags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references directapply_auth."user"(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  role_id text references public.job_roles(id) on delete set null,
  job_role_id text,
  title_snapshot text not null check (length(title_snapshot) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp(),
  unique (user_id, job_id)
);
create index if not exists job_relevance_flags_role on public.job_relevance_flags(role_id, created_at desc);

do $$
declare tab text;
begin
  foreach tab in array array['job_role_tags', 'job_relevance_flags'] loop
    execute format('alter table public.%I enable row level security', tab);
    execute format('revoke all on public.%I from public', tab);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on public.%I from anon', tab);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on public.%I from authenticated', tab);
    end if;
    execute format('grant select, insert, update on public.%I to directapply_server', tab);
    execute format('drop policy if exists %I on public.%I', tab || '_server', tab);
    execute format('create policy %I on public.%I to directapply_server using (true) with check (true)', tab || '_server', tab);
    if exists (select 1 from pg_roles where rolname = 'directapply_worker') then
      execute format('grant select, insert, update on public.%I to directapply_worker', tab);
      execute format('drop policy if exists %I on public.%I', tab || '_worker', tab);
      execute format('create policy %I on public.%I to directapply_worker using (true) with check (true)', tab || '_worker', tab);
    end if;
  end loop;
end $$;
-- A user can remove their own flag ("undo").
grant delete on public.job_relevance_flags to directapply_server;

insert into directapply_auth.schema_migrations values ('job_role_tags_v1')
on conflict do nothing;
