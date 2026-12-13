-- Register Capgemini's public country-scoped JSON career feed.
-- Preserve the provider checks already in force (including Oracle's exact-site rule).
do $migration$
declare rule record; prior text;
begin
  for rule in select * from (values
    ('public.company_boards'::regclass,'company_boards_provider_check','provider','provider=''capgemini'''),
    ('public.company_boards'::regclass,'company_boards_board_url_check','provider','provider=''capgemini'' and board_identifier ~ ''^[a-z]{2}-[a-z]{2}$'' and board_url=''https://www.capgemini.com/''||board_identifier||''/careers/join-capgemini/job-search/?page=1&size=11&country_code=''||board_identifier'),
    ('public.company_boards'::regclass,'company_boards_check1','provider','provider=''capgemini'' and board_identifier ~ ''^[a-z]{2}-[a-z]{2}$'' and api_url=''https://cg-jobstream-api.azurewebsites.net/api/job-search?country_code=''||board_identifier||''&page=1&size=100'''),
    ('public.jobs'::regclass,'jobs_source_provider_check','source_provider','source_provider=''capgemini'''),
    ('public.sync_runs'::regclass,'sync_runs_provider_check','provider','provider=''capgemini''')
  ) as rules(tbl,name,col,condition) loop
    select pg_get_expr(conbin,conrelid) into strict prior
      from pg_constraint where conrelid=rule.tbl and conname=rule.name;
    execute format('alter table %s drop constraint %I',rule.tbl,rule.name);
    execute format('alter table %s add constraint %I check ((%s) or (%s))',rule.tbl,rule.name,prior,rule.condition);
  end loop;
end $migration$;
insert into directapply_auth.schema_migrations values ('capgemini_country_sources_v1') on conflict do nothing;
