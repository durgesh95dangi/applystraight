-- 22 Dec 2026: one board status with four values (Durga's model):
--   not_verified  added, its connection test never passed
--   verified      test passed, no real fetch has happened yet
--   connected     the latest fetch worked (the lasting state)
--   disconnected  the latest fetch failed, or a test failed after the board worked
-- The status is derived, not stored on company_boards: that table keeps the
-- latest connection test (connection_status untested|connected|failed), and
-- sync_board_settings keeps the latest fetch times, which the sync worker
-- updates on every attempt. The worker may not write company_boards (row
-- policy), and writing there on each fetch would bump the board version and
-- add an audit entry per fetch. No rows are deleted.

-- Latest fetch that worked (completed, or partial: some jobs were read).
-- last_success_at stays as it was: it means a complete snapshot and drives
-- scheduling and overdue checks.
alter table public.sync_board_settings add column if not exists last_fetch_ok_at timestamptz;
update public.sync_board_settings s set last_fetch_ok_at = r.at
from (
  select board_id, max(coalesce(completed_at, started_at, scheduled_at)) at
  from public.sync_runs where status in ('completed', 'partial') group by board_id
) r
where r.board_id = s.board_id and s.last_fetch_ok_at is null;

create or replace function public.board_status(
  connection_status text,
  last_tested_at timestamptz,
  last_successful_test_at timestamptz,
  last_fetch_ok_at timestamptz,
  last_failed_at timestamptz
) returns text language sql immutable parallel safe set search_path = '' as $$
  select case
    -- Never tested, or provider/identifier changed since (the test fields reset).
    when last_tested_at is null then 'not_verified'
    -- A fetch newer than the last test decides.
    when greatest(last_fetch_ok_at, last_failed_at) > last_tested_at then
      case when last_fetch_ok_at >= coalesce(last_failed_at, '-infinity') then 'connected' else 'disconnected' end
    when connection_status = 'connected' then
      case when last_fetch_ok_at >= coalesce(last_failed_at, '-infinity') then 'connected' else 'verified' end
    -- A failed test disconnects only a board that once passed or fetched.
    when connection_status = 'failed' and (last_successful_test_at is not null or last_fetch_ok_at is not null) then 'disconnected'
    else 'not_verified'
  end
$$;
revoke all on function public.board_status(text, timestamptz, timestamptz, timestamptz, timestamptz) from public;
grant execute on function public.board_status(text, timestamptz, timestamptz, timestamptz, timestamptz) to directapply_server, directapply_worker;

-- Changing a board's provider, region or identifier makes it a new source: the
-- test fields were already reset; now its fetch outcome is reset too, so it is
-- "not verified" until tested again. Same function as before plus that update.
create or replace function directapply_auth.board_before_write() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=nullif(current_setting('directapply.actor_id',true),'')::uuid;
begin
 if actor is null or not exists(select 1 from directapply_auth."user" where id=actor and role='admin' and "emailVerified" and (not banned or ("banExpires" is not null and "banExpires"<=now()))) then raise exception 'An authenticated administrator is required' using errcode='42501'; end if;
 if tg_op='INSERT' then
   if new.created_by<>actor then raise exception 'Invalid board creator' using errcode='42501'; end if;
 else
   if new.id is distinct from old.id or new.company_id is distinct from old.company_id or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then raise exception 'Board identity and creation fields are immutable' using errcode='42501'; end if;
   if new.provider is distinct from old.provider or new.api_region is distinct from old.api_region or new.board_identifier is distinct from old.board_identifier then
     new.connection_status:='untested';new.last_tested_at:=null;new.last_successful_test_at:=null;new.last_error_code:=null;new.last_error_message:=null;new.last_test_job_count:=null;new.last_http_status:=null;new.last_response_time_ms:=null;
     update public.sync_board_settings set last_fetch_ok_at=null,last_failed_at=null where board_id=new.id;
   end if;
   new.updated_at:=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');new.version:=old.version+1;
 end if;
 return new;
end $$;
revoke all on function directapply_auth.board_before_write() from public;

insert into directapply_auth.schema_migrations values ('board_status_v1') on conflict do nothing;
