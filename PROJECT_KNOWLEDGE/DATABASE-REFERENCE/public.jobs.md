# public.jobs

Application table in the public schema. Exact constraints and triggers below define integrity and deletion behavior.

RLS: **true**. Source objects were obtained from an isolated migrated database. No rows are included.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| company_id | uuid | false | — |
| board_id | uuid | true | — |
| source_provider | text | false | — |
| external_job_id | text | true | — |
| source_internal_job_id | text | true | — |
| requisition_id | text | true | — |
| title_original | text | false | — |
| title_normalized | text | false | — |
| normalized_role_id | text | true | — |
| job_category_id | text | false | — |
| role_family | text | true | — |
| seniority_level | text | false | — |
| location_raw | text | true | — |
| description_html_sanitized | text | true | — |
| description_text | text | true | — |
| workplace_type | text | false | — |
| remote_eligibility | text | false | — |
| remote_eligible_countries | text[] | false | '{}'::text[] |
| remote_eligible_regions | text[] | false | '{}'::text[] |
| employment_type_original | text | true | — |
| employment_type | text | false | — |
| contract_type | text | false | — |
| working_hours_type | text | false | — |
| salary_original | text | true | — |
| salary_min | numeric(20,4) | true | — |
| salary_max | numeric(20,4) | true | — |
| salary_currency | text | true | — |
| salary_period | text | false | — |
| source_job_url | text | true | — |
| apply_url | text | true | — |
| source_status | text | false | 'active'::text |
| source_published_at | timestamp with time zone | true | — |
| source_updated_at | timestamp with time zone | true | — |
| first_seen_at | timestamp with time zone | false | clock_timestamp() |
| last_seen_at | timestamp with time zone | false | — |
| last_source_observed_at | timestamp with time zone | false | — |
| last_content_change_at | timestamp with time zone | false | clock_timestamp() |
| closed_at | timestamp with time zone | true | — |
| visibility_status | text | false | 'draft'::text |
| published_at | timestamp with time zone | true | — |
| hidden_at | timestamp with time zone | true | — |
| normalization_version | text | false | — |
| normalization_status | text | false | — |
| normalization_warnings | jsonb | false | — |
| matched_rule_ids | text[] | false | — |
| field_provenance | jsonb | false | — |
| missing_fields | text[] | false | — |
| invalid_fields | text[] | false | — |
| data_quality_score | integer | false | — |
| source_content_hash | text | false | — |
| normalized_content_hash | text | false | — |
| locations_hash | text | false | — |
| departments_hash | text | false | — |
| salary_hash | text | false | — |
| last_ingestion_run_id | uuid | true | — |
| search_document | tsvector | true | to_tsvector('simple'::regconfig, ((COALESCE(title_normalized, ''::text) \|\| ' '::text) \|\| COALESCE(description_text, ''::text))) |
| created_at | timestamp with time zone | false | clock_timestamp() |
| updated_at | timestamp with time zone | false | clock_timestamp() |
| admin_version | integer | false | 1 |
| internal_notes | text | false | ''::text |
| manual_source_reference | text | true | — |
| last_admin_modified_at | timestamp with time zone | true | — |
| admin_blocked | boolean | false | false |
| duplicate_suppressed | boolean | false | false |
| canonical_job_id | uuid | true | — |
| effective_publication_valid | boolean | false | false |
| is_customer_eligible | boolean | true | ((source_status = 'active'::text) AND (visibility_status = 'published'::text) AND effective_publication_valid AND (NOT duplicate_suppressed) AND (NOT admin_blocked)) |
| last_seen_sync_run_id | uuid | true | — |
| last_missing_sync_run_id | uuid | true | — |
| first_missing_at | timestamp with time zone | true | — |
| last_missing_at | timestamp with time zone | true | — |
| consecutive_missing | integer | false | 0 |
| closure_reason | text | true | — |
| last_reopened_at | timestamp with time zone | true | — |
| reopen_count | integer | false | 0 |
| created_sync_run_id | uuid | true | — |

## Constraints and deletion behavior

```sql
CHECK (((canonical_job_id IS NULL) OR (canonical_job_id <> id)));
```

```sql
CHECK ((duplicate_suppressed = (canonical_job_id IS NOT NULL)));
```

```sql
CHECK (((apply_url IS NULL) OR (apply_url ~ '^https?://[^[:space:]]+$'::text)));
```

```sql
FOREIGN KEY (board_id, company_id, source_provider) REFERENCES company_boards(id, company_id, provider) ON DELETE RESTRICT;
```

```sql
UNIQUE (board_id, external_job_id);
```

```sql
FOREIGN KEY (canonical_job_id) REFERENCES jobs(id) ON DELETE RESTRICT;
```

```sql
CHECK ((((source_provider = 'manual'::text) AND (board_id IS NULL) AND (external_job_id IS NULL)) OR ((source_provider <> 'manual'::text) AND (board_id IS NOT NULL) AND (external_job_id IS NOT NULL) AND ((length(btrim(external_job_id)) >= 1) AND (length(btrim(external_job_id)) <= 200)))));
```

```sql
CHECK (((salary_min IS NULL) OR (salary_max IS NULL) OR (salary_min <= salary_max)));
```

```sql
CHECK ((last_seen_at >= first_seen_at));
```

```sql
FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT;
```

```sql
CHECK ((consecutive_missing >= 0));
```

```sql
CHECK ((contract_type = ANY (ARRAY['permanent'::text, 'fixed_term'::text, 'independent'::text, 'unknown'::text])));
```

```sql
FOREIGN KEY (created_sync_run_id) REFERENCES sync_runs(id);
```

```sql
CHECK (((data_quality_score >= 0) AND (data_quality_score <= 100)));
```

```sql
CHECK ((employment_type = ANY (ARRAY['full_time'::text, 'part_time'::text, 'contract'::text, 'temporary'::text, 'internship'::text, 'apprenticeship'::text, 'freelance'::text, 'volunteer'::text, 'unknown'::text])));
```

```sql
CHECK ((length(internal_notes) <= 10000));
```

```sql
FOREIGN KEY (job_category_id) REFERENCES job_categories(id) ON DELETE RESTRICT;
```

```sql
FOREIGN KEY (last_ingestion_run_id) REFERENCES job_ingestion_runs(id) ON DELETE RESTRICT;
```

```sql
FOREIGN KEY (last_missing_sync_run_id) REFERENCES sync_runs(id);
```

```sql
FOREIGN KEY (last_seen_sync_run_id) REFERENCES sync_runs(id);
```

```sql
CHECK ((length(manual_source_reference) <= 2048));
```

```sql
CHECK ((normalization_status = ANY (ARRAY['normalized'::text, 'needs_review'::text, 'invalid'::text])));
```

```sql
CHECK ((normalized_content_hash ~ '^[0-9a-f]{64}$'::text));
```

```sql
FOREIGN KEY (normalized_role_id) REFERENCES job_roles(id) ON DELETE RESTRICT;
```

```sql
PRIMARY KEY (id);
```

```sql
CHECK ((remote_eligibility = ANY (ARRAY['worldwide'::text, 'country_restricted'::text, 'region_restricted'::text, 'location_restricted'::text, 'unknown'::text])));
```

```sql
CHECK ((salary_currency ~ '^[A-Z]{3}$'::text));
```

```sql
CHECK ((salary_max >= (0)::numeric));
```

```sql
CHECK ((salary_min >= (0)::numeric));
```

```sql
CHECK ((salary_period = ANY (ARRAY['hourly'::text, 'daily'::text, 'weekly'::text, 'monthly'::text, 'annual'::text, 'unknown'::text])));
```

```sql
CHECK ((seniority_level = ANY (ARRAY['internship'::text, 'entry'::text, 'junior'::text, 'mid'::text, 'senior'::text, 'lead'::text, 'staff'::text, 'principal'::text, 'manager'::text, 'director'::text, 'executive'::text, 'unknown'::text])));
```

```sql
CHECK ((source_content_hash ~ '^[0-9a-f]{64}$'::text));
```

```sql
CHECK (((source_job_url IS NULL) OR (source_job_url ~ '^https?://[^[:space:]]+$'::text)));
```

```sql
CHECK ((source_provider = ANY (ARRAY['greenhouse'::text, 'lever'::text, 'ashby'::text, 'manual'::text])));
```

```sql
CHECK ((source_status = ANY (ARRAY['active'::text, 'closed'::text, 'unknown'::text])));
```

```sql
CHECK (((length(btrim(title_normalized)) >= 1) AND (length(btrim(title_normalized)) <= 2000)));
```

```sql
CHECK (((length(btrim(title_original)) >= 1) AND (length(btrim(title_original)) <= 2000)));
```

```sql
CHECK ((visibility_status = ANY (ARRAY['draft'::text, 'published'::text, 'hidden'::text])));
```

```sql
CHECK ((working_hours_type = ANY (ARRAY['full_time'::text, 'part_time'::text, 'unknown'::text])));
```

```sql
CHECK ((workplace_type = ANY (ARRAY['remote'::text, 'hybrid'::text, 'onsite'::text, 'unknown'::text])));
```

## Indexes

```sql
CREATE INDEX jobs_board ON public.jobs USING btree (board_id);
```

```sql
CREATE UNIQUE INDEX jobs_board_id_external_job_id_key ON public.jobs USING btree (board_id, external_job_id);
```

```sql
CREATE INDEX jobs_canonical ON public.jobs USING btree (canonical_job_id) WHERE (canonical_job_id IS NOT NULL);
```

```sql
CREATE INDEX jobs_company_apply ON public.jobs USING btree (company_id, apply_url) WHERE (apply_url IS NOT NULL);
```

```sql
CREATE INDEX jobs_company_discovered ON public.jobs USING btree (company_id, first_seen_at DESC, id);
```

```sql
CREATE INDEX jobs_company_requisition ON public.jobs USING btree (company_id, requisition_id) WHERE (requisition_id IS NOT NULL);
```

```sql
CREATE INDEX jobs_company_seen ON public.jobs USING btree (company_id, last_seen_at DESC, id);
```

```sql
CREATE INDEX jobs_company_title ON public.jobs USING btree (company_id, lower(title_normalized));
```

```sql
CREATE INDEX jobs_customer_company_idx ON public.jobs USING btree (company_id, first_seen_at DESC, id DESC) WHERE is_customer_eligible;
```

```sql
CREATE INDEX jobs_customer_discovered_idx ON public.jobs USING btree (first_seen_at DESC, id DESC) WHERE is_customer_eligible;
```

```sql
CREATE INDEX jobs_customer_id_idx ON public.jobs USING btree (id) WHERE is_customer_eligible;
```

```sql
CREATE INDEX jobs_customer_published_idx ON public.jobs USING btree (source_published_at DESC NULLS LAST, first_seen_at DESC, id DESC) WHERE is_customer_eligible;
```

```sql
CREATE INDEX jobs_discovered ON public.jobs USING btree (first_seen_at DESC, id);
```

```sql
CREATE INDEX jobs_identifier_search ON public.jobs USING gin (external_job_id gin_trgm_ops, source_internal_job_id gin_trgm_ops, requisition_id gin_trgm_ops);
```

```sql
CREATE INDEX jobs_matching ON public.jobs USING btree (workplace_type, employment_type, seniority_level) WHERE (source_status = 'active'::text);
```

```sql
CREATE INDEX jobs_missing ON public.jobs USING btree (board_id, consecutive_missing, first_missing_at) WHERE ((source_provider <> 'manual'::text) AND (source_status = 'active'::text));
```

```sql
CREATE INDEX jobs_orig_title_trgm_idx ON public.jobs USING gin (lower(title_original) gin_trgm_ops);
```

```sql
CREATE UNIQUE INDEX jobs_pkey ON public.jobs USING btree (id);
```

```sql
CREATE INDEX jobs_platform_published ON public.jobs USING btree (published_at DESC, id) WHERE (visibility_status = 'published'::text);
```

```sql
CREATE INDEX jobs_provider_status ON public.jobs USING btree (source_provider, source_status, visibility_status);
```

```sql
CREATE INDEX jobs_role_category ON public.jobs USING btree (normalized_role_id, job_category_id);
```

```sql
CREATE INDEX jobs_search ON public.jobs USING gin (search_document);
```

```sql
CREATE INDEX jobs_seen ON public.jobs USING btree (last_seen_at DESC, id);
```

```sql
CREATE INDEX jobs_source_publication ON public.jobs USING btree (source_published_at DESC NULLS LAST, id DESC);
```

```sql
CREATE INDEX jobs_source_update ON public.jobs USING btree (source_updated_at DESC NULLS LAST, id DESC);
```

```sql
CREATE INDEX jobs_title_search ON public.jobs USING gin (to_tsvector('simple'::regconfig, title_normalized));
```

## Write guards / triggers

```sql
CREATE TRIGGER classification_insert AFTER INSERT ON public.jobs FOR EACH ROW EXECUTE FUNCTION directapply_auth.enqueue_classification();
```

```sql
CREATE TRIGGER classification_update AFTER UPDATE OF title_original, description_text, departments_hash ON public.jobs FOR EACH ROW WHEN (((old.title_original IS DISTINCT FROM new.title_original) OR (old.description_text IS DISTINCT FROM new.description_text) OR (old.departments_hash IS DISTINCT FROM new.departments_hash))) EXECUTE FUNCTION directapply_auth.enqueue_classification();
```

```sql
CREATE TRIGGER guard_0_sync_operation BEFORE INSERT OR UPDATE ON public.jobs FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_sync_operation();
```

```sql
CREATE TRIGGER guard_job_write BEFORE INSERT OR UPDATE ON public.jobs FOR EACH ROW EXECUTE FUNCTION directapply_auth.guard_job_write();
```

## Policies

```json
[
  {
    "policyname": "job_server_select",
    "roles": "{directapply_server}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "policyname": "job_server_insert",
    "roles": "{directapply_server}",
    "cmd": "INSERT",
    "qual": null,
    "with_check": "true"
  },
  {
    "policyname": "job_server_update",
    "roles": "{directapply_server}",
    "cmd": "UPDATE",
    "qual": "true",
    "with_check": "true"
  },
  {
    "policyname": "sync_backend",
    "roles": "{directapply_worker}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  }
]
```

## Migration references

- [database/migrations/20261129170000_company_boards.sql](../../database/migrations/20261129170000_company_boards.sql)
- [database/migrations/20261130030000_job_ingestion.sql](../../database/migrations/20261130030000_job_ingestion.sql)
- [database/migrations/20261130040000_job_management.sql](../../database/migrations/20261130040000_job_management.sql)
- [database/migrations/20261201020000_synchronization.sql](../../database/migrations/20261201020000_synchronization.sql)
- [database/migrations/20261201030000_synchronization_controls.sql](../../database/migrations/20261201030000_synchronization_controls.sql)
- [database/migrations/20261205010000_job_intelligence.sql](../../database/migrations/20261205010000_job_intelligence.sql)
- [database/migrations/20261205030000_customer_search.sql](../../database/migrations/20261205030000_customer_search.sql)
- [database/migrations/20261206010000_customer_completion.sql](../../database/migrations/20261206010000_customer_completion.sql)
- [database/migrations/20261209010000_ats_providers_expansion.sql](../../database/migrations/20261209010000_ats_providers_expansion.sql)
- [database/migrations/20261209030000_job_24h_retention.sql](../../database/migrations/20261209030000_job_24h_retention.sql)
- [database/migrations/20261209040000_remove_saved_jobs.sql](../../database/migrations/20261209040000_remove_saved_jobs.sql)
- [database/migrations/20261210010000_sap_career_sources.sql](../../database/migrations/20261210010000_sap_career_sources.sql)
- [database/migrations/20261210020000_ashby_board_identifiers.sql](../../database/migrations/20261210020000_ashby_board_identifiers.sql)
- [database/migrations/20261210030000_fixed_daily_24h_window.sql](../../database/migrations/20261210030000_fixed_daily_24h_window.sql)
- [database/migrations/20261210040000_oracle_hexaware.sql](../../database/migrations/20261210040000_oracle_hexaware.sql)
- [database/migrations/20261210050000_capgemini_country_sources.sql](../../database/migrations/20261210050000_capgemini_country_sources.sql)

## Referencing modules

- [scripts/final-qa-development.mjs](../../scripts/final-qa-development.mjs)
- [scripts/final-qa-load.mjs](../../scripts/final-qa-load.mjs)
- [scripts/final-qa-reconciliation.mjs](../../scripts/final-qa-reconciliation.mjs)
- [scripts/verify-admin-completion.mjs](../../scripts/verify-admin-completion.mjs)
- [scripts/verify-customer.mjs](../../scripts/verify-customer.mjs)
- [scripts/verify-ingestion.mjs](../../scripts/verify-ingestion.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-job-management.mjs](../../scripts/verify-job-management.mjs)
- [scripts/verify-management-upgrade.mjs](../../scripts/verify-management-upgrade.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [scripts/verify-step14-search.mjs](../../scripts/verify-step14-search.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [scripts/verify-sync-edges.mjs](../../scripts/verify-sync-edges.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [server/admin/repository.ts](../../server/admin/repository.ts)
- [server/ats/extraction/service.ts](../../server/ats/extraction/service.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/customer/companies-directory.ts](../../server/customer/companies-directory.ts)
- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)
- [server/customer/matching.ts](../../server/customer/matching.ts)
- [server/customer/repository.ts](../../server/customer/repository.ts)
- [server/customer/search.ts](../../server/customer/search.ts)
- [server/customer/seo.ts](../../server/customer/seo.ts)
- [server/intelligence/matching.ts](../../server/intelligence/matching.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/intelligence/service.ts](../../server/intelligence/service.ts)
- [server/intelligence/worker.ts](../../server/intelligence/worker.ts)
- [server/jobs/duplicate-management.ts](../../server/jobs/duplicate-management.ts)
- [server/jobs/effective.ts](../../server/jobs/effective.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/management-reports.ts](../../server/jobs/management-reports.ts)
- [server/jobs/management.ts](../../server/jobs/management.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [server/monitoring/repository.ts](../../server/monitoring/repository.ts)
- [server/sync/service.ts](../../server/sync/service.ts)
- [server/sync/worker.ts](../../server/sync/worker.ts)
- [tests/admin-completion.spec.ts](../../tests/admin-completion.spec.ts)
- [tests/ats.spec.ts](../../tests/ats.spec.ts)
- [tests/customer-discovery.spec.ts](../../tests/customer-discovery.spec.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)
- [tests/intelligence.spec.ts](../../tests/intelligence.spec.ts)
- [tests/job-management.spec.ts](../../tests/job-management.spec.ts)
- [tests/normalization-integration.spec.ts](../../tests/normalization-integration.spec.ts)
- [tests/qa-phase-4-6.spec.ts](../../tests/qa-phase-4-6.spec.ts)
- [tests/synchronization.spec.ts](../../tests/synchronization.spec.ts)

## Retention

No undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.
