create table public.company_boards (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete restrict,
 board_name text not null check(length(btrim(board_name)) between 1 and 200),
 provider text not null check(provider in ('greenhouse','lever','ashby')),
 board_identifier text not null check(board_identifier ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$'),
 api_region text not null default 'global' check(api_region='global' or (api_region='eu' and provider='lever')),
 board_url text not null check(length(board_url)<=2048 and board_url ~ '^https://(boards\.greenhouse\.io|job-boards\.greenhouse\.io|jobs\.lever\.co|jobs\.eu\.lever\.co|jobs\.ashbyhq\.com)/[^[:space:]]+$'),
 api_url text not null check(api_url = case provider when 'greenhouse' then 'https://boards-api.greenhouse.io/v1/boards/'||board_identifier||'/jobs' when 'lever' then 'https://'||(case when api_region='eu' then 'api.eu.lever.co' else 'api.lever.co' end)||'/v0/postings/'||board_identifier||'?mode=json' else 'https://api.ashbyhq.com/posting-api/job-board/'||board_identifier end),
 is_enabled boolean not null default true,
 connection_status text not null default 'untested' check(connection_status in ('untested','connected','failed')),
 last_tested_at timestamptz,
 last_successful_test_at timestamptz,
 last_error_code text check(length(last_error_code)<=80),
 last_error_message text check(length(last_error_message)<=300),
 last_test_job_count integer check(last_test_job_count>=0),
 last_http_status integer check(last_http_status between 100 and 599),
 last_response_time_ms integer check(last_response_time_ms>=0),
 created_by uuid not null references directapply_auth."user"(id) on delete restrict,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 version integer not null default 1 check(version>0),
 check(updated_at>=created_at),
 check(connection_status<>'connected' or (last_successful_test_at is not null and last_tested_at is not null and last_test_job_count is not null and last_error_code is null)),
 check(connection_status<>'failed' or (last_tested_at is not null and last_error_code is not null))
);
create unique index company_boards_identity_key on public.company_boards(provider,api_region,lower(board_identifier));
create index company_boards_company on public.company_boards(company_id,created_at desc,id);
create index company_boards_updated on public.company_boards(updated_at desc,id);
create index company_boards_filter on public.company_boards(provider,connection_status,is_enabled);
do $$ declare extension_schema text; begin
 select n.nspname into extension_schema from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='pg_trgm';
 execute format('create index company_boards_search on public.company_boards using gin (board_identifier %1$I.gin_trgm_ops)',extension_schema);
end $$;
alter table public.company_boards enable row level security;
revoke all on public.company_boards from public;
do $$ begin
 if exists(select 1 from pg_roles where rolname='anon') then revoke all on public.company_boards from anon; end if;
 if exists(select 1 from pg_roles where rolname='authenticated') then revoke all on public.company_boards from authenticated; end if;
end $$;
grant select,insert,update on public.company_boards to directapply_server;
create policy company_boards_server_select on public.company_boards for select to directapply_server using(true);
create policy company_boards_server_insert on public.company_boards for insert to directapply_server with check(true);
create policy company_boards_server_update on public.company_boards for update to directapply_server using(true) with check(true);
create function directapply_auth.board_before_write() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid;
begin
 if actor is null or not exists(select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified" and (not banned or ("banExpires" is not null and "banExpires"<=now()))) then raise exception 'An authenticated administrator is required' using errcode='42501'; end if;
 if tg_op='INSERT' then
   if new.created_by<>actor then raise exception 'Invalid board creator' using errcode='42501'; end if;
 else
   if new.id is distinct from old.id or new.company_id is distinct from old.company_id or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then raise exception 'Board identity and creation fields are immutable' using errcode='42501'; end if;
   if new.provider is distinct from old.provider or new.api_region is distinct from old.api_region or new.board_identifier is distinct from old.board_identifier then
     new.connection_status:='untested';new.last_tested_at:=null;new.last_successful_test_at:=null;new.last_error_code:=null;new.last_error_message:=null;new.last_test_job_count:=null;new.last_http_status:=null;new.last_response_time_ms:=null;
   end if;
   new.updated_at:=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');new.version:=old.version+1;
 end if;
 return new;
end $$;
revoke all on function directapply_auth.board_before_write() from public;
create trigger board_before_write before insert or update on public.company_boards for each row execute function directapply_auth.board_before_write();
create function directapply_auth.audit_board_write() returns trigger language plpgsql security definer set search_path='' as $$
declare event_name text;
begin
 if tg_op='INSERT' then event_name:='ats.board_created';
 elsif new.provider is distinct from old.provider or new.api_region is distinct from old.api_region or new.board_identifier is distinct from old.board_identifier or new.board_name is distinct from old.board_name or new.board_url is distinct from old.board_url then event_name:='ats.board_updated';
 elsif new.is_enabled is distinct from old.is_enabled then event_name:=case when new.is_enabled then 'ats.board_enabled' else 'ats.board_disabled' end;
 elsif new.last_tested_at is distinct from old.last_tested_at then event_name:='ats.connection_test';
 else event_name:='ats.board_updated'; end if;
 insert into directapply_auth.security_audit_log(event,outcome,actor_id,target_id) values(event_name,case when event_name='ats.connection_test' and new.connection_status='failed' then 'failure' else 'success' end,nullif(current_setting('directapply.actor_id',true),'')::uuid,new.id);
 return new;
end $$;
revoke all on function directapply_auth.audit_board_write() from public;
create trigger board_audit_write after insert or update on public.company_boards for each row execute function directapply_auth.audit_board_write();
insert into directapply_auth.schema_migrations values('company_boards_v1');
