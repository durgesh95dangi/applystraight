# Administrator application

The administrator application is selected by App.tsx and implemented in AdminApp.tsx/AdminLayout.tsx. Every protected document/API must pass live server authorization; sidebar visibility is not permission.

| Module | Routes and source | Services / persistence | Main workflow and customer effect |
| --- | --- | --- | --- |
| Dashboard | /admin/dashboard; Dashboard.tsx | companies/dashboard, jobs statistics, sync/monitoring aggregates | Database counts and safe aggregate customer engagement |
| Companies | /admin/companies and details/new/edit | companies.ts/repository; companies and schedules | Curate ownership and status; inactive companies excluded publicly |
| Fetch Methods (integrations/extraction) | /admin/integrations; BoardWorkspace | ats/service, tester, extraction | Test provider, verify config, fetch and preview; no direct customer publication |
| Normalization | /admin/normalization | normalization/service, engine and version tables | Preview interpretation and reprocess; preserve overrides |
| Jobs/manual/details | /admin/jobs, /new, /:id/edit, /:id | management-service, management, effective | Manual input, publication, hiding and correction affect public projection |
| Duplicates/quality | /admin/jobs/duplicates and /review | duplicate-management, review issues | Suppress duplicate visibility; retain source identities |
| Reports | /admin/jobs/reports | management-reports; job_reports | Review bounded user/guest issues with versioned audit |
| Synchronization | /admin/sync | sync services, company schedules, sync_runs/workers | Company scheduling, queue actions and history; async ingestion/lifecycle |
| Bulk import | /admin/companies/import and batch/history | imports repository/worker | Explicit confirmed row work; idempotent company creation/results |
| Monitoring | /admin/monitoring | monitoring repository, snapshots and in-app alerts | Observe workers, source freshness, queue, quality and errors |
| Users/audit/settings | /admin/users, /audit-logs, /settings | admin service/repository, auth audit | Restricted account actions, last-admin protection and validated settings |
| Job Intelligence | /admin/intelligence and section/detail patterns | classification configuration/worker; taxonomy/skill/rule tables | Versioned classification, protected corrections and explicit backfills |

Source paths are complete in [04](04-CODEBASE-MAP.md); every REST operation is in [08](08-INTERNAL-API-REFERENCE.md). Shared Page, FeedbackNotice, RecordDetails, RowActions and useConfirmDialog compositions preserve loading/error states, focus and keyboard behavior. Handle 409 by reloading the current version; do not retry stale writes blindly. Do not publish on behalf of a source solely because extraction succeeded.

[Admin screenshot](SCREENSHOTS/admin-dashboard.png) and [companies screenshot](SCREENSHOTS/admin-companies.png) use dedicated fixture accounts. The navigation label planned metadata is historical copy; explicit routed modules above are implemented. New unknown routes still receive the designed not-found behavior.

## Insights (role and company rankings)

`/admin/insights` answers "which roles have the most jobs" and "who is hiring most". Day (24 hourly columns), Week (Monday to Sunday) or Month (day 1 to the last day), all in India time, with previous/next period buttons. Count by "Found by us" (`first_seen_at`, default) or "Posted by company" (`source_published_at`, else `first_seen_at`); the page says how many jobs have an exact posted time, a date only, or none. KPI cards, the jobs-per-hour/day chart, Popular roles (today, this week, this month, with counts) and role and company rankings for the chosen period, each with a change badge vs the same stretch of the period before. Role details and Company details (Overview tab) show a Hiring trend card with the same controls; Companies and Jobs by role show a Last 8 weeks sparkline per row. The role is `job_role_tags`. Code: `src/admin/insights/`, `server/admin/insights.ts`; charts use Recharts with colors from theme.css via CSS.

## Company registry sorting and job counts

The company list can be sorted by recently updated/added, company name A to Z or Z to A, jobs first discovered during the current 09:00–09:00 Asia/Kolkata window, and total tracked ATS jobs. “Jobs found (24h)” means first discovered by DirectApply during this fixed daily window; it does not mean the source’s posted-date field. Both counts are returned by the admin company-list API and are zero-safe in the UI.

## Choose roles for ATS imports

**Users.** The Users page has two views:
- **Customers** (default). You can suspend, restore or sign out a customer account, with a reason.
- **Administrators** (view only). Administrator accounts, including your own, can't be suspended or signed out from this page; the server enforces this with 403 `ADMIN_ACCOUNT_PROTECTED`. Administrator access changes use `scripts/admin-role.mjs`.

**Reviewing a flagged job.** Dashboard stat cards are clickable as whole cards. "Needs review" opens `/admin/jobs?view=review`, where each row lists up to two open issues and has a **Review** button. The job page opens with a checklist:
1. **Fix what's flagged.** Each item is marked "Blocks publishing" or "Optional". The actions are **Edit job to fix**, and for optional warnings **Mark as fixed** (resolve) or **Ignore** (dismiss). Each action uses the existing confirm dialog with a reason.
2. **Publish.** The single **Publish Job** button, disabled until nothing blocks publishing.

Issues already handled appear under "Review history" in the Overview tab.

**Job Intelligence layout.** The main tabs are Start here, Roles, Jobs by role, Titles without a role, Test a title and Skills. Jobs to check, Categories, Role families, Matching rules and Import and export are under "More". Start here explains the flow in three steps and has **Add a role** (`/admin/intelligence/roles?new=1` puts the cursor in the builder's "New role" box), **Titles without a role** and **Test a title**. Backfill, coverage, settings and activity are folded under "Technical details".

**Jobs by role.** `/admin/intelligence/role-jobs` shows jobs found in the last 24 hours, this month and all time (cards; the info icon shows how many have a role), then a table of every role with Last 24 hours, Last 7 days, This month, All time, Open now and Companies. Click a column heading or use **Sort by** (for example \"Most jobs in the last 24 hours\"); filter by role name, category and on/off. Filters and sort are kept in the address, so a view can be shared. A job counts on the day it was first found; the role is the one customers see (`job_role_tags`).

**Roles: visual builder.** `/admin/intelligence/roles` opens the role builder (`src/admin/intelligence/RoleBuilder.tsx`); the full table is at `/admin/intelligence/roles?view=table`. Three panels:

- **Roles (left):** search, an "Only roles that are on" switch, and title and skill counts for each role. Drop a job title on a role here to move it to that role.
- **Selected role (middle):** On, In onboarding and Import new jobs switches; "Job titles under this role", with a box to type one; "Skills". Drop anything on this card. Click a skill's label to cycle Core, Supporting, Rules it out. × removes.
- **Library (right):** "Titles without a role" (open job titles from the last 30 days that no role matches, with job counts) and "Skills". Drag onto the role, or press +.

Above them, **Add a role** takes a name, category and family; the slug comes from the name. Every change goes through the existing `/api/admin/intelligence/{roles,aliases,role_skills}` endpoints, with the same admin check, `expected_version` check and activity history. A title can belong to one role only; the builder tells you which role has it. Attached titles feed job matching (`compileRules` in `server/roles/title-tagging.ts`) for every role, including roles curated in `role-rules.config.ts`.

Open Job Intelligence → Roles, open a role, and set **Import new jobs for this role** under General. Save the role. UI/UX Designer and Product Designer are separate roles and can be switched independently. In the board’s Import Jobs dialog, choose **Preview import** for counts and up to three example titles per outcome. A partial response covers only extracted jobs. Import Jobs evaluates the current board again.

## Career source setup, 10 December 2026

In the board form, select a company and paste the career page. A recognized board URL fills the provider and identifier. For a corporate page, select the ATS and choose a discovered board if several match. Test the connection and save. Manual setup exposes identifier and region. Configure role classification and import eligibility under Job Intelligence.

## Top 100 company intake, 10 December 2026

Imported the 2026 Top 100 plan using the existing company CSV preview/confirm workflow. All 100 rows completed (39 created, 61 reused with no field overwrites). The import produced 83 configured boards (29 created, 54 reused) and 17 company-only profiles: 12 use providers absent from the current adapter registry, and 5 have a board identifier already owned by a different company record. Board ownership was preserved. Connection checks currently show 81 connected and 2 `RESPONSE_TOO_LARGE` retries (Palantir/Lever, Saronic/Ashby). See [the intake QA report](QA-REPORTS/TOP-100-TECH-HIRING-IMPORT.md) for coverage and boundaries.

Dashboard metric titles use one line with an adjacent information tooltip button. The dashboard heading does not repeat the metric help control.

The administrator account identity and menu appear in the persistent page header only. Desktop sidebar and mobile navigation drawer contain navigation and branding without a duplicate account block.

The dashboard ATS integration rows link to the company registry filtered by the selected ATS provider. The company filter uses configured company_boards records, so companies with multiple ATS connections appear under each configured provider.

The company table has a play action on each active company row. It queues a manual sync for that company’s enabled, connected ATS boards. Each ATS dashboard row has a separate play action that queues all enabled, connected boards for that provider across active companies; the worker processes the durable queue in the background. The existing provider row link still opens the filtered company registry.
