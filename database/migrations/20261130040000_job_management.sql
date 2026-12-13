-- Administrator management is additive to the original and normalized source layer.
alter table public.jobs alter column last_ingestion_run_id drop not null;
alter table public.jobs add column admin_version integer not null default 1,
 add column internal_notes text not null default '' check(length(internal_notes)<=10000),
 add column manual_source_reference text check(length(manual_source_reference)<=2048),
 add column last_admin_modified_at timestamptz,
 add column admin_blocked boolean not null default false,
 add column duplicate_suppressed boolean not null default false,
 add column canonical_job_id uuid references public.jobs(id) on delete restrict,
 add column effective_publication_valid boolean not null default false,
 add constraint canonical_distinct check(canonical_job_id is null or canonical_job_id<>id),
 add constraint canonical_suppression check(duplicate_suppressed=(canonical_job_id is not null));
alter table public.jobs drop column is_customer_eligible;
alter table public.jobs add column is_customer_eligible boolean generated always as(source_status='active' and visibility_status='published' and effective_publication_valid and not duplicate_suppressed and not admin_blocked) stored;
create index jobs_canonical on public.jobs(canonical_job_id) where canonical_job_id is not null;
create index jobs_platform_published on public.jobs(published_at desc,id) where visibility_status='published';
create index jobs_source_publication on public.jobs(source_published_at desc nulls last,id desc);
create index jobs_source_update on public.jobs(source_updated_at desc nulls last,id desc);
alter table public.job_duplicate_candidates add column canonical_job_id uuid references public.jobs(id) on delete restrict,add column version integer not null default 1,add column review_reason text check(length(review_reason)<=1000);
create table public.job_overrides(
 id uuid primary key default gen_random_uuid(),job_id uuid not null references public.jobs(id) on delete restrict,
 field_name text not null check(field_name in ('title_normalized','normalized_role_id','job_category_id','seniority_level','departments_normalized','teams_normalized','locations','workplace_type','remote_eligibility','remote_eligible_countries','remote_eligible_regions','employment_type','contract_type','working_hours_type','salary_ranges','description_html_sanitized','apply_url')),
 override_value jsonb not null,source_value_at_creation jsonb not null,reason text not null check(length(btrim(reason)) between 3 and 1000),is_active boolean not null default true,needs_review boolean not null default false,
 created_by uuid not null references directapply_auth."user"(id),updated_by uuid not null references directapply_auth."user"(id),created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),removed_at timestamptz,
 check(octet_length(override_value::text)<=100000)
);
create unique index job_override_active on public.job_overrides(job_id,field_name) where is_active;
create index job_override_history on public.job_overrides(job_id,created_at desc);
create table public.job_activity_logs(
 id uuid primary key default gen_random_uuid(),job_id uuid not null references public.jobs(id),actor_id uuid not null references directapply_auth."user"(id),actor_type text not null default 'administrator' check(actor_type in ('administrator','ingestion')),
 action text not null,changed_fields text[] not null default '{}',previous_values jsonb not null default '{}',new_values jsonb not null default '{}',reason text check(length(reason)<=1000),created_at timestamptz not null default clock_timestamp(),
 check(octet_length(previous_values::text)+octet_length(new_values::text)<=32000)
);
create index job_activity_history on public.job_activity_logs(job_id,created_at desc,id);
create index job_activity_recent on public.job_activity_logs(created_at desc,id);
create table public.job_review_issues(
 id uuid primary key default gen_random_uuid(),job_id uuid not null references public.jobs(id),issue_key text not null,severity text not null check(severity in ('blocking','warning')),message text not null,
 signature text not null,status text not null default 'open' check(status in ('open','resolved','dismissed')),reason text check(length(reason)<=1000),reviewed_by uuid references directapply_auth."user"(id),reviewed_at timestamptz,created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),unique(job_id,issue_key)
);
create index job_review_queue on public.job_review_issues(status,severity,job_id);
create table public.job_effective_values(
 job_id uuid primary key references public.jobs(id),title_normalized text not null,normalized_role_id text references public.job_roles(id),job_category_id text not null references public.job_categories(id),seniority_level text not null,
 workplace_type text not null,employment_type text not null,contract_type text not null,remote_eligibility text not null,data_quality_score integer not null check(data_quality_score between 0 and 100),normalization_status text not null,
 has_overrides boolean not null,override_conflicts integer not null default 0,needs_review boolean not null,publication_errors text[] not null default '{}',data jsonb not null,
 search_document tsvector generated always as(to_tsvector('simple',title_normalized||' '||coalesce(data->>'description_text',''))) stored,updated_at timestamptz not null default clock_timestamp()
);
create index effective_search on public.job_effective_values using gin(search_document);
create index effective_classification on public.job_effective_values(job_category_id,normalized_role_id,seniority_level);
create index effective_workplace on public.job_effective_values(workplace_type,employment_type,remote_eligibility);
create index effective_review on public.job_effective_values(needs_review,data_quality_score,job_id);
create index effective_title on public.job_effective_values(lower(title_normalized),job_id);
create index effective_json on public.job_effective_values using gin(data jsonb_path_ops);
create table public.job_effective_locations(
 job_id uuid not null references public.jobs(id),ordinal integer not null,original_location text not null,city text,state_or_region text,country text,country_code text,location_type text not null,normalization_status text not null,primary key(job_id,ordinal)
);
create index effective_location_filter on public.job_effective_locations(country_code,lower(state_or_region),lower(city),job_id);
do $$declare extension_schema text;begin
 select n.nspname into extension_schema from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='pg_trgm';
 execute format('create index jobs_identifier_search on public.jobs using gin(external_job_id %1$I.gin_trgm_ops,source_internal_job_id %1$I.gin_trgm_ops,requisition_id %1$I.gin_trgm_ops)',extension_schema);
 execute format('create index effective_location_search on public.job_effective_locations using gin(city %1$I.gin_trgm_ops,country %1$I.gin_trgm_ops,original_location %1$I.gin_trgm_ops)',extension_schema);
end $$;

-- Preserve existing normalized values; refresh logic maintains these projections on all later writes.
insert into public.job_effective_values(job_id,title_normalized,normalized_role_id,job_category_id,seniority_level,workplace_type,employment_type,contract_type,remote_eligibility,data_quality_score,normalization_status,has_overrides,needs_review,publication_errors,data)
select j.id,j.title_normalized,j.normalized_role_id,j.job_category_id,j.seniority_level,j.workplace_type,j.employment_type,j.contract_type,j.remote_eligibility,j.data_quality_score,j.normalization_status,false,j.normalization_status<>'normalized',array_remove(array[case when j.apply_url is null then 'A usable official application URL is required.' end,case when nullif(btrim(j.description_text),'') is null then 'A usable job description is required.' end],null),
 jsonb_build_object('title_normalized',j.title_normalized,'normalized_role_id',j.normalized_role_id,'normalized_role',r.name,'job_category_id',j.job_category_id,'job_category',c.name,'role_family',j.role_family,'seniority_level',j.seniority_level,'workplace_type',j.workplace_type,'employment_type',j.employment_type,'contract_type',j.contract_type,'working_hours_type',j.working_hours_type,'remote_eligibility',j.remote_eligibility,'remote_eligible_countries',j.remote_eligible_countries,'remote_eligible_regions',j.remote_eligible_regions,'description_html_sanitized',j.description_html_sanitized,'description_text',j.description_text,'apply_url',j.apply_url,'source_job_url',j.source_job_url,
 'locations',coalesce((select jsonb_agg(to_jsonb(l)-'id'-'job_id'-'normalized_location_key'-'created_at'-'updated_at' order by l.id) from public.job_locations l where l.job_id=j.id),'[]'),
 'departments_normalized',coalesce((select jsonb_agg(normalized_name order by normalized_name) from public.job_departments d where d.job_id=j.id and kind='department'),'[]'),
 'teams_normalized',coalesce((select jsonb_agg(normalized_name order by normalized_name) from public.job_departments d where d.job_id=j.id and kind='team'),'[]'),
 'salary_ranges',coalesce((select jsonb_agg(jsonb_build_object('min',minimum_amount,'max',maximum_amount,'currency',currency,'period',period,'location',location_reference)) from public.job_salary_ranges s where s.job_id=j.id),'[]'))
 from public.jobs j left join public.job_roles r on r.id=j.normalized_role_id join public.job_categories c on c.id=j.job_category_id;
insert into public.job_effective_locations select job_id,row_number() over(partition by job_id order by id),original_location,city,state_or_region,country,country_code,location_type,normalization_status from public.job_locations;

-- Backfill validity/review without fabricating an actor or changing historical clocks.
update public.job_effective_values e set publication_errors=e.publication_errors||array_remove(array[case when j.normalization_status='invalid' then 'The normalized source record is invalid.' end,case when j.source_status='closed' then 'Closed jobs cannot be published.' end],null) from public.jobs j where j.id=e.job_id;
insert into public.job_review_issues(job_id,issue_key,severity,message,signature)
 select e.job_id,'publication-'||(x.ordinality-1),'blocking',x.message,encode(sha256(convert_to(x.message,'UTF8')),'hex') from public.job_effective_values e cross join lateral unnest(e.publication_errors) with ordinality x(message,ordinality);
insert into public.job_review_issues(job_id,issue_key,severity,message,signature)
 select job_id,'role','warning','No classified role. Review the title and taxonomy.',encode(sha256(convert_to(title_normalized,'UTF8')),'hex') from public.job_effective_values where normalized_role_id is null;
insert into public.job_review_issues(job_id,issue_key,severity,message,signature)
 select id,'normalization','warning',left((select string_agg(value,' ') from jsonb_array_elements_text(normalization_warnings)),2000),encode(sha256(convert_to(normalization_warnings::text,'UTF8')),'hex') from public.jobs where jsonb_array_length(normalization_warnings)>0;
update public.job_effective_values e set needs_review=exists(select 1 from public.job_review_issues i where i.job_id=e.job_id and i.status='open');
alter table public.jobs disable trigger guard_job_write;
update public.jobs j set effective_publication_valid=cardinality(e.publication_errors)=0 from public.job_effective_values e where e.job_id=j.id;
alter table public.jobs enable trigger guard_job_write;

create or replace function directapply_auth.guard_job_write() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid; op text:=coalesce(current_setting('directapply.job_operation',true),'');
begin
 if actor is null or not exists(select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified" and (not banned or ("banExpires" is not null and "banExpires"<=now())))then raise exception 'Administrator required' using errcode='42501';end if;
 if new.normalized_role_id is not null and not exists(select 1 from public.job_roles where id=new.normalized_role_id and category_id=new.job_category_id)then raise exception 'Role/category mismatch' using errcode='23514';end if;
 if tg_op='UPDATE' then
  if new.id is distinct from old.id or new.company_id is distinct from old.company_id or new.board_id is distinct from old.board_id or new.source_provider is distinct from old.source_provider or new.external_job_id is distinct from old.external_job_id or new.first_seen_at is distinct from old.first_seen_at or new.created_at is distinct from old.created_at then raise exception 'Job identity and discovery fields are immutable' using errcode='42501';end if;
  if op<>'admin' and (new.visibility_status is distinct from old.visibility_status or new.published_at is distinct from old.published_at or new.hidden_at is distinct from old.hidden_at or new.internal_notes is distinct from old.internal_notes or new.admin_blocked is distinct from old.admin_blocked or new.duplicate_suppressed is distinct from old.duplicate_suppressed or new.canonical_job_id is distinct from old.canonical_job_id)then raise exception 'Ingestion cannot change administrator fields' using errcode='42501';end if;
  if new.last_seen_at<old.last_seen_at or new.last_source_observed_at<old.last_source_observed_at then raise exception 'Observation cannot move backwards' using errcode='23514';end if;
  if new.source_updated_at<old.source_updated_at then raise exception 'Source update cannot move backwards' using errcode='23514';end if;
  if new.canonical_job_id is not null and not exists(select 1 from public.jobs j where j.id=new.canonical_job_id and j.company_id=new.company_id and j.canonical_job_id is null)then raise exception 'Canonical job must be a root in the same company' using errcode='23514';end if;
  if new.canonical_job_id is not null and exists(select 1 from public.jobs j where j.canonical_job_id=new.id)then raise exception 'Flatten canonical groups before changing the root' using errcode='23514';end if;
  new.admin_version:=old.admin_version+1;new.updated_at:=clock_timestamp();
 end if;return new;
end $$;

do $$declare tab text;begin foreach tab in array array['job_overrides','job_activity_logs','job_review_issues','job_effective_values','job_effective_locations']loop
 execute format('alter table public.%I enable row level security',tab);execute format('revoke all on public.%I from public',tab);
 if exists(select 1 from pg_roles where rolname='anon')then execute format('revoke all on public.%I from anon',tab);end if;
 if exists(select 1 from pg_roles where rolname='authenticated')then execute format('revoke all on public.%I from authenticated',tab);end if;
 execute format('grant select,insert on public.%I to directapply_server',tab);execute format('create policy management_read on public.%I for select to directapply_server using(true)',tab);execute format('create policy management_insert on public.%I for insert to directapply_server with check(true)',tab);
 if tab<>'job_activity_logs'then execute format('grant update on public.%I to directapply_server',tab);execute format('create policy management_update on public.%I for update to directapply_server using(true) with check(true)',tab);end if;
 if tab='job_effective_locations'then execute format('grant delete on public.%I to directapply_server',tab);execute format('create policy management_delete on public.%I for delete to directapply_server using(true)',tab);end if;
end loop;end $$;
insert into directapply_auth.schema_migrations values('job_management_v1');
