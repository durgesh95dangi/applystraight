-- Extend the current constraint definitions, including encoded Ashby identifiers.
do $migration$
declare c record; prior text;
begin
  for c in select * from (values
    ('public.company_boards'::regclass,'company_boards_provider_check','provider','true'),
    ('public.company_boards'::regclass,'company_boards_board_url_check','provider','board_identifier=''hexaware'' and api_region=''global'' and board_url=''https://fa-etqo-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/jobs'' and api_url=''https://fa-etqo-saasfaprod1.fa.ocs.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList&finder=findReqs%3BsiteNumber%3DCX_1%2Climit%3D25%2Coffset%3D0%2CsortBy%3DPOSTING_DATES_DESC'''),
    ('public.company_boards'::regclass,'company_boards_check1','provider','board_identifier=''hexaware'' and api_region=''global'' and board_url=''https://fa-etqo-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/jobs'' and api_url=''https://fa-etqo-saasfaprod1.fa.ocs.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList&finder=findReqs%3BsiteNumber%3DCX_1%2Climit%3D25%2Coffset%3D0%2CsortBy%3DPOSTING_DATES_DESC'''),
    ('public.jobs'::regclass,'jobs_source_provider_check','source_provider','true'),
    ('public.sync_runs'::regclass,'sync_runs_provider_check','provider','true')
  ) as rules(tbl,name,col,condition) loop
    select pg_get_expr(conbin,conrelid) into strict prior from pg_constraint where conrelid=c.tbl and conname=c.name;
    execute format('alter table %s drop constraint %I',c.tbl,c.name);
    execute format('alter table %s add constraint %I check (case when %I = %L then (%s) else (%s) end)',c.tbl,c.name,c.col,'oracle',c.condition,prior);
  end loop;
end $migration$;
insert into directapply_auth.schema_migrations values ('oracle_hexaware_v1');
