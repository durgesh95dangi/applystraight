alter table public.job_roles add column import_enabled boolean not null default false;
alter table public.job_roles disable trigger normalization_write;
update public.job_roles set import_enabled=true where id in ('ui-ux-designer','product-designer');
alter table public.job_roles enable trigger normalization_write;
alter table public.job_ingestion_runs add column role_review_exclusions integer not null default 0;
insert into directapply_auth.schema_migrations values ('role_import_policy_v1');
