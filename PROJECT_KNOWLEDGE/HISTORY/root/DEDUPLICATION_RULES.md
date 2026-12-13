# Historical document: DEDUPLICATION_RULES.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](DEDUPLICATION_RULES.md.original.txt).

---

# Job duplicate detection

## Step 9 review and suppression

The management review interface displays the latest effective/source comparison, identities, locations, roles, application URLs, dates and quality with matching/different fields. Manual jobs participate in same-company detection with null board/external IDs. Similar manual create/edit requests warn before writing and require a reason to intentionally save a separate vacancy. Same-company admission uses a transaction advisory lock.

Confirm, dismiss and reopen require a current administrator, candidate version and reason. Confirmation selects one compared job as canonical, resolves any existing group root, then recomputes connected confirmed components under an advisory lock and sorted row locks. All secondary jobs point directly to the root and become duplicate-suppressed. A root cannot point to itself or another child; cross-company roots/cycles/chains are rejected. Groups cap at 100 jobs. Original records, private payloads, UUIDs, source status, discovery dates and platform visibility remain intact.

Reopening/dismissing an edge recomputes affected components and removes obsolete suppression. Other confirmed edges remain effective. Root unavailability creates a review warning and never automatically publishes a secondary record. Source ingestion and re-normalization refresh effective state without removing duplicate decisions. Activity records every decision; no physical merge/delete occurs. Candidate matching is conservative evidence for administrator review, not an automatic identity determination.

The Step 8 baseline below describes original detection and hashing; its statements deferring review are historical. Current checks and limits are in [Phase 9 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_9.md).

## Step 8 detection baseline

Exact source identity is `(board_id, external_job_id)`, protected by a database unique constraint. External IDs are strings; internal/requisition IDs, title, locations and application links do not replace posting identity. The same ID on another board is a separate record. Atomic upserts and a durable per-board import lease preserve the existing UUID, creation/discovery timestamps and visibility. Repeated IDs within one response are counted and skipped, retaining the first valid row. Multi-location jobs remain one job with related locations.

Potential cross-board/provider duplicates remain separate records. Changed/new jobs compare at most 20 indexed candidates from the same company, different board, sharing an application URL, nonempty requisition ID or case-insensitive normalized title. A pair is flagged for exact application URL (95), exact requisition ID (85), or title + normalized locations hash + nonempty identical description (60). Titles alone and matches across companies never qualify. Ordered UUID pairs are unique and review status defaults to pending. Scores are deterministic signals rather than probabilities. Candidates are suggestions; there is no merge/delete/hide/review action in Step 8.

The bounded candidate cap favors predictable work. More than 20 possible matches can leave additional pairs unflagged. URLs are compared exactly after Step 7 URL validation; this MVP does not strip query parameters or infer requisition equivalence. Candidate history retains its detected signals when source content later changes; Step 9 must revalidate before allowing any action.

SHA-256 source and normalized hashes use explicit business-field allowlists and recursively canonical JSON. Object keys and set-valued arrays are sorted; dates of extraction/normalization, rule provenance/warnings, observation/discovery/internal clocks and the normalization version are excluded from content hashing. Source hash includes original title/location/content/departments/metadata/compensation/URLs and original publication date. Provider update time is tracked separately. Normalized hash covers normalized classification, locations, descriptions, organization, employment, eligibility, compensation and URLs. Engine:rule version is compared independently so a rule-only rerun is counted separately. Relationship hashes avoid rewriting unchanged locations/departments/ranges; payload hashes avoid identical raw copies.

Tests cover identity reuse, duplicate IDs, database races, changed/unchanged/stale data, version-only reruns, set ordering, same-company flags and relationship consistency. Measurements and limitations: [Phase 8 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_8.md).
