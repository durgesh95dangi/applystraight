-- One company registry, independent of future ATS boards and job records.
create extension if not exists pg_trgm;
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 200),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  website_url text not null check (length(website_url) <= 2048 and website_url ~ '^https?://[^[:space:]]+$'),
  website_domain text generated always as (regexp_replace(lower(substring(website_url from '^https?://([^/:?#]+)')), '^www\.', '')) stored,
  constraint companies_website_domain_key unique (website_domain),
  careers_url text check (careers_url is null or (length(careers_url) <= 2048 and careers_url ~ '^https?://[^[:space:]]+$')),
  logo_url text check (logo_url is null or (length(logo_url) <= 2048 and logo_url ~ '^https?://[^[:space:]]+$')),
  description text check (length(description) <= 10000),
  industry text check (length(industry) <= 120),
  company_size text check (company_size in ('1-10','11-50','51-200','201-500','501-1000','1001-5000','5001-10000','10001+')),
  headquarters_city text check (length(headquarters_city) <= 120),
  headquarters_country text check (length(headquarters_country) <= 100),
  linkedin_url text check (linkedin_url is null or (length(linkedin_url) <= 2048 and linkedin_url ~ '^https?://[^[:space:]]+$')),
  status text not null default 'active' check (status in ('active','inactive')),
  internal_notes text check (length(internal_notes) <= 10000),
  created_by uuid not null references directapply_auth."user"(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  check (website_domain is not null and website_domain <> '' and website_domain !~ '@'),
  check (updated_at >= created_at)
);
create index companies_name_order on public.companies (lower(name), id);
create index companies_created_order on public.companies (created_at desc, id);
create index companies_updated_order on public.companies (updated_at desc, id);
create index companies_status_filter on public.companies (status, created_at desc);
create index companies_industry_filter on public.companies (lower(industry));
create index companies_country_filter on public.companies (lower(headquarters_country));
create index companies_careers_filter on public.companies (id) where careers_url is not null;
-- Respect an existing installation of pg_trgm in a non-public schema.
do $$ declare extension_schema text; begin
  select n.nspname into extension_schema from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='pg_trgm';
  execute format('create index companies_search on public.companies using gin (name %1$I.gin_trgm_ops, website_domain %1$I.gin_trgm_ops, industry %1$I.gin_trgm_ops)', extension_schema);
end $$;

alter table public.companies enable row level security;
revoke all on public.companies from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname='anon') then revoke all on public.companies from anon; end if;
  if exists (select 1 from pg_roles where rolname='authenticated') then revoke all on public.companies from authenticated; end if;
end $$;
grant select, insert, update on public.companies to directapply_server;
create policy companies_server_select on public.companies for select to directapply_server using (true);
create policy companies_server_insert on public.companies for insert to directapply_server with check (true);
create policy companies_server_update on public.companies for update to directapply_server using (true) with check (true);

create function directapply_auth.company_before_write() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid := nullif(current_setting('directapply.actor_id',true),'')::uuid;
begin
  if actor is null or not exists (
    select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified"
      and (not banned or ("banExpires" is not null and "banExpires" <= now()))
  ) then raise exception 'An authenticated administrator is required' using errcode='42501'; end if;
  if tg_op='INSERT' then
    if new.created_by <> actor then raise exception 'Invalid company creator' using errcode='42501'; end if;
  else
    if new.id is distinct from old.id or new.created_by is distinct from old.created_by
       or new.created_at is distinct from old.created_at or new.slug is distinct from old.slug then
      raise exception 'Company identity and creation fields are immutable' using errcode='42501';
    end if;
    new.updated_at := greatest(clock_timestamp(),old.updated_at + interval '1 microsecond');
    new.version := old.version + 1;
  end if;
  return new;
end $$;
revoke all on function directapply_auth.company_before_write() from public;
create trigger company_before_write before insert or update on public.companies for each row execute function directapply_auth.company_before_write();

create function directapply_auth.audit_company_write() returns trigger
language plpgsql security definer set search_path='' as $$
declare event_name text;
begin
  if tg_op='INSERT' then event_name := 'company.created';
  elsif new.status is distinct from old.status then event_name := case when new.status='active' then 'company.activated' else 'company.deactivated' end;
  else event_name := 'company.updated'; end if;
  insert into directapply_auth.security_audit_log(event,outcome,actor_id,target_id)
    values(event_name,'success',nullif(current_setting('directapply.actor_id',true),'')::uuid,new.id);
  return new;
end $$;
revoke all on function directapply_auth.audit_company_write() from public;
create trigger company_audit_write after insert or update on public.companies for each row execute function directapply_auth.audit_company_write();
insert into directapply_auth.schema_migrations values ('companies_v1');
