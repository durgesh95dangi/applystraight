-- Configuration only. No permanent or temporary job rows are stored in PostgreSQL.
create table public.job_categories (
 id text primary key check(id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
 name text not null check(length(btrim(name)) between 1 and 160), slug text not null unique,
 description text check(length(description)<=2000), is_enabled boolean not null default true,
 created_by uuid references directapply_auth."user"(id) on delete restrict,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(slug=id)
);
create table public.job_roles (
 id text primary key check(id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
 category_id text not null references public.job_categories(id) on delete restrict,
 role_family text not null check(length(btrim(role_family)) between 1 and 160),
 name text not null check(length(btrim(name)) between 1 and 160), slug text not null unique,
 description text check(length(description)<=2000), is_enabled boolean not null default true,
 created_by uuid references directapply_auth."user"(id) on delete restrict,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check(slug=id)
);
create index job_roles_category on public.job_roles(category_id,is_enabled);
create table public.normalization_rules (
 id text primary key check(id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
 category text not null check(category in ('title_alias','role','seniority','department_alias','team_alias','city_alias','country_alias','region_alias','employment','contract','workplace','remote_eligibility')),
 name text not null check(length(btrim(name)) between 1 and 160),
 match_type text not null check(match_type in ('exact','phrase','word','regex')),
 input_pattern text not null check(length(btrim(input_pattern)) between 1 and 200),
 normalized_output jsonb not null check(jsonb_typeof(normalized_output)='object' and octet_length(normalized_output::text)<=2048),
 priority integer not null check(priority between 0 and 10000), is_enabled boolean not null default true,
 description text check(length(description)<=2000),
 created_by uuid references directapply_auth."user"(id) on delete restrict,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index normalization_rule_pattern on public.normalization_rules(category,match_type,lower(input_pattern));
create index normalization_rule_order on public.normalization_rules(category,is_enabled,priority desc,id);
create table public.normalization_rule_versions (
 version integer primary key check(version>0),
 configuration_snapshot jsonb not null check(jsonb_typeof(configuration_snapshot)='object'),
 created_by uuid references directapply_auth."user"(id) on delete restrict,
 created_at timestamptz not null default now()
);
create function directapply_auth.guard_normalization_write() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid := nullif(current_setting('directapply.actor_id',true),'')::uuid;
begin
 if actor is null or not exists(select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified" and (not banned or ("banExpires" is not null and "banExpires"<=now()))) then
   raise exception 'An authenticated administrator is required' using errcode='42501';
 end if;
 if tg_op='UPDATE' then
   if new.id is distinct from old.id or new.created_at is distinct from old.created_at or new.created_by is distinct from old.created_by then
     raise exception 'Normalization identity fields are immutable' using errcode='42501';
   end if;
   new.updated_at:=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');
 elsif new.created_by is distinct from actor then
   raise exception 'Invalid normalization creator' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function directapply_auth.guard_normalization_write() from public;
-- Seeds run before the guarded triggers are installed by the runner.
do $$ declare tab text; begin
 foreach tab in array array['job_categories','job_roles','normalization_rules','normalization_rule_versions'] loop
   execute format('alter table public.%I enable row level security',tab);
   execute format('revoke all on public.%I from public',tab);
   if exists(select 1 from pg_roles where rolname='anon') then execute format('revoke all on public.%I from anon',tab); end if;
   if exists(select 1 from pg_roles where rolname='authenticated') then execute format('revoke all on public.%I from authenticated',tab); end if;
   execute format('grant select,insert on public.%I to directapply_server',tab);
   execute format('create policy normalization_select on public.%I for select to directapply_server using(true)',tab);
   execute format('create policy normalization_insert on public.%I for insert to directapply_server with check(true)',tab);
   if tab<>'normalization_rule_versions' then
     execute format('grant update on public.%I to directapply_server',tab);
     execute format('create policy normalization_update on public.%I for update to directapply_server using(true) with check(true)',tab);
   end if;
 end loop;
end $$;
insert into directapply_auth.schema_migrations values('normalization_v1');
