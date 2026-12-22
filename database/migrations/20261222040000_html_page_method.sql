-- 22 Dec 2026: "HTML page (custom)" extraction method (provider html_page).
-- One method for careers pages that list jobs in their HTML (JobPosting
-- JSON-LD or CSS selectors). Each board keeps its settings in
-- company_boards.source_config, like json_api. Existing checks keep their rule
-- and gain the new case with OR (as 20261222010000 does); nothing is dropped.

do $migration$
declare rule record; prior text;
begin
  for rule in select * from (values
    ('public.company_boards'::regclass,'company_boards_provider_check',
     $c$provider = 'html_page'$c$),
    ('public.company_boards'::regclass,'company_boards_board_identifier_check',
     $c$provider = 'html_page' and board_identifier ~ '^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$'$c$),
    ('public.company_boards'::regclass,'company_boards_board_url_check',
     $c$provider = 'html_page' and length(board_url) <= 2048 and board_url ~ '^https://[a-z0-9.-]+\.[a-z][a-z0-9-]*[a-z0-9](/[^[:space:]]*)?$'$c$),
    ('public.company_boards'::regclass,'company_boards_check1',
     $c$provider = 'html_page' and api_url ~ '^https://[a-z0-9.-]+\.[a-z][a-z0-9-]*[a-z0-9](/[^[:space:]]*)?$' and length(api_url) <= 2048 and position(source_config->>'list_url' in api_url) = 1$c$),
    ('public.jobs'::regclass,'jobs_source_provider_check',
     $c$source_provider = 'html_page'$c$),
    ('public.sync_runs'::regclass,'sync_runs_provider_check',
     $c$provider = 'html_page'$c$)
  ) as rules(tbl,name,condition) loop
    select pg_get_expr(conbin,conrelid) into strict prior
      from pg_constraint where conrelid=rule.tbl and conname=rule.name;
    -- Re-running is harmless: a check that already allows html_page is left alone.
    continue when prior like '%html_page%';
    execute format('alter table %s drop constraint %I',rule.tbl,rule.name);
    execute format('alter table %s add constraint %I check ((%s) or (%s))',rule.tbl,rule.name,prior,rule.condition);
  end loop;
end $migration$;

-- Only custom boards (json_api, html_page) have settings, and theirs must name a list URL.
alter table public.company_boards drop constraint if exists company_boards_source_config_check;
alter table public.company_boards add constraint company_boards_source_config_check check (
  (provider in ('json_api', 'html_page')
    and jsonb_typeof(source_config) = 'object'
    and jsonb_typeof(source_config->'list_url') = 'string'
    and pg_column_size(source_config) <= 16384)
  or (provider not in ('json_api', 'html_page') and source_config is null)
);

insert into directapply_auth.schema_migrations values ('html_page_method_v1') on conflict do nothing;
