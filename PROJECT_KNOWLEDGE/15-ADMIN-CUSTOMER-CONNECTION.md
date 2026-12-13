# Administrator and customer connection

These are separate route/layout surfaces in one codebase, with one Better Auth identity system, shared services, owned primitives and the same PostgreSQL model. Administrators mutate source/configuration/editorial state; customers read a constrained projection and mutate only their own preferences/bookmarks or bounded engagement events.

| Administrator action | Service / data | Customer effect | Timing and cache |
| --- | --- | --- | --- |
| Create company | companies repository writes company/schedule | Public directory follows active/company projection policy; no invented jobs | Committed API state; no automatic publication implied |
| Import jobs | job repository and relationships/private payload | Only publication/quality-eligible records appear | Import transaction then async classification where queued |
| Publish/hide/restore | management.action, visibility and audit | Discovery, details, sitemap and availability reflect effective eligibility | Subsequent request; public cache invalidated in handling process |
| Update/override job | management and refreshEffectiveJobs | Effective title/description/search attributes change | Transactional projection; source remains distinct |
| Deactivate company | company state/guards | Excluded from public company/job eligibility and future scheduling | Request reads current company state; other-process cache can remain briefly |
| Suppress duplicate | duplicate-management, canonical links | Suppressed source cannot reappear merely on import | Explicit reversible admin decision |
| Source closes/reopens | sync worker reconcile, observations and source_status | Closed detail 410/no active JobPosting; saved reference stays; reopen still respects editorial state | Async after accepted complete snapshots and confirmation rules |
| Change classification taxonomy | Alias/rule/role/skill writes increment the classification version | The classification worker automatically reprocesses active stale jobs in bounded slices; customer role matching updates as each job completes | Explicit backfill remains available for scoped previews and recovery; published/customer-eligible requirements remain |
| Change schedule/settings | company schedules/sync settings | Later workers use new bounded operational policy | Next applicable poll/cycle |

From the company table, an administrator can queue that active company’s enabled, connected boards with the existing manual company sync API. From the dashboard ATS list, a provider play action queues every enabled, connected board for that provider under an active company. These actions persist sync runs and events; the independent worker performs fetching and ingestion. Provider-wide manual requests are rate-limited per administrator/provider and raise priority on already-pending tasks.

## Cache precision

server/customer/cache.ts uses a bounded 10-second process-local cache and epoch invalidation. Successful administrator mutations pass invalidatePublicDiscoveryCache in the serving process. This is not a distributed invalidation bus; another worker/isolate can retain a value until its expiry. Do not document guaranteed push updates or instant cross-process consistency.

## Customer writes and administrator visibility

Registration/profile/preferences update own identity/customer tables; aggregate customer metrics do not expose individual saved lists. Saving/removing writes own saved_jobs. Application navigation may record job_application_clicks but does not prove submission. Reports enter job_reports and are visible to authorized review; submitted report details are protected during review and review notes/version are tracked. The dashboard displays safe aggregates; it is not permission to disclose private profiles or bookmarks.

The lifecycle and safe-field projection contracts are shared between all screens and APIs, not duplicated in the UI.


```mermaid
sequenceDiagram
 actor A as Administrator
 participant API as Shared API
 participant DB as PostgreSQL
 participant C as Customer browser
 A->>API: POST job action with version and Origin
 API->>API: requireAdmin and validation
 API->>DB: Transaction - visibility or override change
 DB-->>API: Effective projection and eligibility
 API->>API: invalidatePublicDiscoveryCache
 API-->>A: Updated job or 409 conflict
 C->>API: Search or detail request
 API->>DB: Eligible public projection
 DB-->>C: Safe fields only
 Note over API,C: Other-process caches can remain until bounded expiry
```
