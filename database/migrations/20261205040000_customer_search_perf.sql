-- Step 14 performance refinement: covering index-only predicates for
-- effective apply_url validation, effective search_document GIN, and company trigram lookup.

create index if not exists effective_apply_valid_idx
  on public.job_effective_values (job_id)
  where (data->>'apply_url') ~ '^https?://[^[:space:]]+$';

create index if not exists effective_attrs_apply_valid_idx
  on public.job_effective_values (
    job_id,
    job_category_id,
    normalized_role_id,
    workplace_type,
    employment_type,
    seniority_level
  )
  where (data->>'apply_url') ~ '^https?://[^[:space:]]+$';

create index if not exists effective_search_doc_idx
  on public.job_effective_values using gin (search_document);

do $$
declare
  extension_schema text;
begin
  select n.nspname into extension_schema
  from pg_extension e
  join pg_namespace n on n.oid = e.extnamespace
  where e.extname = 'pg_trgm';

  execute format(
    'create index if not exists companies_name_trgm_idx on public.companies using gin (lower(name) %1$I.gin_trgm_ops) where status = ''active''',
    extension_schema
  );
  execute format(
    'create index if not exists job_dept_trgm_idx on public.job_departments using gin (lower(normalized_name) %1$I.gin_trgm_ops)',
    extension_schema
  );
end $$;
