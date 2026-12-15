-- New reusable extraction methods (14 December 2026): Workday, Rippling and Gem,
-- plus the EU region for Greenhouse (boards-api.eu.greenhouse.io).
-- Each check below keeps the rule already in force and adds the new case with OR,
-- as 20261210050000_capgemini_country_sources.sql does. Nothing else changes.
do $migration$
declare rule record; prior text;
begin
  for rule in select * from (values
    ('public.company_boards'::regclass,'company_boards_provider_check',
     $c$provider in ('workday','rippling','gem')$c$),
    ('public.company_boards'::regclass,'company_boards_check',
     $c$provider = 'greenhouse' and api_region = 'eu'$c$),
    ('public.company_boards'::regclass,'company_boards_board_identifier_check',
     $c$provider = 'workday' and board_identifier ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.wd[0-9]{1,3}/[A-Za-z0-9][A-Za-z0-9_-]{0,63}/[A-Za-z0-9][A-Za-z0-9_-]{0,127}$'$c$),
    ('public.company_boards'::regclass,'company_boards_board_url_check',
     $c$length(board_url) <= 2048 and (
        (provider = 'greenhouse' and api_region = 'eu' and board_url ~ '^https://(boards|job-boards)\.eu\.greenhouse\.io/[^[:space:]]+$')
     or (provider = 'workday' and board_url ~ '^https://[a-z0-9-]+\.wd[0-9]{1,3}\.myworkdayjobs\.com/[^[:space:]]+$')
     or (provider = 'rippling' and board_url ~ '^https://ats\.rippling\.com/[^[:space:]]+$')
     or (provider = 'gem' and board_url ~ '^https://jobs\.gem\.com/[^[:space:]]+$'))$c$),
    ('public.company_boards'::regclass,'company_boards_check1',
     $c$(provider = 'greenhouse' and api_region = 'eu' and api_url = 'https://boards-api.eu.greenhouse.io/v1/boards/'||board_identifier||'/jobs')
     or (provider = 'workday' and api_url = 'https://'||split_part(board_identifier,'/',1)||'.myworkdayjobs.com/wday/cxs/'||split_part(board_identifier,'/',2)||'/'||split_part(board_identifier,'/',3)||'/jobs')
     or (provider = 'rippling' and api_url = 'https://ats.rippling.com/api/v2/board/'||board_identifier||'/jobs')
     or (provider = 'gem' and api_url = 'https://api.gem.com/job_board/v0/'||board_identifier||'/job_posts/')$c$),
    ('public.jobs'::regclass,'jobs_source_provider_check',
     $c$source_provider in ('workday','rippling','gem')$c$),
    ('public.sync_runs'::regclass,'sync_runs_provider_check',
     $c$provider in ('workday','rippling','gem')$c$)
  ) as rules(tbl,name,condition) loop
    select pg_get_expr(conbin,conrelid) into strict prior
      from pg_constraint where conrelid=rule.tbl and conname=rule.name;
    execute format('alter table %s drop constraint %I',rule.tbl,rule.name);
    execute format('alter table %s add constraint %I check ((%s) or (%s))',rule.tbl,rule.name,prior,rule.condition);
  end loop;
end $migration$;
insert into directapply_auth.schema_migrations values ('workday_rippling_gem_greenhouse_eu_v1') on conflict do nothing;
