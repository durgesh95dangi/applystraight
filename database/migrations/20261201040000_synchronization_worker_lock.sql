-- SELECT FOR SHARE on global settings requires a column UPDATE privilege.
-- Only the immutable singleton ID can be targeted; configuration remains read-only.
grant update(id) on public.sync_settings to directapply_worker;
insert into directapply_auth.schema_migrations values('synchronization_worker_lock_v3');
