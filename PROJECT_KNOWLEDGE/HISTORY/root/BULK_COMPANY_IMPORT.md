# Historical document: BULK_COMPANY_IMPORT.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](BULK_COMPANY_IMPORT.md.original.txt).

---

# Bulk company import

Step 12, 2 December 2026. Open **Companies → Import companies** (`/admin/companies/import`). Background processing uses the same independent worker as synchronization: `npm run sync:local` locally, or `npm run sync:worker` with the dedicated worker login in a deployed environment. An open browser is not required.

## Workflow

1. Download the fictional 18-column CSV template and replace its example. UTF-8 CSV supports quoted commas, escaped quotes and multiline values through `csv-parse`. Defaults are 10 MiB, 10,000 rows and a 256 KiB record ceiling; settings can lower these bounds.
2. Upload, map columns and validate. Only temporary staging records exist at this point. Company name and public website are required. Company validation, exact official ATS detection and manual board validation reuse existing services. Custom career URLs do not trigger scraping or guessed identifiers.
3. Review the paginated preview, search/filter, exclude rows and download invalid rows. Domain identity reuses companies; an ATS identity is provider + region + case-insensitive identifier. A board cannot move between companies. Multiple different boards may share one company.
4. Confirm preferences and the current preview version. Defaults preserve company values, skip invalid rows, add missing boards, allow unsupported ATS companies, verify new boards, queue initial sync for verified eligible boards, and leave recurring synchronization disabled. Empty fields never erase existing values; inactive companies remain inactive. Explicit updates require a field allowlist.
5. The persistent `admin-operations` queue processes 25 rows per claim, yielding between chunks to existing synchronization. A connection task verifies supported boards with shared provider limits. Initial sync enters the existing extraction → normalization → ingestion pipeline; jobs use the approved existing publication policy or the selected draft policy.
6. Reopen Import history to inspect persisted counts, verification tasks and initial synchronization separately. “Company import completed” does not mean all downstream synchronization has completed.

## Recovery and retention

Rows keep permanent identities and import attribution. Retrying a failed outcome after its company commit reuses the company instead of inserting again. Native queue retries are bounded; row retries are explicit. Cancellation stops pending work and cooperatively fences active administrative writes; committed records are retained. Already-running initial synchronizations may finish safely. An unconfirmed cancelled upload cannot be imported through Retry.

Uploads expire after 24 hours by default. Completed staging artifacts default to 30 days; completed batch summaries remain. Required audit history and permanent companies/jobs/overrides are preserved. Download detailed row results before their retention period expires. Retries requiring expired row details need a new CSV.

## Storage and boundaries

`company_import_batches` stores mapping, confirmed preferences, counters and timings; `company_import_rows` stores temporary source values, validation, permanent links and per-row outcomes. `admin_tasks` records leased logical attempts linked to pg-boss. Confirmers remain the human requesters; system execution is audited separately. A revoked or suspended requester cannot authorize further worker writes. Only the server role can serve staging data to verified administrators.

Bulk company actions accept at most 50 companies and 100 combined ATS boards. Operations above ten companies require confirmation. Results are reported per company; successful board operations can precede a later failure in the same company, so review the result before retrying. Company/board uniqueness and active queue identities make retries safe.

All CSV exports quote cells, encode UTF-8 and prefix potentially executable spreadsheet formulas, including whitespace-prefixed `=`, `+`, `-` and `@`. Exports have a 10,000-record cap. CSV parsing never executes formulas or treats uploaded values as paths or SQL.

Validation and benchmark evidence: [Phase 12 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_12.md).
