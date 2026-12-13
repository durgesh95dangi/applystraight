-- Hand-picked similar roles for Management Consultant. Customer matching now
-- uses only role_relationships for "similar roles" (no whole family or
-- category), so a role with no rows here shows no similar-role jobs.
-- Administrators can edit or disable these rows in Job Intelligence.
-- The guard trigger requires an administrator actor; this is a
-- migration-owner seed, like seedIntelligence().
alter table public.role_relationships disable trigger user;

insert into public.role_relationships (id, role_id, related_role_id, weight, is_enabled, description)
select v.id, v.role_id, v.related_role_id, v.weight, true,
       'Curated consulting matches; independently editable.'
from (values
  ('seed-consulting-mc-strategy-consultant', 'management-consultant', 'strategy-consultant', 95),
  ('seed-consulting-mc-strategy-analyst', 'management-consultant', 'strategy-analyst', 80),
  ('seed-consulting-mc-business-analyst', 'management-consultant', 'business-analyst', 75),
  ('seed-consulting-mc-process-improvement', 'management-consultant', 'process-improvement-analyst', 75),
  ('seed-consulting-mc-business-operations', 'management-consultant', 'business-operations-analyst', 70),
  ('seed-consulting-sc-management-consultant', 'strategy-consultant', 'management-consultant', 95),
  ('seed-consulting-sc-strategy-analyst', 'strategy-consultant', 'strategy-analyst', 80)
) as v(id, role_id, related_role_id, weight)
where exists (select 1 from public.job_roles r where r.id = v.role_id)
  and exists (select 1 from public.job_roles r where r.id = v.related_role_id)
on conflict (role_id, related_role_id) do nothing;

alter table public.role_relationships enable trigger user;

insert into directapply_auth.schema_migrations values ('consulting_role_relationships_v1') on conflict do nothing;
