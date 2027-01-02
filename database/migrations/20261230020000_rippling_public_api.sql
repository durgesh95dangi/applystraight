-- 30 Dec 2026: Rippling boards are read from Rippling's public API host
-- (api.rippling.com/platform/api/ats). The old address on ats.rippling.com
-- answers servers with a Cloudflare challenge (HTTP 403).
-- The API URL check keeps its old rule and gains the new address with OR, so
-- the previous release keeps working until the new one is live.
do $migration$
declare prior text;
begin
  select pg_get_expr(conbin,conrelid) into strict prior
    from pg_constraint
    where conrelid='public.company_boards'::regclass and conname='company_boards_check1';
  if prior not like '%api.rippling.com%' then
    alter table public.company_boards drop constraint company_boards_check1;
    execute format('alter table public.company_boards add constraint company_boards_check1 check ((%s) or (%s))',
      prior,
      $c$provider = 'rippling' and api_url = 'https://api.rippling.com/platform/api/ats/v2/board/'||board_identifier||'/jobs'$c$);
  end if;
end $migration$;

-- Point saved boards at the new address. Same boards, ids and history. Guard
-- triggers (admin actor) are paused for this update only, as in 20261222010000.
create temporary table rippling_moved on commit drop as
  select id from public.company_boards
    where provider = 'rippling' and api_url like 'https://ats.rippling.com/%';

alter table public.company_boards disable trigger user;
update public.company_boards b set
  api_url = 'https://api.rippling.com/platform/api/ats/v2/board/'||b.board_identifier||'/jobs',
  updated_at = greatest(clock_timestamp(), b.updated_at + interval '1 microsecond'),
  version = b.version + 1
from rippling_moved m where b.id = m.id;
alter table public.company_boards enable trigger user;

insert into directapply_auth.security_audit_log(event, outcome, actor_id, target_id, actor_type)
  select 'ats.board_updated', 'success', null, id, 'system' from rippling_moved;

insert into directapply_auth.schema_migrations values ('rippling_public_api_v1') on conflict do nothing;
