# Historical document: JOB_MANAGEMENT.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](JOB_MANAGEMENT.md.original.txt).

---

# Administrator job management — Step 9

Implemented in the existing React/Vite, PostgreSQL, Better Auth and Cloudflare Worker application. No framework migration, customer search API, scheduling or additional provider extraction is included. Current verification and remaining release checks are in [Phase 9 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_9.md).

## Administration

`/admin/jobs` provides All, Published, Drafts, Hidden, Closed, Needs Review, Potential Duplicates and Manual views. Counts come from stored records. Search covers original/effective text, company, role, identifiers, geography and description. Company/source/classification/geography/workplace/employment/status/quality/duplicate/override/date/missing-field filters combine on the server; location filters must match the same location. URL parameters retain filters, sort and page state. Pages are bounded to 25/50/100; the earlier 10-row size remains compatible.

Detail pages have Overview, Description, Source Data, Normalization, Administrator Overrides, Duplicates and Activity tabs. Listing responses omit descriptions, internal notes and source payloads. Private source JSON loads only on request by a current administrator. Description HTML is sanitized; raw JSON renders as text. All source, discovery, observation, publication and administrative dates retain their distinct meanings.

Create a manual job with a real company, original title, locations, official URLs, description and optional source date/reference. Run normalization for suggestions, then correct classification, geography, employment, remote eligibility and salary. Explicit choices survive later suggestion runs and stored re-normalization. Save as Draft, Hidden or Published. Existing jobs close/reopen through dedicated reasoned actions. Imported jobs are edited through overrides; their source identity and payload cannot be edited.

Similar manual submissions return a warning before writing. Inspect the existing job or supply a reason for a separate vacancy. Same-company manual submissions serialize their duplicate check, preventing concurrent warning-free duplicate creation. The warning also applies to edits.

The quality queue shows blocking publication issues separately from warnings. A reasoned dismissal/resolution persists for unchanged issue evidence; changed evidence reopens review. Blocking issues require correction and cannot be dismissed to bypass publishing. Resolve override conflicts with Keep, Update, Remove or Accept latest source. Re-normalization uses stored private inputs and the current rule version without fetching ATS data or advancing observation/discovery clocks.

Bulk actions apply only to explicitly selected IDs, at most 50: publish, unpublish, hide, restore to draft, re-normalize and manual close. Each job has its own transaction, authorization check and expected version; the result reports individual successes/failures. Stale jobs must be reloaded. Failed jobs do not undo successful independent records.

## Implementation

`server/jobs/management.ts` owns transactional manual/override/visibility/review operations. `effective.ts` resolves and projects effective values, publication validity and issues for ingestion and administration. `management-queries.ts` supplies bounded list/detail/count/history/duplicate queries. `management-service.ts` handles authenticated API routing, validation and rate limits. `duplicate-management.ts` owns reversible canonical groups. UI components live in `src/admin/jobs`; company Jobs tabs reuse the listing and the dashboard reads the same eligibility policy.

Mutation requests require a current verified administrator, trusted Origin, bounded bodies, allowlisted fields and an optimistic version. A changed job returns 409 rather than overwriting another action/import. Transactions set the live actor for database guards. Immutable activity includes actor, reason, changed fields and summarized previous/new values; long descriptions and notes are hashed with lengths instead of duplicated into the audit log. Browser database roles have no access, and the runtime cannot update/delete activity or permanently delete jobs.

## Limits and operations

Apply `job_management_v1` with `npm run db:migrate` before deploying this code. The migration is additive and preserves source records, private payloads, overrides and discovery dates. It backfills searchable effective values. This task applies migrations only to isolated local PostgreSQL databases.

Candidate matching remains conservative with a 20-candidate cap. Canonical reviews cap a connected group at 100 records. Detail correction summaries contain at most 100 entries; the separate correction-history browser and activity history paginate 50 at a time. Mutations are limited to 60 per actor per minute; a bulk request is bounded independently to 50 records. Interactive ingestion retains the existing 1,000-record limit. Full source payload history, automatic closure, background processing, customer features and MFA remain outside this phase.

Run `npm test`, `npm run lint`, `npm run test:worker` and `npm run deploy:check`. Run `node --experimental-strip-types scripts/verify-job-management.mjs` for a reproducible isolated 1k/10k/100k listing/filter/bulk benchmark. Hosted CPU/memory, database latency, production identity/TLS and deployment checks remain release work.
