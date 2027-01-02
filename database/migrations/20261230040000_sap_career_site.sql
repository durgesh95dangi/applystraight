-- 30 Dec 2026: "SAP Career Site (by domain)" board type (provider
-- successfactors_site). The board identifier is the careers domain, for example
-- careers.ey.com; nothing is registered per employer. The older
-- "successfactors" boards keep their own rules and are not touched.
-- Existing checks keep their rule for every other provider, so the previous
-- release keeps working. The new provider answers only to its own rule: the old
-- generic identifier rule would otherwise accept "EY" as a domain.
do $migration$
declare rule record; prior text;
begin
  for rule in select * from (values
    ('public.company_boards'::regclass,'company_boards_provider_check',
     $c$provider = 'successfactors_site'$c$),
    ('public.company_boards'::regclass,'company_boards_board_identifier_check',
     $c$provider = 'successfactors_site' and length(board_identifier) between 4 and 128 and board_identifier ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])$'$c$),
    ('public.company_boards'::regclass,'company_boards_board_url_check',
     $c$provider = 'successfactors_site' and board_url = 'https://'||board_identifier||'/'$c$),
    ('public.company_boards'::regclass,'company_boards_check1',
     $c$provider = 'successfactors_site' and api_region = 'global' and api_url = 'https://'||board_identifier||'/sitemap.xml'$c$),
    ('public.jobs'::regclass,'jobs_source_provider_check',
     $c$source_provider = 'successfactors_site'$c$),
    ('public.sync_runs'::regclass,'sync_runs_provider_check',
     $c$provider = 'successfactors_site'$c$)
  ) as rules(tbl,name,condition) loop
    select pg_get_expr(conbin,conrelid) into strict prior
      from pg_constraint where conrelid=rule.tbl and conname=rule.name;
    -- Re-running is harmless: a check that already allows it is left alone.
    continue when prior like '%successfactors_site%';
    execute format('alter table %s drop constraint %I',rule.tbl,rule.name);
    execute format('alter table %s add constraint %I check ((%I <> %L and (%s)) or (%s))',rule.tbl,rule.name,
      case when rule.name='jobs_source_provider_check' then 'source_provider' else 'provider' end,
      'successfactors_site',prior,rule.condition);
  end loop;
end $migration$;

-- What a job page said about a listed job. These sitemaps are worldwide and
-- many stamp every job with the same date, so without this every run would read
-- the same pages again. Only jobs whose page was read have a row.
create table if not exists public.career_site_job_checks(
  board_id uuid not null references public.company_boards on delete cascade,
  external_job_id text not null check (length(external_job_id) between 1 and 200),
  verdict text not null check (verdict in ('india', 'elsewhere', 'unknown', 'gone')),
  lastmod date,
  checked_at timestamptz not null default clock_timestamp(),
  primary key (board_id, external_job_id)
);
alter table public.career_site_job_checks enable row level security;
grant select on public.career_site_job_checks to directapply_server;
grant select, insert, update, delete on public.career_site_job_checks to directapply_worker;
drop policy if exists career_site_job_checks_server on public.career_site_job_checks;
create policy career_site_job_checks_server on public.career_site_job_checks for select to directapply_server using (true);
drop policy if exists career_site_job_checks_worker on public.career_site_job_checks;
create policy career_site_job_checks_worker on public.career_site_job_checks to directapply_worker using (true) with check (true);

insert into directapply_auth.schema_migrations values ('sap_career_site_v1') on conflict do nothing;
