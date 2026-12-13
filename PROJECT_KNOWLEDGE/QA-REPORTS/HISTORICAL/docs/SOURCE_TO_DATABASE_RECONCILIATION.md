# Historical document: docs/SOURCE_TO_DATABASE_RECONCILIATION.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](SOURCE_TO_DATABASE_RECONCILIATION.md.original.txt).

---

# Source, database and displayed-data reconciliation

3 December 2026 (Asia/Kolkata). Executed 2–3 December; structured evidence timestamps use UTC.

**Passed:40 representative jobs, ten per board,800 field comparisons, zero discrepancies.** Greenhouse, Lever global, Ashby and Lever EU are represented. [evidence](../../../../qa/evidence/final-admin/reconciliation/source-database-ui.json) contains each source/extracted/normalized/database/displayed value and transformation explanation.

| Company / provider             | HTTP / preview jobs | Import new / updated / unchanged | Stored / unique identities | Independent sync         | Reconciliation                |
| ------------------------------ | ------------------- | -------------------------------- | -------------------------- | ------------------------ | ----------------------------- |
| Cloudflare / greenhouse global | 200 / 547           | 0 / 0 / 547                      | 548 / 548                  | completed; 547 unchanged | 10 samples; 200 checks passed |
| Spotify / lever global         | 200 / 104           | 0 / 0 / 104                      | 105 / 105                  | completed; 103 unchanged | 10 samples; 200 checks passed |
| Notion / ashby global          | 200 / 179           | 0 / 0 / 179                      | 179 / 179                  | completed; 179 unchanged | 10 samples; 200 checks passed |
| Prima / lever eu               | 200 / 90            | 0 / 0 / 90                       | 90 / 90                    | completed; 90 unchanged  | 10 samples; 200 checks passed |

## Method and fields

Read-only SQL joins stored jobs/private accepted input/child relationships/effective values; the actual Normalizer uses the saved immutable configuration; Playwright opens actual details, Normalization and Source Data tabs. Compared identity/company/board/provider, source/normalized/effective title, safe URLs, distinct date fields, all locations/countries, workplace/employment, departments, optional compensation and sanitized description. Unknown optional values are not guessed.

Relationship arrays are compared as stable collections: SQL retrieval order is not a semantic change. Source HTML and allowed stored markup use hashes after documented sanitization. Known administrator title overrides are checked against effective display while original source title stays preserved. Private raw source bodies are not copied into the shared report.

## Accuracy and integrity

Boston, MA exposed an incorrect Morocco inference. Ambiguous city/state suffixes now require structured country or curated alias evidence; otherwise they remain unknown/review. Bangalore, IN and explicit country mappings retain regression coverage.

Exact source identities remain unique; repeated imports preserve IDs/discovery dates and apply source changes to the same jobs. Overrides remain separate. [evidence](../../../../qa/evidence/final-admin/restart-persistence.json) proves permanent jobs, relationships, overrides and settings survived both QA web/worker and PostgreSQL restarts.

Sample execution: 2026-12-03T02:45:43.614Z through 2026-12-03T02:46:25.346Z. Later employer changes are separate snapshots, not mismatches with this accepted-source reconciliation.
