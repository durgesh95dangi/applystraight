-- Step 13 extends the original Step 7 taxonomy; stable text IDs are retained.
alter table public.job_categories drop constraint job_categories_check;
alter table public.job_roles drop constraint job_roles_check;
alter table public.job_categories add column display_order integer not null default 0;
create table public.role_families (
 id text primary key, category_id text not null references public.job_categories(id),
 name text not null, slug text not null unique, description text, is_enabled boolean not null default true,
 created_by uuid references directapply_auth."user"(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,category_id)
);
insert into public.role_families(id,category_id,name,slug)
select family_id,category_id,role_family,family_id from (
 select distinct category_id,role_family,case when role_family=min(role_family) over(partition by category_id) then category_id||'-family' else category_id||'-'||left(md5(role_family),10) end family_id from public.job_roles
) existing;
alter table public.job_roles add column family_id text;
alter table public.job_roles disable trigger normalization_write;
update public.job_roles r set family_id=f.id from public.role_families f where f.category_id=r.category_id and f.name=r.role_family;
alter table public.job_roles enable trigger normalization_write;
alter table public.job_roles add foreign key(family_id,category_id) references public.role_families(id,category_id);
alter table public.job_roles add column onboarding_enabled boolean not null default true;
alter table public.job_roles add column settings jsonb not null default '{"related_threshold":70}';
create table public.role_aliases (
 id text primary key, role_id text not null references public.job_roles(id), title text not null,
 normalized_title text not null, match_type text not null default 'normalized' check(match_type in ('exact','normalized','phrase')),
 context text not null default '', priority integer not null default 100 check(priority between 0 and 10000),
 is_enabled boolean not null default true, created_by uuid references directapply_auth."user"(id),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(role_id,normalized_title,match_type,context)
);
create index role_alias_lookup on public.role_aliases(normalized_title) where is_enabled;
create table public.role_relationships (
 id text primary key, role_id text not null references public.job_roles(id),related_role_id text not null references public.job_roles(id),
 weight integer not null default 100 check(weight between 0 and 100),is_enabled boolean not null default true, description text,
 created_by uuid references directapply_auth."user"(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(role_id,related_role_id),check(role_id<>related_role_id)
);
create table public.skill_categories (
 id text primary key,name text not null,slug text not null unique,description text,is_enabled boolean not null default true,
 created_by uuid references directapply_auth."user"(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table public.skills (
 id text primary key,name text not null,slug text not null unique,category_id text not null references public.skill_categories(id),
 description text,skill_type text not null default 'technical' check(skill_type in ('technical','method','tool','interpersonal','industry')),
 context text not null default '',is_enabled boolean not null default true,
 created_by uuid references directapply_auth."user"(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table public.skill_aliases (
 id text primary key,skill_id text not null references public.skills(id),name text not null,normalized_name text not null,
 context text not null default '',is_enabled boolean not null default true,
 created_by uuid references directapply_auth."user"(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(skill_id,normalized_name)
);
create index skill_alias_lookup on public.skill_aliases(normalized_name) where is_enabled;
create table public.role_skills (
 id text primary key,role_id text not null references public.job_roles(id),skill_id text not null references public.skills(id),
 indicator text not null default 'core' check(indicator in ('core','supporting','negative')),weight integer not null default 100 check(weight between 0 and 100),
 mandatory boolean not null default false,is_enabled boolean not null default true,
 created_by uuid references directapply_auth."user"(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(role_id,skill_id)
);
create table public.classification_rules (
 id text primary key,name text not null,description text,role_id text not null references public.job_roles(id),priority integer not null default 100 check(priority between 0 and 10000),
 conditions jsonb not null,actions jsonb not null,is_enabled boolean not null default true,version integer not null default 1,
 created_by uuid references directapply_auth."user"(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table public.classification_settings (
 id boolean primary key default true check(id),version integer not null default 1,matching_version integer not null default 1,
 configuration jsonb not null default '{"title_weight":70,"skill_weight":30,"assign_threshold":65,"review_threshold":75,"ambiguity_margin":8,"secondary_threshold":70,"batch_size":50,"max_attempts":3}',
 updated_at timestamptz not null default now()
);
insert into public.classification_settings(id) values(true);
create table public.job_classifications (
 job_id uuid primary key references public.jobs(id),fingerprint text not null default '',taxonomy_version integer not null,
 status text not null check(status in ('classified','review','unclassified','error','manual')),result jsonb not null,
 last_classified_at timestamptz not null default now()
);
create table public.job_role_mappings (
 job_id uuid references public.jobs(id),role_id text references public.job_roles(id),is_primary boolean not null,score numeric not null check(score between 0 and 100),
 method text not null,evidence jsonb not null,taxonomy_version integer not null,classified_at timestamptz not null default now(),primary key(job_id,role_id)
);
create unique index classification_primary on public.job_role_mappings(job_id) where is_primary;
create index classification_role_jobs on public.job_role_mappings(role_id,job_id);
create table public.job_skills (
 job_id uuid references public.jobs(id),skill_id text references public.skills(id),confidence numeric not null check(confidence between 0 and 100),
 requirement text not null,evidence jsonb not null,method text not null default 'dictionary',primary key(job_id,skill_id)
);
create index extracted_skill_jobs on public.job_skills(skill_id,job_id);
create table public.classification_overrides (
 job_id uuid primary key references public.jobs(id),role_ids text[] not null,skill_ids text[],reason text not null,
 actor_id uuid not null references directapply_auth."user"(id),updated_at timestamptz not null default now()
);
create table public.classification_logs (
 id uuid primary key default gen_random_uuid(),job_id uuid references public.jobs(id),actor_id uuid references directapply_auth."user"(id),
 event text not null,entity_id text,details jsonb not null default '{}',created_at timestamptz not null default now()
);
create function directapply_auth.guard_classification_override() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from unnest(new.role_ids) r(id) where not exists(select 1 from public.job_roles where id=r.id)) or exists(select 1 from unnest(new.skill_ids) s(id) where not exists(select 1 from public.skills where id=s.id)) then
  raise exception 'Unknown override taxonomy reference' using errcode='23503';
 end if;
 if cardinality(new.role_ids)>10 or cardinality(new.skill_ids)>200 or cardinality(new.role_ids)<>(select count(distinct id) from unnest(new.role_ids) r(id)) or cardinality(new.skill_ids)<>(select count(distinct id) from unnest(new.skill_ids) s(id)) then
  raise exception 'Invalid override associations' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function directapply_auth.guard_classification_override() from public;
create trigger classification_override_references before insert or update on public.classification_overrides for each row execute function directapply_auth.guard_classification_override();
create index classification_log_recent on public.classification_logs(created_at desc);
create index classification_log_entity on public.classification_logs(entity_id,created_at desc);
create index classification_log_role on public.classification_logs((details->'record'->>'role_id'),created_at desc);
create index classification_log_skill on public.classification_logs((details->'record'->>'skill_id'),created_at desc);
create table public.classification_tasks (
 job_id uuid primary key references public.jobs(id),generation integer not null default 1,queue_id uuid,
 enqueued_generation integer,status text not null default 'pending' check(status in ('pending','running','completed','failed')),
 attempts integer not null default 0,error_code text,requested_at timestamptz not null default now(),completed_at timestamptz
);
create index classification_task_pending on public.classification_tasks(requested_at) where status='pending';
create table public.classification_batches (
 id uuid primary key default gen_random_uuid(),scope jsonb not null,total integer not null,status text not null default 'pending',
 requested_by uuid not null references directapply_auth."user"(id),created_at timestamptz not null default now(),completed_at timestamptz
);
create unique index one_classification_batch on public.classification_batches((true)) where status='pending';
create table public.classification_batch_jobs (
 batch_id uuid references public.classification_batches(id),job_id uuid references public.jobs(id),status text not null default 'pending',primary key(batch_id,job_id)
);
create index classification_batch_job on public.classification_batch_jobs(job_id) where status='pending';
create function directapply_auth.enqueue_classification() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.classification_tasks(job_id) values(new.id) on conflict(job_id) do update set generation=classification_tasks.generation+1,status='pending',attempts=0,error_code=null,requested_at=clock_timestamp();
 return new;
end $$;
revoke all on function directapply_auth.enqueue_classification() from public;
create trigger classification_insert after insert on public.jobs for each row execute function directapply_auth.enqueue_classification();
create trigger classification_update after update of title_original,description_text,departments_hash on public.jobs for each row
 when(old.title_original is distinct from new.title_original or old.description_text is distinct from new.description_text or old.departments_hash is distinct from new.departments_hash)
 execute function directapply_auth.enqueue_classification();
create function directapply_auth.enqueue_classification_override() returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid := coalesce(new.job_id,old.job_id);
begin
 if coalesce(new.field_name,old.field_name) in ('title_normalized','normalized_role_id','description_html_sanitized','departments_normalized') then
  insert into public.classification_tasks(job_id) values(target) on conflict(job_id) do update set generation=classification_tasks.generation+1,status='pending',attempts=0,error_code=null,requested_at=clock_timestamp();
 end if;
 return coalesce(new,old);
end $$;
revoke all on function directapply_auth.enqueue_classification_override() from public;
create trigger classification_legacy_override after insert or update or delete on public.job_overrides for each row execute function directapply_auth.enqueue_classification_override();
select directapply_queue.create_queue('job-classification','{"policy":"standard","retryLimit":2,"retryDelay":10,"expireInSeconds":180}'::jsonb);
create function directapply_auth.classification_queue_state() returns table(id uuid,state text,start_after timestamptz,started_on timestamptz,completed_on timestamptz,expire_seconds integer)
language sql stable security definer set search_path='' as $$select id,state::text,start_after,started_on,completed_on,expire_seconds from directapply_queue.job where name='job-classification'$$;
revoke all on function directapply_auth.classification_queue_state() from public;
grant execute on function directapply_auth.classification_queue_state() to directapply_server,directapply_worker;
-- All new tables are backend only. Configuration changes use the existing actor guard.
do $$ declare tab text; begin
 foreach tab in array array['role_families','role_aliases','role_relationships','skill_categories','skills','skill_aliases','role_skills','classification_rules','classification_settings','job_classifications','job_role_mappings','job_skills','classification_overrides','classification_logs','classification_tasks','classification_batches','classification_batch_jobs'] loop
  execute format('alter table public.%I enable row level security',tab);
  execute format('revoke all on public.%I from public',tab);
  if exists(select 1 from pg_roles where rolname='anon') then execute format('revoke all on public.%I from anon',tab); end if;
  if exists(select 1 from pg_roles where rolname='authenticated') then execute format('revoke all on public.%I from authenticated',tab); end if;
  execute format('grant select,insert on public.%I to directapply_server,directapply_worker',tab);
  execute format('create policy intelligence_read on public.%I for select to directapply_server,directapply_worker using(true)',tab);
  execute format('create policy intelligence_insert on public.%I for insert to directapply_server,directapply_worker with check(true)',tab);
  if tab<>'classification_logs' then
   execute format('grant update,delete on public.%I to directapply_server,directapply_worker',tab);
   execute format('create policy intelligence_update on public.%I for update to directapply_server,directapply_worker using(true) with check(true)',tab);
   execute format('create policy intelligence_delete on public.%I for delete to directapply_server,directapply_worker using(true)',tab);
  end if;
  if tab in ('role_families','role_aliases','role_relationships','skill_categories','skills','skill_aliases','role_skills','classification_rules') then
   execute format('create trigger intelligence_write before insert or update on public.%I for each row execute function directapply_auth.guard_normalization_write()',tab);
  end if;
 end loop;
end $$;
grant delete on public.job_categories to directapply_server;
create policy intelligence_category_delete on public.job_categories for delete to directapply_server using(true);
revoke insert,update,delete on public.role_families,public.role_aliases,public.role_relationships,public.skill_categories,public.skills,public.skill_aliases,public.role_skills,public.classification_rules,public.classification_settings,public.classification_overrides from directapply_worker;
create index classification_status on public.job_classifications(status,last_classified_at);
insert into directapply_auth.schema_migrations values('job_intelligence_v1');
