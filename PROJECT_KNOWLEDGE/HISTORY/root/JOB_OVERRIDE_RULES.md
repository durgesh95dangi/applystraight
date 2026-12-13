# Historical document: JOB_OVERRIDE_RULES.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](JOB_OVERRIDE_RULES.md.original.txt).

---

# Persistent administrator corrections

Effective values resolve in this order: original ATS/manual input → normalized source fields → active administrator corrections. An explicit null is a correction, not an absent value. Ingestion and re-normalization update source values and then invoke the same effective resolver; neither removes active corrections or changes platform visibility.

The typed allowlist in `src/shared/job-management.ts` covers normalized title, role/category, seniority, departments/teams, structured locations, workplace and remote eligibility/countries/regions, employment/contract/working hours, salary ranges, sanitized description and application URL. Source provider, company, board, external/internal identity, discovery/observation clocks and raw payloads cannot be overridden. Disabled/unknown taxonomy choices and invalid enum/location/salary/URL values are rejected. Role changes select the matching category; mismatched role/category values are rejected.

`public.job_overrides` stores job, field, JSON value, normalized source baseline, reason, actor, timestamps, active state and conflict flag. A partial unique index permits one active correction per job/field. Updates deactivate the old entry and append a replacement, retaining history. Effective locations and scalar values are projected into indexed tables; the original normalized source columns and relationships remain intact.

When the latest normalized source differs from a correction's baseline, it is flagged for review while the administrator value remains effective. Keep re-baselines the selected correction; Update creates a replacement through the editor; Remove and Accept latest source deactivate only that correction. Other active corrections survive. Comparison shows baseline, latest source and administrator value. Every decision requires a reason and the current job version, and creates activity. Full correction history is paginated separately from the bounded detail summary.

Manual source information remains editable. Explicit manual normalization choices use the same correction mechanism so they survive later rule changes. Publication validation always uses current effective values; a correction can make a published job ineligible until its mandatory information is valid again.

See [management](JOB_MANAGEMENT.md), [publication policy](JOB_PUBLICATION_RULES.md) and [QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_9.md).
