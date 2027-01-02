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

## Page width and tables (29 December 2026)

Durga: "use full width space", "not this, for all table and section", "don't put fixed width to pages", "keep last action column right aligned and give all remaining width to first column" and "give an option to drag column width and resize it". Then, about the Configured ATS boards table, where board names broke one letter per line: "for the first column, you can keep auto width, so whatever is left, that first column can take. For another column, you can fix the width. Also, for the first column, you keep the minimum width and implement this across all tables. Define table as a component".

- Every admin page is fluid: `.adm-main` in `src/admin/admin.css` is `width: 100%` with no `max-width`; only the page padding stays.
- **One table component, `DataTable`** (`src/admin/components/DataTable.tsx`, styles in `data-table.css`). Every admin table uses it (24 tables in 17 files, listed below); `scripts/check-admin-ui.mjs` (`npm run ui:check`) refuses the raw `@/components/ui/table` parts anywhere in `src/admin` except DataTable itself.
  - Columns are typed definitions: `{ id, header, cell, kind?, width?: number | "auto", minWidth?, align?, wrap?: "ellipsis" | "wrap" | "nowrap", actions?, title?, headerTitle?, sort?, rowHeader?, resizable? }`.
  - `table-layout: fixed` with a `<colgroup>`. One column is `auto` (the first unless another says so; a side by side comparison may mark two): it takes all the spare width and never goes under its `minWidth` (default 240 px).
  - Every other column has a fixed width, its own or the default for its kind: status/badge 140, number 110 (right aligned), date 180, provider 160, identifier/board/domain 220, sparkline 120, short text 180, long text 280 (wraps), actions 42 px per button + 26 (right aligned, one line).
  - Values never break mid-word. Identifiers, domains, URLs and short text stay on one line and end in "…", with the full value as the cell's tooltip; long text wraps at spaces.
  - The table is at least as wide as the fixed widths plus the auto column's minimum; on a narrower screen it scrolls sideways inside its box instead of squeezing.
  - Built in: selection checkboxes (optional header checkbox and per-row limit), expandable detail rows, empty, loading and error states, sortable headers (`aria-sort`), an accessible caption and region label, row dividers in `--border-subtle`.
  - Resizing: each fixed column but the last has a handle on its right edge (`role="separator"`); drag it, or focus it and press Left/Right for 16 px steps; double-click or Enter restores the default width; "Reset columns" under the table clears every width. A column never goes under its minimum (56 px, or its `minWidth`); its values end in "…" instead of spilling. Widths are kept in this browser's localStorage under `directapply.admin.columns:<path>:<table label>`; nothing is stored on the server.
  - The old per-page width rules (`width: 1%` columns, `data-tight`, `data-wrap` marking in the shared Table, the job, company and intelligence table widths) were removed; the shared `src/components/ui/table.tsx` is back to the plain shadcn parts.
- Tables on DataTable: Companies (registry), Configured ATS boards (Fetch methods and the company ATS tab), Fetch methods sheet, Add companies check results, Extracted postings, Jobs (stored jobs), job correction comparison, duplicate candidates, duplicate comparison, customer job reports, import runs, company imports and import rows, synchronization tasks and worker health, normalization rules, normalized postings, Users, Audit logs and the other records tables (Monitoring, Settings), Job Intelligence records, classification review, not-relevant flags, unmatched titles, jobs per role.
- Checks: `tests/admin-column-resize.spec.ts` (fixed layout, auto first column at least 240 px and the widest, handles only on fixed columns, drag, keyboard, saved after reload, nothing spills when narrow, restore, reset; every table on four pages is a DataTable and no cell is a one-letter column); screenshots of every admin page at 1536 and 1920 in `outputs/admin-table-fix/datatable/` with no cell spilling, no badge cut, no row more than twice the usual height and no table scrolling sideways.

## Manual job form (29 December 2026)

`src/admin/jobs/JobForm.tsx`. Fourteen fields: company, title, role, apply link, location, workplace type, description; then optional employment type, seniority, posted date, minimum and maximum salary, currency, salary period. The category follows the role. A draft or hidden job needs only the company and the title; publishing needs the first seven, and the form names what is missing. There is no separate normalization step. Notes and references saved on older manual jobs are kept when they are edited.

A fetched job opens the corrections form instead: changes are stored apart from the company's own values and need a reason.

## Period filter: Today, This week, This month, This year (29 December 2026)

Jobs, Companies, Dashboard (and the jobs list inside a company) have one shared filter: **All time** (default), **Today**, **This week**, **This month**, **This year**. Periods are calendar periods in India time (Asia/Kolkata, UTC+05:30) running from their start to now: today from 00:00, this week from 00:00 on Monday (the same day when today is Monday), this month from the 1st, this year from 1 January. The filter is a dropdown in the page title row, on the right (title left, controls right, wrapping on narrow screens; Durga, 29 Dec: no separate row). The dates covered show in small text under it, with the time zone ("Mon 28 Dec – Tue 29 Dec 2026, India time"; nothing for all time). Second choices sit beside it as dropdowns too: Jobs "Found by us / Posted on career page", Companies "All companies / With jobs <period>". Inside a company page (no title row) the Jobs dropdown sits right-aligned above the counts.

- **One helper**: `src/shared/period.ts` (`periodStart`, `parsePeriod`, `periodRangeLabel`); the server computes the start with it and binds it as a timestamp, so every page agrees. Tests: `node --experimental-strip-types --test src/shared/period.test.ts` (bounds) and `tests/admin-period-filter.spec.ts` (API counts against SQL, URL and remembered choice).
- **URL and memory**: the choice is `?period=week` in the URL; each page remembers its last choice in this browser (`localStorage` key `directapply.admin.period:<page>`), and opening the page without `?period=` restores it. Job tabs and stat-card links keep the period. UI: `src/admin/components/PeriodFilter.tsx`.
- **Jobs**: the list, the matching-jobs count and the four count cards cover jobs **found by us** (`first_seen_at`) in the period. With a period chosen, a switch "Found by us / Posted on career page" counts by `source_published_at` instead; jobs without a posted date are left out and a note says how many jobs found in the period have none. It combines with search, filters, views and sort. API: `/api/admin/jobs?period=&period_basis=found|posted`; `summary.period` = {key, basis, start, missing_posted_date}. Pending duplicate candidates count those detected in the period.
- **Dashboard**: All time shows four cards (Stored jobs, Published, Needs review, Companies). The card "Found <period>" (jobs first found in the period, India time) is added only once a period is chosen; there is no rolling 24-hour card (Durga, 29 Dec 2026: "dont show found 24 hour default").
- **Companies**: the four total cards stay; a fifth card "Added <period>" counts companies created in the period. The "Jobs · 24h" column becomes "Jobs · <period>" (jobs found in the period, manual jobs excluded) and "Most jobs" sorts by it. "Only companies with jobs <period>" keeps companies with at least one such job. API: `/api/admin/companies?period=&with_jobs=yes`; `summary.added_in_period`, `jobs_window` ("24h" or the period).
- **Dashboard**: cards become Found / Still active / Published / Needs review <period> (jobs found in the period) and Companies added <period>. Synchronization shows runs ok and failed in the period; Needs attention counts duplicate candidates detected and open alerts seen again in the period (customer job reports stay the open total); Recent activity shows only events in the period. ATS method rows keep their 24-hour status rule and add the period's runs ok and failed. Running, pending, next sync and system health are always "now".
- **Insights** has its own Day / Week / Month / **Year** dropdown, with the count-basis dropdown and previous / next dates, all in the title row; Year shows 12 monthly columns (January to December). Role and company trend cards use the same compact row.
- **Indexes**: `jobs_discovered (first_seen_at)`, `jobs_source_publication (source_published_at)`, `companies_created_order (created_at)` and `sync_run_history (completed_at)` already cover the date ranges; no migration was needed.

## Insights (role and company rankings)

`/admin/insights` answers "which roles have the most jobs" and "who is hiring most". Day (24 hourly columns), Week (Monday to Sunday), Month (day 1 to the last day) or Year (12 monthly columns, January to December), all in India time, with previous/next period buttons. Count by "Found by us" (`first_seen_at`, default) or "Posted by company" (`source_published_at`, else `first_seen_at`); the page says how many jobs have an exact posted time, a date only, or none. KPI cards, the jobs-per-hour/day chart, Popular roles (today, this week, this month, with counts) and role and company rankings for the chosen period, each with a change badge vs the same stretch of the period before. Role details and Company details (Overview tab) show a Hiring trend card with the same controls; Companies and Jobs by role show a Last 8 weeks sparkline per row. The role is `job_role_tags`. Code: `src/admin/insights/`, `server/admin/insights.ts`; charts use Recharts with colors from theme.css via CSS.

## Company registry sorting and job counts

The company list can be sorted by recently updated/added, company name A to Z or Z to A, jobs first discovered during the current 09:00–09:00 Asia/Kolkata window, and total tracked ATS jobs. “Jobs found (24h)” means first discovered by DirectApply during this fixed daily window; it does not mean the source’s posted-date field. Both counts are returned by the admin company-list API and are zero-safe in the UI.

## Choose roles for ATS imports

**Users.** The Users page has two views:
- **Customers** (default). Each row shows the name, email and sign-up answers: work type (Remote, Hybrid or Office), role and experience, in the words of the onboarding questions (2 Jan 2027). "Not answered" means the person has not finished the questions. The same details are at the top of the account page. You can suspend, restore or sign out a customer account, with a reason. The answers are read under each customer's own id (`withAnswers` in [server/admin/repository.ts](../server/admin/repository.ts)), so the row security on those tables stays as it is.
- **Administrators** (view only). Administrator accounts, including your own, can't be suspended or signed out from this page; the server enforces this with 403 `ADMIN_ACCOUNT_PROTECTED`. Administrator access changes use `scripts/admin-role.mjs`.

**Reviewing a flagged job.** Dashboard stat cards are clickable as whole cards. "Needs review" opens `/admin/jobs?view=review`, where each row lists up to two open issues and has a **Review** button. The job page opens with a checklist:
1. **Fix what's flagged.** Each item is marked "Blocks publishing" or "Optional". The actions are **Edit job to fix**, and for optional warnings **Mark as fixed** (resolve) or **Ignore** (dismiss). Each action uses the existing confirm dialog. Its reason, like the correction reason when you edit a job, is optional since 30 Dec 2026 (Durga: "make correction reason as optional"); left empty it is saved as "No reason given".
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
