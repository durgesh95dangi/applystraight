-- 12 Dec 2026: Job Intelligence → Roles shows "Jobs · 24h" and "Jobs · all time" per role,
-- counted by the effective role (the same column the admin jobs list filters on). The existing
-- effective_classification index leads with job_category_id, so a role-only count scanned the table.
create index if not exists effective_role on public.job_effective_values(normalized_role_id);
