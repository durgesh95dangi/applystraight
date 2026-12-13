-- Undo for 20261214010000_tech_only_roles_and_companies.sql.
-- Not run automatically. Run it by hand as the database owner, in one go:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f database/migrations/20261214010000_tech_only_roles_and_companies.down.sql
--
-- Restores the role flags and company statuses saved under batch
-- 'migration_tech_only_v1', then removes that batch from the backup tables.
-- It leaves the migration marked as applied: if this line were removed, the
-- next app start would apply the migration again. To stop it for good, also
-- take its line out of scripts/migrate.mjs and only then delete the
-- 'tech_only_roles_and_companies_v1' row from directapply_auth.schema_migrations.

alter table public.job_roles disable trigger user;
update public.job_roles r
set is_enabled = b.is_enabled, onboarding_enabled = b.onboarding_enabled, import_enabled = b.import_enabled,
    updated_at = greatest(clock_timestamp(), r.updated_at + interval '1 microsecond')
from public.job_roles_flags_backup b
where b.batch = 'migration_tech_only_v1' and b.id = r.id;
alter table public.job_roles enable trigger user;

create temporary table companies_to_restore on commit drop as
select c.id, c.status as current_status, b.status as old_status
from public.companies c
join public.companies_status_backup b on b.batch = 'migration_tech_only_v1' and b.id = c.id
where c.status is distinct from b.status;

alter table public.companies disable trigger user;
update public.companies c
set status = r.old_status,
    version = c.version + 1,
    updated_at = greatest(clock_timestamp(), c.updated_at + interval '1 microsecond')
from companies_to_restore r
where c.id = r.id;
alter table public.companies enable trigger user;

insert into directapply_auth.security_audit_log
  (event, outcome, actor_id, target_id, database_actor, actor_type, entity_type, changed_fields, previous_values, new_values, reason)
select case when r.old_status = 'active' then 'company.activated' else 'company.deactivated' end,
       'success', null, r.id, current_user, 'system', 'company', array['status'],
       jsonb_build_object('status', r.current_status), jsonb_build_object('status', r.old_status),
       'Undo of migration tech_only_roles_and_companies_v1'
from companies_to_restore r;

delete from public.job_roles_flags_backup where batch = 'migration_tech_only_v1';
delete from public.companies_status_backup where batch = 'migration_tech_only_v1';
