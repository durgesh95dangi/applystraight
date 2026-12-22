-- 22 Dec 2026: the Capgemini provider is gone from the code; Capgemini pages
-- now use the JSON API (custom) method with a preset. New checks refuse the
-- 'capgemini' provider in every provider column. Older checks are left as they
-- are (their OR branches no longer matter once this check refuses the value).
-- Nothing is deleted: if any row still uses 'capgemini', the checks are not
-- added and a notice is raised, so the data can be reviewed first.

do $migration$
declare remaining bigint;
begin
  select
    (select count(*) from public.company_boards where provider = 'capgemini')
    + (select count(*) from public.jobs where source_provider = 'capgemini')
    + (select count(*) from public.sync_runs where provider = 'capgemini')
    + (select count(*) from public.job_ingestion_runs where source_provider = 'capgemini')
    + (select count(*) from directapply_auth.job_source_payloads where source_provider = 'capgemini')
  into remaining;
  if remaining > 0 then
    raise notice 'capgemini provider still used by % rows; checks not added', remaining;
    return;
  end if;
  alter table public.company_boards drop constraint if exists company_boards_no_capgemini;
  alter table public.company_boards add constraint company_boards_no_capgemini check (provider <> 'capgemini');
  alter table public.jobs drop constraint if exists jobs_no_capgemini;
  alter table public.jobs add constraint jobs_no_capgemini check (source_provider <> 'capgemini');
  alter table public.sync_runs drop constraint if exists sync_runs_no_capgemini;
  alter table public.sync_runs add constraint sync_runs_no_capgemini check (provider <> 'capgemini');
  alter table public.job_ingestion_runs drop constraint if exists job_ingestion_runs_no_capgemini;
  alter table public.job_ingestion_runs add constraint job_ingestion_runs_no_capgemini check (source_provider <> 'capgemini');
  alter table directapply_auth.job_source_payloads drop constraint if exists job_source_payloads_no_capgemini;
  alter table directapply_auth.job_source_payloads add constraint job_source_payloads_no_capgemini check (source_provider <> 'capgemini');
end $migration$;

insert into directapply_auth.schema_migrations values ('retire_capgemini_provider_v1') on conflict do nothing;
