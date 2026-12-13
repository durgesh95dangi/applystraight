-- Explicit source eligibility is independent of validation/storage skips.
alter table public.job_ingestion_runs add column excluded_records integer not null default 0 check(excluded_records>=0);
insert into directapply_auth.schema_migrations values('ats_provider_extraction_v1');
