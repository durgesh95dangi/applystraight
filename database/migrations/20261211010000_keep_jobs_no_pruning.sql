-- 11 Dec 2026: stop deleting jobs. Jobs are identified by board + external job ID,
-- kept while open, and closed when they disappear from a complete source snapshot.
-- prune_expired_jobs is kept as a no-op so any older caller deletes nothing.
create or replace function directapply_auth.prune_expired_jobs(
  retention_hours integer default 24,
  batch_limit integer default 1000
) returns integer
language sql
security definer
set search_path = ''
as $$ select 0 $$;

revoke all on function directapply_auth.prune_expired_jobs(integer, integer) from public;
grant execute on function directapply_auth.prune_expired_jobs(integer, integer) to directapply_worker;

insert into directapply_auth.schema_migrations values ('keep_jobs_no_pruning_v1') on conflict do nothing;
