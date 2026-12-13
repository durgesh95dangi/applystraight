# Historical document: docs/BUG_REPORT.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](BUG_REPORT.md.original.txt).

---

# Final QA defects and retests

3 December 2026 (Asia/Kolkata). Executed 2–3 December; structured evidence timestamps use UTC.

Six product defects discovered, six fixed/retested, zero open. P0=0/P1=2/P2=1/P3=3. FQA-002 is final P1 because a mandatory live Cloudflare board failed; its initial exploratory record was P2 before acceptance impact was established.

| ID      | Severity | Finding                                                                   | Result             |
| ------- | -------- | ------------------------------------------------------------------------- | ------------------ |
| FQA-001 | P1       | Nullable Ashby isRemote marks otherwise complete Notion snapshots partial | Fixed and retested |
| FQA-002 | P1       | Cloudflare published jobs response exceeds default extraction budget      | Fixed and retested |
| FQA-003 | P3       | Shared preview labels Lever/Ashby as Greenhouse                           | Fixed and retested |
| FQA-004 | P2       | Ambiguous state suffix MA is misread as country Morocco                   | Fixed and retested |
| FQA-005 | P3       | User action lacks explicit completion status                              | Fixed and retested |
| FQA-006 | P3       | Mobile company names wrap into single-letter columns                      | Fixed and retested |

## FQA-001 — Nullable Ashby isRemote marks otherwise complete Notion snapshots partial

Module: Ashby extraction. Severity/priority:P1/High. Environment:isolated actual-provider admin QA. Preconditions:Notion posting API available.

Reproduction: Retrieve Notion public board; Run the standard extractor. Expected: Null optional remote indicators remain unavailable; valid complete source snapshot remains complete. Actual before fix: 74 isRemote:null fields generate invalid-value warnings; 180 jobs extracted but snapshot_complete=false.

Root cause: Optional boolean validator rejects null as invalid. Fix: Accept null as unavailable without inferring remote eligibility. Risk: Low; retain rejection of non-null non-booleans.

Evidence: [evidence](../../../../qa/evidence/final-admin/live/baselines-initial.json). Result: Passed: original capture replay, actual live imports, full regression and reconciliation.

## FQA-002 — Cloudflare published jobs response exceeds default extraction budget

Module: Greenhouse extraction. Severity/priority:P1/Medium. Environment:isolated actual-provider admin QA. Preconditions:Cloudflare public board has content-rich response.

Reproduction: GET Cloudflare jobs?content=true; Run standard extraction. Expected: Large supported board can be extracted within explicit safe bounds or limitation is clearly surfaced. Actual before fix: HTTP 200, 9635412 bytes, rejected by 8 MiB per-response extraction cap.

Root cause: Current default per-page ceiling below real provider board size. Fix: Raise bounded extraction ceiling to 16 MiB while retaining 32 MiB aggregate and all timeout/record/host safeguards. Risk: Memory increase bounded to 16 MiB per response; performance and oversize rejection retest required.

Evidence: [evidence](../../../../qa/evidence/final-admin/live/baselines-initial.json). Result: Passed: original capture replay, actual live imports, full regression and reconciliation.

## FQA-003 — Shared preview labels Lever/Ashby as Greenhouse

Module: Extraction preview. Severity/priority:P3/Low. Environment:isolated actual-provider admin QA. Preconditions:source or administrator action reaches the affected shared module.

Reproduction: Extract Spotify or Notion and open preview. Expected: Correct provider label. Actual before fix: Hardcoded Greenhouse label.

Root cause: Shared dialog hardcoded text. Fix: Resolve label through provider registry. Risk: Display-only.

Evidence: [evidence](../../../../qa/evidence/final-admin/FQA-EXTRACT-spotify.png). Result: Passed: actual previews and full regression.

## FQA-004 — Ambiguous state suffix MA is misread as country Morocco

Module: Location normalization. Severity/priority:P2/Medium. Environment:isolated actual-provider admin QA. Preconditions:source or administrator action reaches the affected shared module.

Reproduction: Normalize Boston, MA from a real Spotify posting. Expected: Do not guess Morocco from an ambiguous US-state suffix; retain unknown/review unless a curated alias or structured country disambiguates. Actual before fix: country_code MA, Morocco.

Root cause: Ambiguous country-code inference without subdivision context. Fix: Treat ambiguous two-part locality/state codes conservatively; retain explicit countries and curated city rules. Risk: Unknown ambiguous locations may require review; preserve curated/structured mappings.

Evidence: [evidence](../../../../qa/evidence/final-admin/reconciliation/source-database-ui.json). Result: Passed: original capture replay, actual live imports, full regression and reconciliation.

## FQA-005 — User action lacks explicit completion status

Module: User management. Severity/priority:P3/Low. Environment:isolated actual-provider admin QA. Preconditions:source or administrator action reaches the affected shared module.

Reproduction: Suspend or restore a dedicated user. Expected: Accessible success announcement. Actual before fix: Mutation succeeds without success message.

Root cause: Missing status state. Fix: Add Account action saved status feedback. Risk: Display-only.

Evidence: [evidence](../../../../qa/evidence/final-admin/live-security.json). Result: Passed: live-security user management.

## FQA-006 — Mobile company names wrap into single-letter columns

Module: Company registry responsive table. Severity/priority:P3/Low. Environment:isolated actual-provider admin QA. Preconditions:source or administrator action reaches the affected shared module.

Reproduction: Open the company registry at 390px with real company names. Expected: Readable company names in the contained scrolling table. Actual before fix: The flexible name column shrinks until each letter wraps.

Root cause: No minimum width on the company identity link. Fix: Reserve 160px for company identity while preserving contained scrolling. Risk: Minor column width change; existing viewport/keyboard scroll behavior retained.

Evidence: [evidence](../../../../qa/evidence/final-admin/FQA-VIEW-390.png). Result: Passed: ten affected company regressions and final actual mobile screenshot.

## Retained harness history

Exact UI labels, asynchronous CSV/logout completion, changing live counts and unique trace directories required harness corrections. One two-user isolation timeout passed4 targeted reruns and the final suite; bounded actions/teardown now preserve the original error. Another run failed to load a Vite dynamic import. Test/QA apps now own separate optimizer caches, avoiding concurrent cache rewrites; final fresh regression passed. Windows restart initially attempted to stop an already-exited embedded DB child; the harness now verifies the unavailable port before restarting. No assertion/security limit was removed and no source values were fabricated. Historical command logs remain retained.

Local100k filter latency and hosted deployment limitations are documented capacity/release boundaries, not concealed acceptance failures.
