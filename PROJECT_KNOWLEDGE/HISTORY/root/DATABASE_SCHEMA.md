# Historical document: DATABASE_SCHEMA.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](DATABASE_SCHEMA.md.original.txt).

---

# Database schema — Steps 8–14

## Step 14 (Customer Discovery) — `customer_search_v1` & `customer_search_perf_v1`

Additive non-destructive migrations `supabase/migrations/20261205030000_customer_search.sql` (`customer_search_v1`) and `supabase/migrations/20261205040000_customer_search_perf.sql` (`customer_search_perf_v1`) add indexed search/filtering support, dynamic matching configuration, and privacy-safe discovery analytics without altering historical job rows. See [Database Indexes](DATABASE_INDEXES.md) and [Job Search Architecture](JOB_SEARCH_ARCHITECTURE.md).

| Relation | Purpose / integrity |
| --- | --- |
| `public.customer_matching_settings` | Singleton (`id boolean primary key default true check (id)`) admin-configurable scoring weights, taxonomy relationship factors, and `min_recommendation_score`; guarded by `directapply_auth.guard_customer_matching_settings_write()` with optimistic `version` increment and verified admin audit |
| `public.customer_search_events` | Privacy-safe discovery analytics (`search_performed`, `filters_applied`, `no_result_search`, `recommendation_viewed`, `preference_updated`) storing bounded metadata objects (`<= 4096 bytes`) and optional `user_id` (`ON DELETE SET NULL`), isolated via RLS to `directapply_server` |
| Step 14 search & perf indexes | Eligible partial indexes (`jobs_customer_discovered_idx`, `jobs_customer_published_idx`, `jobs_customer_company_idx`), `pg_trgm` GIN title/alias/company/department indexes (`jobs_orig_title_trgm_idx`, `effective_title_trgm_idx`, `role_aliases_trgm_idx`, `companies_name_trgm_idx`, `job_dept_trgm_idx`), full-text `effective_search_doc_idx`, effective partial `effective_apply_valid_idx` & `effective_attrs_apply_valid_idx`, plus geography/salary/blocking indexes |

## Step 13 (Customer) — customer_foundation_v1

The additive non-destructive `supabase/migrations/20261205020000_customer_foundation.sql` migration adds customer profile and job preference tables isolated via PostgreSQL Row-Level Security (`directapply.customer_id`) under `directapply_server`, updates `directapply_auth.create_profile()` to initialize customer records for new registrations, and backfills existing accounts. See [Customer Preferences & Profile Schema](CUSTOMER_PREFERENCES_SCHEMA.md).

| Relation | Purpose / integrity |
| --- | --- |
| `public.customer_profiles` | Per-user display profile, optional current title/country/city, `experience_level`, `onboarding_status` (`not_started` / `in_progress` / `completed`), `onboarding_current_step` (`1..6`), and completion timestamp |
| `public.customer_job_preferences` | Per-user `experience_level`, `open_to_any_role`, and `open_to_any_location` flags (`1:1` with `directapply_auth."user"`) |
| `public.customer_preferred_roles` | Ordered preferred roles linking to `public.job_roles(id)` (`ON DELETE RESTRICT`) OR `custom_role_text` (`XOR` check + partial unique indexes) |
| `public.customer_preferred_locations` | Country (`^[A-Z]{2}$`), region/state, or city preferences with per-user uniqueness |
| `public.customer_preferred_workplace_types` | Multi-select workplace types (`remote`, `hybrid`, `onsite`, `flexible`) |
| `public.customer_preferred_employment_types` | Multi-select employment types (`full_time`, `part_time`, `contract`, `temporary`, `internship`, `freelance`, `no_preference`) |

## Step 13 — job_intelligence_v1

The additive `20261205010000_job_intelligence.sql` migration extends the existing stable category/role records and adds relational families, aliases/relationships, reusable skills/profiles, rules/settings, classified roles/skills/evidence, protected overrides, audit, transactional intents and backfill batches. Existing job records remain intact. [Complete tables, constraints, privileges, seed counts and deployment](../docs/STEP_13_IMPLEMENTATION.md#database-and-migration).

## Step 12 — admin_completion_v1

The additive migrations `20261202010000_admin_completion.sql` and `20261202020000_admin_audit_sync.sql` run after Step 11 through the trusted migration runner. Existing users, companies, boards, jobs, UUIDs, discovery dates, overrides and visibility remain intact. Repeated runner execution is idempotent.

| Relation/change | Purpose |
| --- | --- |
| admin_settings | Versioned bounded import, monitoring, in-app notification and retention configuration |
| company_import_batches | Upload identity, mapping, confirmed preferences, state, counters and actual timings |
| company_import_rows | Temporary source values, validation/errors/exclusions, company/board identity, actions and per-row outcome |
| admin_tasks | Persistent validation/import/verification intent, requested human, native queue identity, attempts and fenced lease |
| monitoring_snapshots | Most recent reliable sample and collection time |
| operational_alerts | Unique condition keys, severity/status, cooldown, occurrences, acknowledgement/resolution and optimistic version |
| companies/company_boards.created_import_batch_id | Immutable permanent creation attribution, preserved across retry/crash |
| sync_runs.import_batch_id | Initial-sync import attribution; trigger types also accept initial_sync |
| sync_runs request_count/response_bytes/retrieval_ms | Actual provider retrieval telemetry; unavailable history remains null |
| sync_workers scheduler fields | Last execution, duration, next expectation and configured concurrency |
| security_audit_log extensions | Actor type, entity, safe before/after values, changed fields, reason and correlation |
| admin_audit_events view | Safe security/job event projection for the audit viewer |
| admin_queue_state() | Fixed safe native queue projection without arbitrary SQL or private queue payloads |

Indices cover batch history, row progress/validation/identity, active task uniqueness, task batch/state, and alert status/severity. Batch and row bounds cap an upload at 10,000 records. Active verification is unique per board; another batch cannot silently inherit an unrelated pending verification's preferences. Existing company domain and board identity constraints prevent duplicates and ownership transfer.

The web and worker groups receive explicit policies on the new backend-only tables. Runtime audit history remains append-only. Worker company/board mutations require native/application lease validity and a currently authorized requester through `assert_admin_task()`; no browser-supplied identity alone authorizes a write. Final-usable-admin protection is a serialized trigger on all user updates/deletions. Safe company/board audit triggers preserve existing event categories and add bounded before/after fields. The follow-up `admin_audit_sync_v2` trigger copies significant synchronization activity into append-only audit history so operational log pruning cannot remove required audit records.

Staging cleanup deletes bounded temporary rows and resolved operational alerts after configured retention. Batch summaries, permanent company/job/lifecycle data, overrides and required audit history remain. Details are in [bulk imports](BULK_COMPANY_IMPORT.md), [monitoring](MONITORING_ARCHITECTURE.md) and [security](SECURITY.md).


Step 11 adds `20261201020000_synchronization.sql` (`synchronization_v1`), `20261201030000_synchronization_controls.sql` (`synchronization_controls_v2`), and `20261201040000_synchronization_worker_lock.sql` (`synchronization_worker_lock_v3`). The final migration gives the dedicated worker LOGIN the singleton-ID column privilege needed for a read lock on global settings, while configuration stays read-only. The trusted runner installs the pg-boss `directapply_queue` schema and one `board-sync` queue. Existing boards remain auto-disabled and global scheduling starts paused.

New application tables: `sync_settings` (versioned global JSON), `sync_board_settings` (one schedule/pause/publication policy per board), `sync_runs` (durable intent/reporting, one active logical run per board), `sync_workers` (heartbeat), `sync_observations` (reliable identities per run), `sync_job_results` (idempotent outcome per identity), and append-only `sync_events` (correlated operational history). Indexes cover due boards, active tasks, provider/board/company history and retention.

Jobs gain missing counters/timestamps, observed/missing run links, closure reason, reopening clock/count and creating-sync-run attribution. Ingestion runs gain a sync link, nullable human actor and scheduled/manual-sync triggers. Activity gains a system actor type and worker/run attribution. This preserves the original source, normalized, effective and administrator override layers.

The separate `directapply_worker` NOLOGIN group may write source/relationship/effective/review state but cannot edit override values, delete jobs or use an administrator operation GUC. Every source/lifecycle transaction requires a current fenced worker attempt backed by a live native queue claim. The web group cannot access queue tables and uses fixed protected queue-state/priority functions. Neither browser responses nor structured logs contain attempt tokens or private payloads. Terminal event/observation cleanup is bounded; logical history and permanent jobs remain stored.

The sections below retain historical phase descriptions; current Step 9 management and Step 11 synchronization supersede their earlier manual/future/read-only limitations. See [synchronization architecture](SYNCHRONIZATION_ARCHITECTURE.md).

Step 10 adds `20261201010000_ats_provider_extraction.sql` (`ats_provider_extraction_v1`): nonnegative `job_ingestion_runs.excluded_records`, default 0 for retained history. Current shared run DTOs derive eligible source records from received minus excluded, preserving unknown counts. No provider jobs table or new identity system is added. Existing backend-only grants/RLS cover the added column. [Phase 10 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_10.md) records migration/replay and full regression checks.

Step 9 adds `supabase/migrations/20261130040000_job_management.sql`, recorded as `job_management_v1`. The same migration runner serializes and transactionally applies it once; rerunning preserves records. Existing Step 8 schema details below describe source storage. Current management behavior supersedes the earlier read-only/manual-future limitations.

| Step 9 table/change               | Purpose / integrity                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public.jobs`                     | Optimistic `admin_version`, private notes/reference, administrator modification time, block/suppression/canonical state and effective publication validity. Manual jobs use UUID identity with null board/external/run IDs. Existing imported identities remain immutable. Generated eligibility includes current job state; application reads additionally require an active company. |
| `public.job_overrides`            | Typed allowlisted field values, source baseline, actors/reasons, active/conflict flags and retained correction history. One active correction per job/field.                                                                                                                                                                                                                           |
| `public.job_effective_values`     | Indexed effective scalar fields, full-text document, structured JSON, quality/review/publication state. One projection per job, refreshed in the source/admin transaction.                                                                                                                                                                                                             |
| `public.job_effective_locations`  | Effective location search projection keyed by job/ordinal. Source locations remain separately stored.                                                                                                                                                                                                                                                                                  |
| `public.job_review_issues`        | Unique job/issue key, severity/evidence signature, review decision, reason and actor. Changed evidence reopens review.                                                                                                                                                                                                                                                                 |
| `public.job_activity_logs`        | Immutable actor/action/field summaries with previous/new values and reasons. Runtime has SELECT/INSERT only; long sensitive values are summarized.                                                                                                                                                                                                                                     |
| `public.job_duplicate_candidates` | Versioned review status/reason/actor and canonical link. Confirmation preserves all source records. Canonical roots must be in the same company; self-links, cycles and chains are rejected.                                                                                                                                                                                           |

RLS and grants deny browser/public access to every new table. Runtime access is limited by operation and includes no permanent job deletion or audit update/delete. Database guards require a current verified administrator actor, preserve source identity/discovery clocks, prevent backward observation/provider timestamps and prohibit ingestion from changing administrator-owned fields. New indexes cover effective text/classification/workplace/quality/geography/JSON, source dates, identifiers, publication, canonical groups and history. Existing `pg_trgm` installations are reused even outside the public schema.

```mermaid
erDiagram
  jobs ||--o{ job_overrides : corrects
  jobs ||--|| job_effective_values : resolves
  jobs ||--o{ job_effective_locations : projects
  jobs ||--o{ job_review_issues : reviews
  jobs ||--o{ job_activity_logs : audits
  jobs o|--o{ jobs : canonical_root
```

See [management](JOB_MANAGEMENT.md), [override policy](JOB_OVERRIDE_RULES.md), [publication policy](JOB_PUBLICATION_RULES.md) and [current QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_9.md). No hosted migration/deployment was performed by this implementation.

## Step 8 source schema (historical baseline)

The additive migration `supabase/migrations/20261130030000_job_ingestion.sql` is installed by `scripts/migrate.mjs` as `job_ingestion_v1`. The runner serializes migrations, wraps them in a transaction and skips recorded versions. Existing auth, companies, boards and normalization tables remain intact. Run the migration before deploying this code; this task uses disposable local databases only.

```mermaid
erDiagram
  companies ||--o{ company_boards : configures
  companies ||--o{ jobs : owns
  company_boards ||--o{ jobs : sources
  job_categories ||--o{ jobs : classifies
  job_roles o|--o{ jobs : identifies
  company_boards ||--o{ job_ingestion_runs : imports
  job_ingestion_runs ||--o{ jobs : last_observed
  jobs ||--o{ job_locations : locates
  jobs ||--o{ job_departments : organizes
  jobs ||--o{ job_salary_ranges : compensates
  jobs ||--|| job_source_payloads : retains_latest_private_source
  jobs ||--o{ job_duplicate_candidates : flags_pair
```

| Table                                  | Purpose / integrity                                                                                                                                                                                                                                                                                                          |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public.jobs`                          | Relational source identity, classification, descriptions, employment, eligibility, compensation, lifecycle, visibility, quality, provenance, versions and hashes. UUID primary key; unique `(board_id, external_job_id)`. Composite FK `(board_id, company_id, source_provider)` prevents board/company/provider mismatches. |
| `public.job_locations`                 | Many locations for one job, original and normalized geography; unique `(job_id, normalized_location_key)`.                                                                                                                                                                                                                   |
| `public.job_departments`               | Original names and normalized department/team name, distinguished by `kind`; unique job/kind/name.                                                                                                                                                                                                                           |
| `public.job_salary_ranges`             | Separate location-specific base salary ranges using `NUMERIC(20,4)`, currency, period and original text.                                                                                                                                                                                                                     |
| `directapply_auth.job_source_payloads` | One private latest accepted payload per job; source metadata, accepted generic normalization input and payload/source hashes.                                                                                                                                                                                                |
| `public.job_ingestion_runs`            | Manual attempt outcomes, counts, sanitized errors, rule version, source completeness and expiring lease. One running/pending attempt per board.                                                                                                                                                                              |
| `public.job_duplicate_candidates`      | Canonically ordered distinct job UUID pairs, scores/signals/version and future review metadata. No merge/review API.                                                                                                                                                                                                         |

Provider jobs require a real board and string external ID. Future manual records use a UUID with null board/external ID and `source_provider='manual'`; no fake ATS identity or manual creation interface exists. Jobs reference stable Step 7 role/category IDs; a trigger rejects mismatched categories. Foreign keys use RESTRICT. Amounts must be nonnegative and minimum must not exceed maximum; the storage validator also limits amounts to 1e12 and four decimal places.

All new tables have RLS. Browser roles/public have no grants. The restricted backend group has only required SELECT/INSERT/UPDATE and relationship DELETE privileges. It cannot delete jobs, source payloads, history or candidate records. Job writes additionally require an actor GUC set from the live verified administrator. Identity, discovery and platform visibility are immutable through ingestion updates. APIs enforce session/role, mutation origin and field allowlists; database access is backend-only under the existing Better Auth model.

Indexes cover unique source identity; company/board association; discovery and last-seen ordering; source/provider/visibility; category/role; active workplace/employment/seniority; eligible source publication; country/city/region; ingestion history/leases; candidate review state; exact company/application URL, requisition and title candidate lookups. GIN indexes prepare full description search and support the title-only admin query. Query-plan evidence and actual measurements are in [Phase 8 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_8.md).

See [job fields and dates](JOB_DATA_SCHEMA.md), [ingestion](JOB_INGESTION.md) and [deduplication](DEDUPLICATION_RULES.md).
