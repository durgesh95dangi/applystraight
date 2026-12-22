-- 22 Dec 2026: "JSON API (custom)" extraction method (provider json_api).
-- One method for any careers page backed by an open JSON API. Each board keeps
-- its list URL, paging and field map in company_boards.source_config.
-- Capgemini's country boards move onto it in place (same board ids, company
-- links and history). Existing checks keep their old rule and gain the new case
-- with OR (as 20261214020000 does); the old capgemini branches stay, nothing is dropped.

alter table public.company_boards add column if not exists source_config jsonb;

do $migration$
declare rule record; prior text;
begin
  for rule in select * from (values
    ('public.company_boards'::regclass,'company_boards_provider_check',
     $c$provider = 'json_api'$c$),
    ('public.company_boards'::regclass,'company_boards_board_identifier_check',
     $c$provider = 'json_api' and board_identifier ~ '^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$'$c$),
    ('public.company_boards'::regclass,'company_boards_board_url_check',
     $c$provider = 'json_api' and length(board_url) <= 2048 and board_url ~ '^https://[a-z0-9.-]+\.[a-z][a-z0-9-]*[a-z0-9](/[^[:space:]]*)?$'$c$),
    ('public.company_boards'::regclass,'company_boards_check1',
     $c$provider = 'json_api' and api_url = source_config->>'list_url' and length(api_url) <= 2048 and api_url ~ '^https://[a-z0-9.-]+\.[a-z][a-z0-9-]*[a-z0-9](/[^[:space:]]*)?$'$c$),
    ('public.jobs'::regclass,'jobs_source_provider_check',
     $c$source_provider = 'json_api'$c$),
    ('public.sync_runs'::regclass,'sync_runs_provider_check',
     $c$provider = 'json_api'$c$)
  ) as rules(tbl,name,condition) loop
    select pg_get_expr(conbin,conrelid) into strict prior
      from pg_constraint where conrelid=rule.tbl and conname=rule.name;
    -- Re-running is harmless: a check that already allows json_api is left alone.
    continue when prior like '%json_api%';
    execute format('alter table %s drop constraint %I',rule.tbl,rule.name);
    execute format('alter table %s add constraint %I check ((%s) or (%s))',rule.tbl,rule.name,prior,rule.condition);
  end loop;
end $migration$;

-- Only json_api boards have settings, and theirs must name a list URL.
alter table public.company_boards drop constraint if exists company_boards_source_config_check;
alter table public.company_boards add constraint company_boards_source_config_check check (
  (provider = 'json_api'
    and jsonb_typeof(source_config) = 'object'
    and jsonb_typeof(source_config->'list_url') = 'string'
    and pg_column_size(source_config) <= 16384)
  or (provider <> 'json_api' and source_config is null)
);

-- Move Capgemini country boards (provider capgemini, id like in-en) to json_api
-- with the Capgemini preset (src/shared/json-api.ts capgeminiPreset). The
-- settings are equivalent, so the verified connection status is kept. Guard
-- triggers (admin actor, immutable job identity) are paused for this
-- maintenance update only, as earlier migrations do, and restored at once.
create temporary table json_api_moved on commit drop as
  select id, lower(board_identifier) country
    from public.company_boards where provider = 'capgemini';

alter table public.company_boards disable trigger user;
update public.company_boards b set
  provider = 'json_api',
  board_identifier = 'capgemini-' || m.country,
  source_config = jsonb_build_object(
    'list_url', 'https://cg-jobstream-api.azurewebsites.net/api/job-search?country_code=' || m.country,
    'board_url', b.board_url,
    'pagination', jsonb_build_object('type','page','page_param','page','size_param','size','first_page',1,'page_size',100,'max_pages',41),
    'records_path', 'data',
    'total_path', 'count',
    'fields', jsonb_build_object('id','id','title','title','location','location','description_html','description','url','wp_url','apply_url','apply_job_url','employment_type','contract_type'),
    'exclude', jsonb_build_array(
      jsonb_build_object('path','deleted_at','op','present'),
      jsonb_build_object('path','wp_deleted_at','op','present'),
      jsonb_build_object('path','status','op','not_equals','value','1')),
    'detail_hosts', jsonb_build_array('www.capgemini.com','careers.capgemini.com')),
  api_url = 'https://cg-jobstream-api.azurewebsites.net/api/job-search?country_code=' || m.country,
  updated_at = greatest(clock_timestamp(), b.updated_at + interval '1 microsecond'),
  version = b.version + 1
from json_api_moved m where b.id = m.id;
alter table public.company_boards enable trigger user;

-- Keep every provider-tagged row of the moved boards consistent.
alter table public.jobs disable trigger user;
update public.jobs set source_provider = 'json_api'
  where board_id in (select id from json_api_moved) and source_provider = 'capgemini';
alter table public.jobs enable trigger user;
update directapply_auth.job_source_payloads p set source_provider = 'json_api'
  from public.jobs j
  where j.id = p.job_id and j.board_id in (select id from json_api_moved) and p.source_provider = 'capgemini';
update public.job_ingestion_runs set source_provider = 'json_api'
  where board_id in (select id from json_api_moved) and source_provider = 'capgemini';
update public.sync_runs set provider = 'json_api'
  where board_id in (select id from json_api_moved) and provider = 'capgemini';

insert into directapply_auth.security_audit_log(event, outcome, actor_id, target_id, actor_type)
  select 'ats.board_updated', 'success', null, id, 'system' from json_api_moved;

insert into directapply_auth.schema_migrations values ('json_api_method_v1') on conflict do nothing;
