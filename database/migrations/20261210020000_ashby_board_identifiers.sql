-- Support Ashby board identifiers containing dots (e.g. abaka.ai) or single spaces (e.g. abode money).
alter table public.company_boards drop constraint if exists company_boards_board_identifier_check;
alter table public.company_boards add constraint company_boards_board_identifier_check
  check (
    (
      provider = 'ashby'
      and board_identifier ~ '^[A-Za-z0-9](?:[A-Za-z0-9._ -]{0,126}[A-Za-z0-9])?$'
      and strpos(board_identifier, '..') = 0
      and strpos(board_identifier, '  ') = 0
    )
    or (
      provider <> 'ashby'
      and board_identifier ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$'
    )
  );

alter table public.company_boards drop constraint if exists company_boards_check1;
alter table public.company_boards add constraint company_boards_check1
  check (
    api_url = case provider
      when 'successfactors' then case board_identifier when 'ltm' then 'https://careers.ltm.com/search/' when 'capgemini' then 'https://careers.capgemini.com/search/' when 'nttdata' then 'https://careers-inc.nttdata.com/search/' when 'atos' then 'https://jobs.atos.net/search/' when 'wipro' then 'https://careers.wipro.com/services/recruiting/v1/jobs' when 'hcltech' then 'https://careers.hcltech.com/services/recruiting/v1/jobs' else '' end
      when 'greenhouse' then 'https://boards-api.greenhouse.io/v1/boards/'||board_identifier||'/jobs'
      when 'lever' then 'https://'||(case when api_region='eu' then 'api.eu.lever.co' else 'api.lever.co' end)||'/v0/postings/'||board_identifier||'?mode=json'
      when 'ashby' then 'https://api.ashbyhq.com/posting-api/job-board/'||replace(board_identifier,' ','%20')
      when 'workable' then 'https://apply.workable.com/api/v1/widget/accounts/'||board_identifier
      when 'smartrecruiters' then 'https://api.smartrecruiters.com/v1/companies/'||board_identifier||'/postings'
      when 'teamtailor' then 'https://'||lower(board_identifier)||(case api_region when 'na' then '.na.teamtailor.com' when 'au' then '.au.teamtailor.com' else '.teamtailor.com' end)||'/jobs.json'
      when 'recruitee' then 'https://'||lower(board_identifier)||'.recruitee.com/api/offers/'
      else 'https://'||lower(board_identifier)||'.bamboohr.com/careers/list'
    end
  );

insert into directapply_auth.schema_migrations values ('ashby_board_identifiers_v1') on conflict do nothing;
