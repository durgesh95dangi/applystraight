# Administrator to customer role matching QA

Date: 9 December 2026

## Result

Passed the isolated job-intelligence verification with 29 checks. The added end-to-end scenario:

1. Ingests a synthetic job with a unique title and verifies it is initially unclassified.
2. Saves an administrator title alias associating that title with the standardized `product-designer` role.
3. Runs the classification worker and verifies the job receives the `product-designer` mapping without a manual backfill request.
4. Publishes the job and verifies `findMatchingJobs` returns it when the customer selects `product-designer`.

The existing fixture suite also reports 120/120 synthetic acceptance classifications and exercises persisted configuration, worker retries, protected overrides, role mappings and preference constraints. This synthetic coverage is not an independent human relevance study.

## Implementation

`server/intelligence/worker.ts` now detects active jobs with missing or stale classification versions and queues them in bounded slices. The version sweep runs once per version per worker process and selects only remaining stale jobs after restarts. `FOR UPDATE SKIP LOCKED` avoids concurrent workers enqueueing the same stale candidates. Customer matching already uses the same role IDs from onboarding and job role mappings; it now receives refreshed mappings automatically as classifications finish.

Admin configuration feedback explains the background refresh. The explicit backfill workflow remains available for operator-selected scopes and recovery. Worker availability is still required; customer-visible jobs must also be published and pass the existing eligibility checks.

## Evidence

- Command: `npm run test:intelligence` — passed, exit code 0.
- New check: “Admin title alias automatically reclassifies an existing job and customer role selection returns it.”
- Artifact: [`qa/step13-services-controlled.json`](../../qa/step13-services-controlled.json).
- Related architecture: [administrator/customer connection](../15-ADMIN-CUSTOMER-CONNECTION.md), [worker behavior](../17-WORKERS-SYNCHRONIZATION.md), [matching](../18-SEARCH-MATCHING.md), and [diagram 05](../DIAGRAMS/05-ADMIN-CUSTOMER-CONNECTION.mmd).

## Local UI/UX Designer configuration

Configured the existing `UI/UX Designer` role (`ui-ux-designer`) in the local PostgreSQL-backed admin taxonomy. It remains enabled, assigned to the Design category/family, and available for onboarding. Added title aliases for `UI/UX Product Designer`, `Product Designer (UI/UX)`, `Designer UX/UI`, and `UI/UX Design Lead`. The role also has an enabled classification rule requiring a UI/UX or UX/UI title phrase plus “designer” or “design”; this avoids assigning developer postings that only mention UI/UX. Its existing enabled related-role links include Product Designer, UI Designer, UX Designer, and Interaction Designer, so customer matching can include those mapped roles according to their configured weights.

Reprocessed the 50 active jobs whose titles contain UI/UX or UX/UI phrasing through the shared classifier. The current primary assignments are 33 UI/UX Designer jobs, 15 unclassified jobs, and 2 assigned to other roles. The unclassified titles include developer and non-designer postings, so the rule leaves those for review rather than forcing them into the designer role. Five classifier probes passed: UI/UX Designer, UX/UI Design Engineer, and Designer UX/UI mapped to the role; Salesforce Developer (UI/UX) and UI/UX Developer did not.

All 50 currently have draft visibility and zero are customer eligible. The configuration and role matching are in place, but these postings will not appear to customers until an administrator publishes eligible jobs. No visibility or publication state was changed as part of this request.

Additional checks: `npm run build` passed; `npm run lint` passed; `npm run db:check` passed; documentation validation returned `CONDITIONAL GO` with 0 findings and all 57 diagrams rendered; the local admin role page and customer Explore route returned HTTP 200. The full job-intelligence suite passed 29 checks, including the isolated admin-alias → customer-selected-role integration scenario.
