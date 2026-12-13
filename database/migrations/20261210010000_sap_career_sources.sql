-- Register verified employer-specific SAP SuccessFactors sources.
alter table public.company_boards drop constraint if exists company_boards_provider_check;
alter table public.company_boards add constraint company_boards_provider_check
  check (provider in ('greenhouse','lever','ashby','workable','teamtailor','smartrecruiters','recruitee','bamboohr','successfactors'));

alter table public.company_boards drop constraint if exists company_boards_check;
alter table public.company_boards add constraint company_boards_check
  check (
    api_region='global'
    or (api_region='eu' and provider='lever')
    or (api_region in ('na','au') and provider='teamtailor')
  );

alter table public.company_boards drop constraint if exists company_boards_board_url_check;
alter table public.company_boards add constraint company_boards_board_url_check
  check (
    provider='successfactors' and board_url=case board_identifier when 'ltm' then 'https://careers.ltm.com/search/' when 'capgemini' then 'https://careers.capgemini.com/search/' when 'nttdata' then 'https://careers-inc.nttdata.com/search/' when 'atos' then 'https://jobs.atos.net/search/' when 'wipro' then 'https://careers.wipro.com/search/' when 'hcltech' then 'https://careers.hcltech.com/search/' else '' end
    or provider<>'successfactors' and length(board_url)<=2048
    and board_url ~ '^https://(?:(?:boards|job-boards)\.greenhouse\.io|jobs(?:\.eu)?\.lever\.co|jobs\.ashbyhq\.com|apply\.workable\.com|(?:jobs|careers)\.smartrecruiters\.com|[A-Za-z0-9][A-Za-z0-9-]{0,62}\.(?:(?:na|au)\.)?teamtailor\.com|[A-Za-z0-9][A-Za-z0-9-]{0,62}\.recruitee\.com|[A-Za-z0-9][A-Za-z0-9-]{0,62}\.bamboohr\.com)(?:/[^[:space:]]*)?$'
  );

alter table public.company_boards drop constraint if exists company_boards_check1;
alter table public.company_boards add constraint company_boards_check1
  check (
    api_url = case provider
      when 'successfactors' then case board_identifier when 'ltm' then 'https://careers.ltm.com/search/' when 'capgemini' then 'https://careers.capgemini.com/search/' when 'nttdata' then 'https://careers-inc.nttdata.com/search/' when 'atos' then 'https://jobs.atos.net/search/' when 'wipro' then 'https://careers.wipro.com/services/recruiting/v1/jobs' when 'hcltech' then 'https://careers.hcltech.com/services/recruiting/v1/jobs' else '' end
      when 'greenhouse' then 'https://boards-api.greenhouse.io/v1/boards/'||board_identifier||'/jobs'
      when 'lever' then 'https://'||(case when api_region='eu' then 'api.eu.lever.co' else 'api.lever.co' end)||'/v0/postings/'||board_identifier||'?mode=json'
      when 'ashby' then 'https://api.ashbyhq.com/posting-api/job-board/'||board_identifier
      when 'workable' then 'https://apply.workable.com/api/v1/widget/accounts/'||board_identifier
      when 'smartrecruiters' then 'https://api.smartrecruiters.com/v1/companies/'||board_identifier||'/postings'
      when 'teamtailor' then 'https://'||lower(board_identifier)||(case api_region when 'na' then '.na.teamtailor.com' when 'au' then '.au.teamtailor.com' else '.teamtailor.com' end)||'/jobs.json'
      when 'recruitee' then 'https://'||lower(board_identifier)||'.recruitee.com/api/offers/'
      else 'https://'||lower(board_identifier)||'.bamboohr.com/careers/list'
    end
  );

alter table public.jobs drop constraint if exists jobs_source_provider_check;
alter table public.jobs add constraint jobs_source_provider_check
  check (source_provider in ('greenhouse','lever','ashby','workable','teamtailor','smartrecruiters','recruitee','bamboohr','successfactors','manual'));

alter table public.sync_runs drop constraint if exists sync_runs_provider_check;
alter table public.sync_runs add constraint sync_runs_provider_check
  check (provider in ('greenhouse','lever','ashby','workable','teamtailor','smartrecruiters','recruitee','bamboohr','successfactors'));

insert into directapply_auth.schema_migrations values ('sap_career_sources_v1') on conflict do nothing;
