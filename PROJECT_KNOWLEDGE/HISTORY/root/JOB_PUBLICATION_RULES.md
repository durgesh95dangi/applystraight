# Historical document: JOB_PUBLICATION_RULES.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](JOB_PUBLICATION_RULES.md.original.txt).

---

# Publication and customer eligibility

Step 11 adds a protected global/per-board policy: `draft` (default), `auto`, or board `inherit`. Automatic publication applies only to valid new jobs first created by the current logical synchronization run, with no administrator modification, block or duplicate suppression. Existing drafts/hidden jobs are never promoted by a later run. Imported overrides and source/platform dates remain independent. Closure/reopening follows [lifecycle rules](JOB_LIFECYCLE_RULES.md); a reopening preserves visibility and only restores customer eligibility if all current checks pass. No source observation fabricates a source publication date.

Source lifecycle (`active`, `closed`, `unknown`) and platform visibility (`draft`, `published`, `hidden`) are independent. New imported records start as draft. Re-imports preserve platform visibility and administrator corrections. Only manual jobs can be explicitly closed/reopened; imported lifecycle belongs to the source. Hiding an imported job is an administrator visibility action.

Publishing requires a usable effective title, validated HTTP(S) application URL, nonempty sanitized description, an active company, a non-invalid normalized source, no closed source state, no confirmed duplicate suppression and no administrative block. Unknown role/seniority/location, absent salary and absent source publication dates are reviewable optional information; they do not become publication requirements. Blocking issue dismissal cannot bypass these checks. URL validation is not proof that a company owns a submitted destination; administrators must verify official links. The management service does not fetch submitted application URLs.

Customer eligibility requires all of: published visibility, **active** source lifecycle, active company, valid mandatory effective data, no duplicate suppression and no administrative block. A published job with unknown lifecycle is not customer eligible. The stored generated predicate handles job state; every application eligibility read additionally checks the current company status. Dashboard counts, list badges and detail responses share that policy. No customer discovery endpoint is introduced in Step 9.

Unpublish changes visibility to draft. Hide changes it to hidden and records `hidden_at`. Restore changes it to draft and does not republish automatically. `published_at` records the first platform publication and remains separate from the original source posting date, first discovery, last observation, provider update, source content change and administrator modification clocks. Closing a manual job records `closed_at`; reopening clears it. No action fabricates a source posting date or advances discovery/observation dates.

Visibility/lifecycle actions validate expected job versions under row locks, record actor/reason and activity, and recalculate effective validity. Canonical unavailability creates review work and never promotes a secondary job automatically. See [duplicate policy](DEDUPLICATION_RULES.md) and [Phase 9 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_9.md).
