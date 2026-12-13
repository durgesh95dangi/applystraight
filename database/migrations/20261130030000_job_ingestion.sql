-- Relational job storage, manual ingestion leases and private latest payloads.
create unique index company_board_relationship on public.company_boards(id,company_id,provider);
create table public.job_ingestion_runs (
 id uuid primary key default gen_random_uuid(),
 company_id uuid references public.companies(id) on delete restrict,
 board_id uuid,source_provider text,
 foreign key(board_id,company_id,source_provider) references public.company_boards(id,company_id,provider) on delete restrict,
 triggered_by uuid not null references directapply_auth."user"(id) on delete restrict,
 trigger_type text not null default 'manual' check(trigger_type='manual'),
 status text not null check(status in ('pending','running','completed','partial','failed')),
 started_at timestamptz not null default clock_timestamp(),completed_at timestamptz,duration_ms integer check(duration_ms>=0),
 source_records_received integer check(source_records_received>=0),extracted_records integer not null default 0 check(extracted_records>=0),normalized_records integer not null default 0 check(normalized_records>=0),
 new_jobs integer not null default 0 check(new_jobs>=0),updated_jobs integer not null default 0 check(updated_jobs>=0),normalization_only_updates integer not null default 0 check(normalization_only_updates>=0),unchanged_jobs integer not null default 0 check(unchanged_jobs>=0),skipped_jobs integer not null default 0 check(skipped_jobs>=0),failed_jobs integer not null default 0 check(failed_jobs>=0),duplicate_source_records integer not null default 0 check(duplicate_source_records>=0),potential_duplicate_candidates integer not null default 0 check(potential_duplicate_candidates>=0),
 normalization_version text,snapshot_complete boolean not null default false,error_code text check(length(error_code)<=80),error_message text check(length(error_message)<=300),warnings jsonb not null default '[]' check(jsonb_typeof(warnings)='array' and octet_length(warnings::text)<=12000),
 lease_token uuid not null default gen_random_uuid(),lease_expires_at timestamptz not null default clock_timestamp()+interval '2 minutes',created_at timestamptz not null default now(),
 check(completed_at is null or completed_at>=started_at)
);
create unique index ingestion_one_board on public.job_ingestion_runs(board_id) where status in ('pending','running');
create index ingestion_company_history on public.job_ingestion_runs(company_id,started_at desc,id);
create index ingestion_recent on public.job_ingestion_runs(started_at desc,id);
create index ingestion_lease on public.job_ingestion_runs(lease_expires_at) where status in ('pending','running');
create table public.jobs (
 id uuid primary key default gen_random_uuid(),company_id uuid not null references public.companies(id) on delete restrict,board_id uuid,
 source_provider text not null check(source_provider in ('greenhouse','lever','ashby','manual')),external_job_id text,source_internal_job_id text,requisition_id text,
 foreign key(board_id,company_id,source_provider) references public.company_boards(id,company_id,provider) on delete restrict,
 unique(board_id,external_job_id),
 check((source_provider='manual' and board_id is null and external_job_id is null) or (source_provider<>'manual' and board_id is not null and external_job_id is not null and length(btrim(external_job_id)) between 1 and 200)),
 title_original text not null check(length(btrim(title_original)) between 1 and 2000),title_normalized text not null check(length(btrim(title_normalized)) between 1 and 2000),
 normalized_role_id text references public.job_roles(id) on delete restrict,job_category_id text not null references public.job_categories(id) on delete restrict,role_family text,seniority_level text not null check(seniority_level in ('internship','entry','junior','mid','senior','lead','staff','principal','manager','director','executive','unknown')),
 location_raw text,description_html_sanitized text,description_text text,
 workplace_type text not null check(workplace_type in ('remote','hybrid','onsite','unknown')),remote_eligibility text not null check(remote_eligibility in ('worldwide','country_restricted','region_restricted','location_restricted','unknown')),remote_eligible_countries text[] not null default '{}',remote_eligible_regions text[] not null default '{}',
 employment_type_original text,employment_type text not null check(employment_type in ('full_time','part_time','contract','temporary','internship','apprenticeship','freelance','volunteer','unknown')),contract_type text not null check(contract_type in ('permanent','fixed_term','independent','unknown')),working_hours_type text not null check(working_hours_type in ('full_time','part_time','unknown')),
 salary_original text,salary_min numeric(20,4) check(salary_min>=0),salary_max numeric(20,4) check(salary_max>=0),salary_currency text check(salary_currency ~ '^[A-Z]{3}$'),salary_period text not null check(salary_period in ('hourly','daily','weekly','monthly','annual','unknown')),check(salary_min is null or salary_max is null or salary_min<=salary_max),
 source_job_url text check(source_job_url is null or source_job_url ~ '^https?://[^[:space:]]+$'),apply_url text check(apply_url is null or apply_url ~ '^https?://[^[:space:]]+$'),
 source_status text not null default 'active' check(source_status in ('active','closed','unknown')),source_published_at timestamptz,source_updated_at timestamptz,
 first_seen_at timestamptz not null default clock_timestamp(),last_seen_at timestamptz not null,last_source_observed_at timestamptz not null,last_content_change_at timestamptz not null default clock_timestamp(),closed_at timestamptz,
 visibility_status text not null default 'draft' check(visibility_status in ('draft','published','hidden')),published_at timestamptz,hidden_at timestamptz,
 normalization_version text not null,normalization_status text not null check(normalization_status in ('normalized','needs_review','invalid')),normalization_warnings jsonb not null,matched_rule_ids text[] not null,field_provenance jsonb not null,missing_fields text[] not null,invalid_fields text[] not null,data_quality_score integer not null check(data_quality_score between 0 and 100),
 source_content_hash text not null check(source_content_hash ~ '^[0-9a-f]{64}$'),normalized_content_hash text not null check(normalized_content_hash ~ '^[0-9a-f]{64}$'),locations_hash text not null,departments_hash text not null,salary_hash text not null,
 last_ingestion_run_id uuid not null references public.job_ingestion_runs(id) on delete restrict,
 is_customer_eligible boolean generated always as(source_status='active' and visibility_status='published' and apply_url is not null and normalization_status='normalized') stored,
 search_document tsvector generated always as(to_tsvector('simple',coalesce(title_normalized,'')||' '||coalesce(description_text,''))) stored,
 created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),check(last_seen_at>=first_seen_at)
);
create index jobs_company_seen on public.jobs(company_id,last_seen_at desc,id);
create index jobs_company_discovered on public.jobs(company_id,first_seen_at desc,id);
create index jobs_discovered on public.jobs(first_seen_at desc,id);
create index jobs_seen on public.jobs(last_seen_at desc,id);
create index jobs_board on public.jobs(board_id);
create index jobs_provider_status on public.jobs(source_provider,source_status,visibility_status);
create index jobs_role_category on public.jobs(normalized_role_id,job_category_id);
create index jobs_matching on public.jobs(workplace_type,employment_type,seniority_level) where source_status='active';
create index jobs_published_source on public.jobs(source_published_at desc) where is_customer_eligible;
create index jobs_search on public.jobs using gin(search_document);
create index jobs_title_search on public.jobs using gin(to_tsvector('simple',title_normalized));
create index jobs_company_apply on public.jobs(company_id,apply_url) where apply_url is not null;
create index jobs_company_requisition on public.jobs(company_id,requisition_id) where requisition_id is not null;
create index jobs_company_title on public.jobs(company_id,lower(title_normalized));
create table public.job_locations (
 id uuid primary key default gen_random_uuid(),job_id uuid not null references public.jobs(id) on delete restrict,
 original_location text not null,city text,state_or_region text,country text,country_code text check(country_code ~ '^[A-Z]{2}$'),location_type text not null check(location_type in ('city','country','region','remote','unknown')),normalization_status text not null check(normalization_status in ('normalized','needs_review')),normalized_location_key text not null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(job_id,normalized_location_key)
);
create index job_locations_country_city on public.job_locations(country_code,lower(city),job_id);
create index job_locations_region on public.job_locations(state_or_region,job_id);
create table public.job_departments (
 id uuid primary key default gen_random_uuid(),job_id uuid not null references public.jobs(id) on delete restrict,kind text not null check(kind in ('department','team')),original_names text[] not null,normalized_name text not null,unique(job_id,kind,normalized_name)
);
create table public.job_salary_ranges (
 id uuid primary key default gen_random_uuid(),job_id uuid not null references public.jobs(id) on delete restrict,
 minimum_amount numeric(20,4) check(minimum_amount>=0),maximum_amount numeric(20,4) check(maximum_amount>=0),currency text check(currency ~ '^[A-Z]{3}$'),period text not null check(period in ('hourly','daily','weekly','monthly','annual','unknown')),location_reference text,compensation_type text not null default 'base' check(compensation_type='base'),original_value text,
 check(minimum_amount is null or maximum_amount is null or minimum_amount<=maximum_amount)
);
create index job_salary_job on public.job_salary_ranges(job_id);
create table directapply_auth.job_source_payloads (
 job_id uuid primary key references public.jobs(id) on delete restrict,source_provider text not null,
 raw_source_data jsonb,source_metadata jsonb,accepted_input jsonb not null,payload_hash text not null,source_content_hash text not null,source_updated_at timestamptz,captured_at timestamptz not null,updated_at timestamptz not null default clock_timestamp(),
 check(octet_length(coalesce(raw_source_data::text,''))+octet_length(accepted_input::text)<=2097152)
);
create table public.job_duplicate_candidates (
 id uuid primary key default gen_random_uuid(),job_id uuid not null references public.jobs(id) on delete restrict,candidate_job_id uuid not null references public.jobs(id) on delete restrict,
 match_score integer not null check(match_score between 0 and 100),matched_signals text[] not null,detection_rule_version text not null,review_status text not null default 'pending' check(review_status in ('pending','confirmed','dismissed')),detected_at timestamptz not null default now(),reviewed_at timestamptz,reviewed_by uuid references directapply_auth."user"(id) on delete restrict,
 check(job_id<candidate_job_id),unique(job_id,candidate_job_id)
);
create index duplicate_review_status on public.job_duplicate_candidates(review_status,detected_at desc);
create function directapply_auth.guard_job_write() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid;
begin
 if actor is null or not exists(select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified" and (not banned or ("banExpires" is not null and "banExpires"<=now()))) then raise exception 'Administrator required' using errcode='42501';end if;
 if new.normalized_role_id is not null and not exists(select 1 from public.job_roles where id=new.normalized_role_id and category_id=new.job_category_id) then raise exception 'Role and category mismatch' using errcode='23514';end if;
 if tg_op='UPDATE' then
   if new.id is distinct from old.id or new.company_id is distinct from old.company_id or new.board_id is distinct from old.board_id or new.source_provider is distinct from old.source_provider or new.external_job_id is distinct from old.external_job_id or new.first_seen_at is distinct from old.first_seen_at or new.created_at is distinct from old.created_at then raise exception 'Job identity and discovery fields are immutable' using errcode='42501';end if;
   if new.visibility_status is distinct from old.visibility_status or new.published_at is distinct from old.published_at or new.hidden_at is distinct from old.hidden_at then raise exception 'Ingestion cannot change platform visibility' using errcode='42501';end if;
   if new.last_seen_at<old.last_seen_at then raise exception 'Observation cannot move backwards' using errcode='23514';end if;
   new.updated_at:=clock_timestamp();
 end if;
 return new;
end $$;
revoke all on function directapply_auth.guard_job_write() from public;
create trigger guard_job_write before insert or update on public.jobs for each row execute function directapply_auth.guard_job_write();
do $$ declare tab text;begin
 foreach tab in array array['jobs','job_locations','job_departments','job_salary_ranges','job_ingestion_runs','job_duplicate_candidates'] loop
  execute format('alter table public.%I enable row level security',tab);execute format('revoke all on public.%I from public',tab);
  if exists(select 1 from pg_roles where rolname='anon')then execute format('revoke all on public.%I from anon',tab);end if;
  if exists(select 1 from pg_roles where rolname='authenticated')then execute format('revoke all on public.%I from authenticated',tab);end if;
  execute format('grant select,insert,update on public.%I to directapply_server',tab);
  execute format('create policy job_server_select on public.%I for select to directapply_server using(true)',tab);
  execute format('create policy job_server_insert on public.%I for insert to directapply_server with check(true)',tab);
  execute format('create policy job_server_update on public.%I for update to directapply_server using(true) with check(true)',tab);
  if tab in ('job_locations','job_departments','job_salary_ranges')then execute format('grant delete on public.%I to directapply_server',tab);execute format('create policy job_server_delete on public.%I for delete to directapply_server using(true)',tab);end if;
 end loop;
end $$;
alter table directapply_auth.job_source_payloads enable row level security;
revoke all on directapply_auth.job_source_payloads from public;
grant select,insert,update on directapply_auth.job_source_payloads to directapply_server;
create policy payload_backend on directapply_auth.job_source_payloads to directapply_server using(true) with check(true);
insert into directapply_auth.schema_migrations values('job_ingestion_v1');
