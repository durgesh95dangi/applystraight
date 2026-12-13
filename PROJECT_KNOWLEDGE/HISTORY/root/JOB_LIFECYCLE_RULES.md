# Historical document: JOB_LIFECYCLE_RULES.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](JOB_LIFECYCLE_RULES.md.original.txt).

---

# Automatic source lifecycle

Only ATS records in the synchronized board are compared. Manual records and jobs from another board are excluded. UUIDs, first discovery, administrator corrections, notes, visibility and canonical duplicate decisions survive synchronization.

A job is observed when a reliable public source identity is returned, even if its title cannot be mapped or normalization/storage fails. Unlisted Ashby rows follow the existing public-listing eligibility rules. Malformed identities or incomplete provider snapshots block missing reconciliation.

Successful complete observations reset seen jobs' missing state. An absent active job records first/latest missing times and increments its counter once per logical run. The default closure threshold is two complete missing snapshots with at least six hours since the first absence. Configurable limits cannot be reduced below two snapshots and one hour. Failed and partial snapshots do not count as missing observations.

An empty response on a previously populated board or a missing proportion at/above the configured mass-closure percentage flags an anomaly. The default percentage is 50. Closure of that cohort requires an administrator's reasoned approval of a complete snapshot, followed by another qualifying complete snapshot. Approval covers only the exact approved identities, expires after 24 hours and cannot cover a fresh missing episode after a job returns. Count and elapsed-time thresholds still apply. An empty board with no stored jobs is a valid success.

A returning, valid source record reuses its UUID and first-seen timestamp, becomes source-active, clears missing state and closure reason, and records a reopening timestamp/count/activity event. Hidden/draft visibility and duplicate suppression remain unchanged. A published record becomes eligible again only if the current effective-data publication rules permit it. A row with unusable current content is observed for absence protection but is not reopened using fabricated content.

Changes in company/board eligibility skip pending work without closing records. Configuration changes during processing prevent unsafe reconciliation. Provider failures are never converted to empty snapshots. No jobs are permanently deleted.
