# Evidence-based changelog

## 2 January 2027 · Logged-in jobs page without chips for the person's own answers

Durga: "if user already logged in dont need to show filter until he select it should be personalised", and "remove show all jobs for logged in user". See the Jobs page entry in [Customer application](14-CUSTOMER-APPLICATION.md). Cities named "Remote" (written so by some career pages) left the city list. Filters kept in the browser before this change are forgotten once. Not live until released.

## 2 January 2027 · Company pages were slow

Since the release of 13:29 UTC (one card per opening), a list filtered by company took 20 to 40 seconds on the live site, so company pages did too. `search.ts` now looks up the company first and filters by `j.company_id`: the same query took 0.5 seconds on the live database, against more than 45 before. Results are the same.

## 2 January 2027 · SEO, GEO and AEO plan

Live 2 January 2027, release `20270102141908-41201db290cd`. Role pages for every role in 19 places with dated answers, pay and questions; questions and links on company pages; four guides with live numbers and a RemJobs comparison; one count of jobs on every page; the plan's short addresses redirect. Also fixed: broken quotation marks in the homepage's "A real example". What was left out and why: [Public pages](SEO-PUBLIC-PAGES.md).

## 2 January 2027 · Phone: filter chips are in the Filters sheet

Durga: "In mobile don't show chips of filter, show on modal or bottom sheet which open on filter click". See [Customer application](14-CUSTOMER-APPLICATION.md). Desktop is unchanged. Live in release `20270102141908-41201db290cd`.

## 2 January 2027 · Fixes from Durga's test as a new user

Live 2 January 2027 13:29 UTC, release `20270102132130-b53f98cd4772`. Durga tested sign-up as a Frontend Developer, remote, 3 to 5 years, India, and asked for seven parts in order, plus "make onboarding a little gamify".

- **Sign-in:** `/login` has "Email me a code" next to the password. Sign-up asks the full name. After the code a new account is offered a password and can skip it (`/set-password?new=1`). Profile shows "Create password" or "Change password".
- **Questions:** role, work type (several allowed), country and city, experience; four questions, with the count of jobs left after each answer. The number on the matches, sign-up and `/welcome` screens is the `total` of the list the person opens afterwards, not every job ever found. With few or no jobs the screen says so. `GET /api/jobs/found` is no longer used by these screens.
- **Jobs page:** saved answers are the first filters and the filters stay after a reload. The Remote only switch shows its real state. Old jobs leave the screen while new ones load. Best fit first, then newest. Each card says where a remote job is open, how many places it has and why it is shown. Details: [Search and matching](18-SEARCH-MATCHING.md).
- **Save, hide, "Not relevant":** new buttons for signed-in people and `/saved`. Words of refused titles move similar jobs down (`server/customer/signals.ts`).
- **Job page:** description open, both dates, other open places, and related jobs of the same role from other companies only (`relatedJobs` in `job-detail.ts`).
- **Homepage:** the price in one line, newest real jobs, "Why not LinkedIn?", who it is for, and a table of what is free, in the trial and paid (`server/customer/homepage-jobs.ts`). `/pricing` has a working "Start free trial" for visitors. This replaces the 26 December rule of no prices and no jobs on the homepage.
- **Stay signed in:** a year on the same browser after the last visit, for customers only; administrators keep 7 days.
- **Daily job email:** built, then taken out again before any release (Durga, 2 Jan 2027: "for now"). No code or table of it is left.
- Migration `20270102010000_saved_jobs.sql` (`saved_jobs_v1`). Role rules changed, so stored jobs need the normal retagging after a release (21,378 jobs locally).
- `npm run dev:local` keeps every email in the local inbox.

## 2 January 2027 · Server clean-up

Disk 91% to 63% used. `release.sh` keeps 3 database backups instead of 10, and the server logs have size limits. Details: [Deployment](21-DEPLOYMENT-INFRASTRUCTURE.md).

## 2 January 2027 · Admin Users shows the sign-up answers

Durga: "show the user selection, like what kind of job he wants". The Customers list and each account page now show work type, role and experience next to the name and email, newest sign-up first. To keep the Manage button on screen, the list no longer shows the account role (always "user" here), Suspended and active sessions; they are on the account page, and the Status filter still finds suspended accounts. No database change. Not live until released.

## 2 January 2027 · Visits counted without cookies, PostHog only

Durga: "remove the cookie question and the cookies themselves ... Remove Google Analytics and use PostHog only". Not live until released.

- Everyone is counted on every page, including the homepage, `/jobs`, `/about` and the blog, which had no PostHog before, with referrer and UTM tags. Nothing is asked and nothing is saved in the browser.
- Events go through our own address, `/api/s` ([server/event-proxy.ts](../server/event-proxy.ts)). Only the sign-in cookie is left.
- Removed: Google Analytics, Tag Manager, the cookie question, screen recordings, click capture and the link between events and accounts. What they saved in browsers is deleted on the next visit.
- `/privacy`: "How we learn what to improve" and "Cookies" rewritten; the cookie button is gone.
- `tests/consent.spec.ts` is replaced by `tests/page-views.spec.ts`; its footer and address tests are now in `tests/public-footer.spec.ts`.
- Details: [Product analytics](ANALYTICS-POSTHOG.md).

## 31 December 2026 · Admin dashboard answers at once

The dashboard took about 1.5 seconds on every load: 17 method-card counts ran one after another and the sync counts (about 3 seconds) ran again every 30 seconds. The method cards are now one grouped count kept for 30 seconds, every dashboard part runs at the same time, and `server/short-cache.ts` gives a kept answer at once for up to 10 minutes past its time while one fresh query runs in the background. Tests: `server/short-cache.test.ts`.

## 31 December 2026 · New jobs clear review in minutes

Title-rule roles now count for publishing, the local AI defers role definitions to the quiet hours and checks tech titles a little more widely, and 10 career sites give each job its description and apply link. Details: [Job pipeline](JOB-PIPELINE.md). Not live until released.

## 30 December 2026 · Admin top header is white
 admin top bar (sidebar button and breadcrumbs) uses the card colour, white in light mode, instead of the page background (`src/admin/desktop.css`).

## 30 December 2026 · Only US, India and remote jobs are stored

New jobs that are not remote and whose every known place is outside the US and India are no longer stored; jobs with no readable country are kept. Details and measurements: [Job pipeline](JOB-PIPELINE.md). Not live until released.
## 30 December 2026 · Smart scan: read only what is new

Durga: "use etag then date filter ... build complete system which scrape less and still get last 24 hour posted jobs", then "once its done test and deploy". In the 24 hours before, scans made about 85,000 requests and downloaded 6.4 GB; SmartRecruiters alone made 48,179 requests, while reading all its lists takes about 1,900.

Live since 30 December 2026, release `20261230142551-0d1d5c5d7c31`.

- `server/sync/scan-plan.ts`: ETag for Greenhouse, Ashby and Teamtailor, a date filter for SmartRecruiters, an early stop for Workday, SuccessFactors and custom boards, a full list every 72 hours. Migration `20261230070000_smart_scan.sql` (`public.board_list_state`).
- Job pages are opened only for new, recent, role-matching jobs, on BambooHR too.
- New jobs are added when posted in the last 2 days (30 before), longer after a gap in full reads.
- A clean early stop or filtered scan now counts as a success for "overdue" boards; "outdated observations" counts from 4 days.
- Details: [Job pipeline](JOB-PIPELINE.md). Tests: `npm run test:smart-scan`.

## 30 December 2026 · Jobs deleted at 30 days, and sync logs

Local only: not committed, not deployed. Durga: "if a job is 30 days old delete it", open or closed, no re-check. Also 14 days of sync events and 30 days of run history. No full list is read again to look for closed jobs. On live, sync events grew by about 217,000 rows a day with 6.1 GB of disk free.

- Migration `20261230060000_retention_cleanup.sql` (`job_retention_v1`): the three settings, an index on job age, and the functions `prune_old_jobs` and `prune_sync_runs`.
- `server/sync/worker.ts` calls both in its maintenance step and clears old events and results in larger batches. Details: [Job pipeline](JOB-PIPELINE.md), [Workers](17-WORKERS-SYNCHRONIZATION.md).
- Deleted rows free space inside the database for reuse; the files on disk do not shrink by themselves.
- Tests: `npm run test:sync` (cases in `scripts/verify-sync-edges.mjs`).

## 30 December 2026 · Smart scan: read only what is new

Durga: "use etag then date filter ... build complete system which scrape less and still get last 24 hour posted jobs", then "once its done test and deploy". In the 24 hours before, scans made about 85,000 requests and downloaded 6.4 GB; SmartRecruiters alone made 48,179 requests, while reading all its lists takes about 1,900.

Live since 30 December 2026, release `20261230142551-0d1d5c5d7c31`.

- `server/sync/scan-plan.ts`: ETag for Greenhouse, Ashby and Teamtailor, a date filter for SmartRecruiters, an early stop for Workday, SuccessFactors and custom boards, a full list every 72 hours. Migration `20261230070000_smart_scan.sql` (`public.board_list_state`).
- Job pages are opened only for new, recent, role-matching jobs, on BambooHR too.
- New jobs are added when posted in the last 2 days (30 before), longer after a gap in full reads.
- A clean early stop or filtered scan now counts as a success for "overdue" boards; "outdated observations" counts from 4 days.
- Details: [Job pipeline](JOB-PIPELINE.md). Tests: `npm run test:smart-scan`.

## 30 December 2026 · Admin faster: shared counts, quieter refreshes, Ollama last

Durga: "my admin is so slow now" and "reduce the load". Both processors were 90 to 96% busy with a load of 14: 16 identical admin dashboard counts over every job ran at once, about 9 seconds each, and Ollama used most of a core.

- `server/short-cache.ts`: callers asking for the same slow count share one query while it runs and reuse the answer for a short time. Used for the jobs dashboard counts (60 s), data quality summary (60 s), synchronization statistics (30 s) and the Job Intelligence overview (30 s).
- The Synchronization page and Job Intelligence overview refresh only while their tab is on screen (overview every 30 s instead of 5 s).
- On scraper-1, `systemctl set-property`: directapply-web CPUWeight 300, directapply-sync and directapply-sync-priority 100, ollama CPUWeight 10 with CPUQuota 60%. The website comes first when the processors are busy and Ollama last. Stored under `/etc/systemd/system.control/`.

## 30 December 2026 · Review button for AI role suggestions

Durga: "After waiting for you, give a button called Review ... It's completely the same role form (add role form) ... we can autofill that." Each open suggestion under Job Intelligence, AI roles, has a Review button. It opens the Add role form filled in from the AI (name, definition), with category and family left for the administrator, On, Shown in onboarding and Import new jobs switches, and Approve or Reject. Approve creates the role and adds its name and example titles as its job titles, so stored jobs with those titles get the role in the background; Reject is the old Dismiss.

## 30 December 2026 · Clearer on/off switches in admin

Durga: "make them proper toggle now i have proplem as visiblity". The shared switch (`src/components/ui/switch.tsx`, used for role On, In onboarding and Import, and auto-publish) now has a white knob that sits left when off on a grey track and moves right on a dark green track when on, plus a focus ring for keyboard use. Before, the knob was grey on a lime track and hard to read.

## 30 December 2026 · The reason is optional when an admin reviews or corrects a job

Durga: "when someone review a job make correction reason as optional".

- The correction reason on the job edit page and the reason in the confirm dialog (publish, unpublish, hide, mark as fixed, ignore, bulk actions) are optional. Left empty, the server saves "No reason given", so the history still has a row (`reason()` in `server/jobs/management-validation.ts`).

## 30 December 2026 · New jobs in the administrator's Telegram

Live 30 December 2026, 12:05 UTC (5:35 PM India time), release `20261230115931-b8bb593beb25`, approved by Durga ("YES RELEASE"). Durga: "whenever a new job is posted, it should come to the Telegram as well" and "this for admin only".

- The web server sends each newly listed job once to one private Telegram chat. Off until the bot token and chat id are set. Migration `20261230030000_telegram_new_jobs.sql` adds two small tables.
- `npm run telegram:connect` links the chat by a link or a typed code, and keeps waiting when a connection to Telegram drops. The bot is connected and its test message was sent.
- The server had 1.3 GB free, too little for a release. With Durga's approval ("YES DELETE") the releases `20261228035257-ff7acaeb98b8` and `20261228044520-466394997cbc` and their database backups were deleted. 3.0 GB was free after this release; each release takes about 1.5 GB.
- Checks: `npm run test:telegram` on a throwaway database with a pretend Telegram, and the type check. On the live site the first real job message was accepted by Telegram at 12:09 UTC. Details: [New jobs in Telegram](TELEGRAM-NEW-JOBS.md).

## 30 December 2026 · SAP career sites by domain

Local only: not committed, not deployed. New board type "SAP Career Site (by domain)": the admin types the careers domain, for example careers.ey.com, and jobs in India are kept. How it works: [Extraction methods](EXTRACTION-METHODS.md).

- Migration `20261230040000_sap_career_site.sql` allows the type and adds `career_site_job_checks`. Run it before the release goes live.
- Live runs from this PC, nothing stored: Standard Chartered lists 1,037 jobs, 204 in India by link, and 37 matched a role and were read in one run. EY lists 9,911, 3,731 in India by link (its own search says 3,733), and 129 matched and were read in the first two runs of about 711 pages to read. HCLTech lists 13,467, its links name no city, and 64 of the 71 pages read in the first two runs were in India, of about 3,458 to read; its pages show no posting date. No site blocked these requests.
- Checks: `npm run test:career-site` 11 of 11; the admin form test on desktop and mobile; type check; the migration twice in a rolled-back transaction. In `tests/ats.spec.ts` and `tests/providers.spec.ts` 3 tests fail (each on desktop and mobile), and they fail without this change too: Greenhouse embed detection, the shared connection tester's Workday case, and the 9 AM IST posting date window. Not checked: a full worker run that stores jobs, and requests from the live server.

## 30 December 2026 · Rippling boards sync again

Local only: not committed, not deployed. Every Rippling board failed with HTTP 403.

- Cause: the fetcher called `ats.rippling.com/api/v2/...`, which sits behind a Cloudflare challenge (`cf-mitigated: challenge`) for anything that is not a browser. The fetcher now calls Rippling's public no-key API on `api.rippling.com`, with the same plain request and no attempt to pass the challenge.
- The list asks for `groupJobsByLocation=true`: one row per job with all its locations. Rippling's own board gives 425 jobs instead of 739 repeated rows, so its runs are complete and locations are no longer lost.
- Migration `20261230020000_rippling_public_api.sql` allows the new API address, keeps the old one valid, and moves saved Rippling boards to it. Run it before the new release goes live.
- Checks: `npm run test:rippling` 4 of 4; type check; the migration on a throwaway PostgreSQL; live runs of the app's own fetcher from this PC: Root (`joinroot`) 13 of 13 jobs with descriptions and dates, Rippling 425 of 425 (list only). Not checked: the live server's own IP and the other six boards.
## 30 December 2026 · Tech jobs only, without missing any

Live 30 December 2026, about 2:45 PM India time, release `20261230090605-18f917ed3d2e`. Durga: "if we catch a job with a non-technical title ... we should not store it", "I don't want to miss any tech job just because of some error and bugs", "construction is not technical ... just consider the IT one", and for AI roles "make it auto-publish. If still not, then give a button. Also, in the job table, give a button to unpublish any job".

- New listings with no import role are no longer all dropped: a clear tech word in any of nine languages always imports (`server/roles/tech-title.ts`), and Ollama decides maybe-tech titles. Jobs the rules are unsure about are kept when one candidate is an import role. Measured on 23 to 30 Dec live titles: 1,520 tech titles a week that were dropped before are now imported.
- New table `public.title_tech_checks` and an admin list "Possibly missed tech titles" (Job Intelligence, AI roles) with "This is tech" and "Not tech".
- After the AI sets a role, the company is scanned again soon so complete jobs publish; "Approve and publish" for the rest. The jobs table shows an Unpublish button on published jobs.
- Infrastructure Commissioning Manager (Construction) is no longer imported. Fixed a broken AI role name ("Level Backend Platform Developer") and the "Page not found" tab title on the AI roles page.
- `scripts/hide-non-tech-jobs.ts` hides old open jobs with no tech role and no tech word, with undo. Run on live 30 Dec 2026 at about 2:50 PM India time with Durga's yes: 15,327 jobs hidden (8,539 were published), batch `hide_non_tech_2026-12-30` in `public.jobs_visibility_backup`.
- Tests: `npm run test:roles` 38 of 38 (70 real tech titles must stay imported), `npm run test:sync` all checks, type check. Details: [Role rules](ROLE-RULES.md).

## 30 December 2026 · AI role mapping moved from Google Gemini to Ollama on our own server

Live 30 December 2026, about 08:14 UTC (1:44 PM India time), release `20261230081011-001165dc1535`. Durga: "can we use Ollama", "scraping and this one should go parallelly", "Remove the Google one and its logic" and "Test it and then deploy it, and also push it to GitHub".

- The Gemini step, its key script `scripts/deploy/set-gemini-key.sh` and its settings are removed. Google never ran: the key's project had no prepaid credit (HTTP 402).
- Ollama runs on the live server (CPU-only, `127.0.0.1` only, lower priority than scans) with the open `qwen2.5:1.5b` and `all-minilm` models. No key, no daily limit, no job data sent outside.
- The model only answers yes or no on the closest role, after a test on real titles showed that picking from a list put delivery drivers and store managers into tech roles. Unmatched jobs suggest a new role named after their cleaned title, with a one-sentence definition.
- It runs in its own loop beside the scans: new jobs within about a minute, the older backlog only from midnight to 7 AM India time. Details: [Role rules](ROLE-RULES.md).
- Tests: `server/roles/ai-classifier.test.ts` (6), `npm run test:roles` 34 of 34, `npm run test:sync` all checks.
## 30 December 2026 · New logo: "The Skip"

Local only: not committed, not deployed. Durga: "add new logo to website too".

- The new mark replaces the arrow in every header and footer (public pages, app, sign-in, admin): dark green on light backgrounds, lime on dark ones, with no box behind it.
- `favicon.svg`, `favicon.ico`, `logo.png` and the share image `og.png` are redrawn. New: `apple-touch-icon.png` for phone home screens. No words changed.
- PeerPush badge in the footer of every public page and app screen with the footer (Durga: "Add to footer"). The image loads from peerpush.com, so `public/_headers` allows that host for images.
- Details: [Design system](19-DESIGN-SYSTEM.md).

## 29 December 2026 · After payment, people land on the jobs home

Live 29 December 2026, 19:30 UTC, release `20261229192429-70385c5975fa`, approved by Durga ("deploy and push the code"). Durga: "after payment user is redirecting to profile but her eshould redirect to home".

- Checkout returns to `/explore?billing=done` instead of the profile. The confirmation messages moved there with it; a failed payment now says so. Details: [Payments](PAYMENTS-DODO.md).
- Job cards: once a customer opens a job from its card (View job or the title), the card and its button turn a little grey, like a visited link. Durga: "if user clicked on apply button of any card make it a little grey". Kept per account in that browser only (`src/lib/customer/opened-jobs.ts`, last 1,000 jobs); nothing is sent to the server.
- Tests: `tests/billing.spec.ts`, `tests/onboarding.spec.ts`.

## 29 December 2026 · AI role check on the free Gemini Flash tier, with new-role suggestions

Live 29 December 2026, about 18:05 UTC, release `20261229175335-680a22197bb6`. Durga: "add gemini flash for now" and "also if we found new role it should define it".

- The AI role check can use Gemini (`ROLE_AI_PROVIDER=gemini`, `GEMINI_API_KEY`), 20 titles per request, at most 500 requests a day by default. On live 3,425 open jobs wait for a role (29 Dec), about 170 requests.
- An AI role now counts as the job's role for review and auto-publishing (before, it only changed what customers filter on). Its review reason clears at once; the job publishes at its board's next scan.
- When no role fits, the AI names and defines a new role. Suggestions are saved in `public.role_suggestions` (migration `role_suggestions_v1`) with a job count and example titles, and listed with `npm run roles:suggestions`. Nothing is created automatically.
- Only role mapping, and only for jobs in review with no role (Durga: "it should be only use for role mapping and job which needs to review for now").
- Admin: Job Intelligence, "AI roles" tab with the suggested roles (Dismiss) and the latest jobs whose role was set by the AI (Durga: "also define the ai role in admin").
- The key is saved on live in `/etc/directapply/worker.env` (29 Dec, 17:5x UTC; not printed anywhere). Google currently refuses it: its project is on prepaid billing with no credits (HTTP 402), so the step pauses until that is fixed.
- Tests: `server/roles/ai-classifier.test.ts` (4, in `npm run test:roles`, 32/32) and a new step 5b in `scripts/verify-role-tags.mjs`, which passes. Earlier steps of that check already fail on the committed code (stale role-rule expectations), unchanged here.
- Details: [Role rules](ROLE-RULES.md), "AI for unclear titles".
## 29 December 2026 · Dashboard: no rolling 24-hour card by default

Live 29 December 2026, release `20261229163149-138de821f78b`. Durga: "dont show found 24 horu defual it should come when user choose today and also with which timezone we are checking".

- All time shows four cards; "Found <period>" appears once Today, This week, This month or This year is chosen, and links to the jobs list for that period.
- The dates under the period filter now end with ", India time" (Asia/Kolkata), instead of only in a tooltip.
- Test: `tests/job-management.spec.ts (rolling 24-hour KPI test now checks both views).

## 29 December 2026 · Unneeded job fields removed, 14-field manual job form, no per-scan id log

Live 29 December 2026, 15:47 UTC, release `20261229154057-a0a2106f0f06`, branch `release/seo-gaps`. Run on live after it: `scripts/trim-job-source-data.mjs --apply` trimmed 29,097 saved jobs (245 MB of text, 49 deadlines kept), then `vacuum full` took `job_source_payloads` from 541 MB to 212 MB. Durga: "Keep only the required one or important one. Whatever can be removed, just remove."

- No longer collected, saved, shown or correctable: team, the provider's second (internal) job id, contract type, working hours, and the provider's whole record. Of that record only the last day to apply is saved (Greenhouse `application_deadline`, Recruitee `close_at`), because job pages show it. Details: [Job pipeline](JOB-PIPELINE.md), "Fields we keep".
- The columns stay (no migration) and are written empty, so older values clear when a job is next saved. Removing a field never marks a stored job as updated.
- The manual job form asks for 14 fields in one step; a draft needs only the company and the title. Corrections to fetched jobs work as before. Details: [Admin application](13-ADMIN-APPLICATION.md).
- Matching no longer gives a contract job with full-time hours a partial score for people who want full time.
- The sync worker no longer writes `public.sync_observations` (the ids every scan saw). Nothing read it, and it was the largest table on live: 3.2 GB of 7.5 GB.
- `scripts/trim-job-source-data.mjs` trims what is already saved (dry run unless `--apply`). Not run on live.
- Tests: `ingestion`, `job-management`, `providers`, `normalization`, `extraction` updated, with new tests for the trimmed record, the clean-up and the short form. 13 other tests in the job, ingestion, provider, normalization and synchronization files fail the same way on commit 3e236c9: they expect posting date rules or page parts that changed earlier. Two `desktop-admin` tests (collapsed sidebar, admin tables) are among the known ones listed below. At phone size the manual form test fails before and after this change because the test click does not reach the save buttons; the form itself lays out without overlap at 412 px.

## 29 December 2026 · No free trial, plan cards side by side, no cookie banner

Live 29 December 2026, 15:47 UTC, release `20261229154057-a0a2106f0f06`, branch `release/seo-gaps`. `FREE_TRIAL_ENDED_AT` is 29 Dec 2026 16:00 UTC. Durga: "also remove 7 days free trail we are not giving any free trail now", "from landing page and all other pages"; "show plan card side by side where show mobnth one is recommended"; "remove cookinmg and whiote space afgter footer".

- Accounts created from `FREE_TRIAL_ENDED_AT` on get no free trial; running trials last until their date. **Set that constant to the release time when this goes live.** Details: [Payments](PAYMENTS-DODO.md).
- Every mention of the trial is gone from the homepage, pricing, terms, refund policy, job pages, guides, comparisons and llms.txt. The homepage buttons say "Find jobs"; the notes "No credit card" and "Cancel anytime" under the hero button are gone. Only people whose trial is running still read about it.
- Monthly and Weekly are side by side from 640 px; the badge on Monthly says "Recommended" (was "Best value"). `/welcome` is wider (`max-w-2xl`) so both fit, and on phones the room for its button bar is inside the footer.
- The cookie question no longer opens by itself, only from `/privacy`, whose text now says so. PostHog and Google Analytics stay off without a yes. Details: [Google Analytics](ANALYTICS-GOOGLE.md).
- The empty band under the footer was the space kept for that box. A page shorter than the window keeps its footer at the bottom.
- Tests: `billing`, `seo-pages`, `consent`, `customer-completion` updated; `consent.spec.ts` also checks the footer at 1440 x 6000 and 2560 x 1300.

## 29 December 2026 · One admin table component and light borders from the primary colour

Live 29 December 2026, 15:47 UTC, release `20261229154057-a0a2106f0f06`, branch `release/seo-gaps`.

- Durga: "for the first column, you can keep auto width ... for another column, you can fix the width ... the first column, you keep the minimum width ... Define table as a component", and "I want a light gray ... from the primary color ... a light gray-green", "Define this as a component or token".
- New `src/admin/components/DataTable.tsx`: fixed layout from a colgroup, one auto column (default the first, at least 240 px), fixed widths by column kind, one-line values with "…" and a tooltip, selection, detail rows, empty/loading/error states, sortable headers and column resizing (saved per page and table). All 24 admin tables use it, including Configured ATS boards, where board names broke one letter per line. `npm run ui:check` refuses raw table parts in admin. The earlier content-sized column rules and the resize code in the shared shadcn Table were removed.
- Borders: `--border-subtle`, `--border` and `--border-strong` in `src/theme.css` are mixed from `--primary` (light: #d2ddd2, #c0d3c5, #58886f at 4.07:1 for fields). `--line` and `--input` alias them; hover and chosen states use `--primary`; ink borders in buttons, choice cards, tabs, cards, customer pages and public pages became tokens. `scripts/check-design-tokens.mjs` refuses ink, black or hex border colours in CSS and in class names. See 19-DESIGN-SYSTEM.md, Borders.
- Evidence: `outputs/border-colour/` (before and after) and `outputs/admin-table-fix/datatable/` (every admin page at 1536 and 1920).

## 29 December 2026 · Admin period filter: Today, This week, This month, This year

Live 29 December 2026, 15:47 UTC, release `20261229154057-a0a2106f0f06`, branch `release/seo-gaps`.

- Jobs, Companies and Dashboard have one filter: All time, Today, This week (from Monday), This month, This year, in India time, from the period's start to now. The dates covered show beside it; the choice is kept in the URL (`?period=week`) and remembered per page.
- Jobs: list, count and cards cover jobs found in the period, or with "Posted on career page" the career page's posted date (jobs without one are left out, with a note saying how many).
- Companies: an "Added <period>" card, "Jobs · <period>" column, "Most jobs" sorts by it, and "Only companies with jobs <period>".
- Dashboard: cards, sync runs ok/failed, Needs attention, Recent activity and per-method runs follow the period.
- Insights: a Year view with 12 monthly columns.
- One helper `src/shared/period.ts`; existing indexes cover the date ranges (no migration). Details: [Admin application](13-ADMIN-APPLICATION.md).

## 29 December 2026 · Admin tables: first column takes the spare width, actions on the right, resizable columns

Live 29 December 2026, 15:47 UTC, release `20261229154057-a0a2106f0f06`, branch `release/seo-gaps`. Durga: "keep last action column right aligned and give all remaining width to first column", then "give an option to drag column width and resize it".

- Every admin table: columns other than the first are as narrow as their content, the first takes the rest, and the last (actions) is right aligned. Long-text columns wrap at 200 px or more; on smaller screens headers wrap, then the table scrolls sideways.
- Every admin table header can be dragged to resize (or Left/Right on the focused handle); double-click fits, "Reset columns" clears; widths are kept per page and table in the browser. Details: [13-ADMIN-APPLICATION](13-ADMIN-APPLICATION.md), "Page width and tables".
- Checked: new `tests/admin-column-resize.spec.ts` passes; 20 admin pages at 1280, 1536, 1920 (`outputs/admin-table-fix/`); ui:check 0 admin violations; tsc clean. The same 3 admin layout tests as before fail for reasons outside this change (dashboard "About Synchronization" button removed on 27 Dec; two sidebar tests).

## 29 December 2026 · Admin portal: full width, no overlapping table columns

Live 29 December 2026, 15:47 UTC, release `20261229154057-a0a2106f0f06`, branch `release/seo-gaps`. Durga: "fix this overlapping of column in table and use full width space, for admin portal", then "not this, for all table and section" and "don't put fixed width to pages".

- Every admin page now uses the full width (no max width). Admin tables size columns to their content and scroll sideways when the screen is too narrow, so badges and text no longer run into the next column.
- Jobs table shows method names ("SAP SuccessFactors") instead of ids. Details: [13-ADMIN-APPLICATION](13-ADMIN-APPLICATION.md), "Page width and tables".
- Checked: 20 admin pages at 1280, 1536, 1920 (`outputs/admin-table-fix/`), ui:check 0 admin violations, tsc clean. In `tests/desktop-admin.spec.ts` and `tests/admin-foundation.spec.ts`, 13 pass and 3 fail: the tables test stops at the dashboard looking for an "About Synchronization" button that the 27 Dec dashboard change removed, and two sidebar tests fail on navigation not touched here.

## 29 December 2026 · Fewer jobs held for review: remote or a known country is enough

Live 29 December 2026, 15:47 UTC, release `20261229154057-a0a2106f0f06`, branch `release/seo-gaps`. The data scripts were only dry-run on live (they wait for Durga's yes): `renormalize-locations.mjs` would give 8,582 of 27,950 open jobs new locations; `backfill-ats-boards.ts` finds 11 companies with an ATS link and no board, and `--waiting` 20 Not verified boards to retest. Durga: "fix all … if we get country or remote then publish it; if job is remote then don't check country or city", then "remove city strict rule".

- Location rule: a job publishes when it is remote or any location has a country. The city list is never required; it only helps find a lone city's country. US states and Canadian provinces give the country ("Rollins Fork, VA", "Toronto, ON"). Details: [JOB-PIPELINE](JOB-PIPELINE.md), "Location rule".
- Review count: jobs of inactive companies are no longer counted or listed as needing review. Nothing about them changed.
- SmartRecruiters: details only for new role-matching jobs and jobs missing a description, with a 120 s / 1,500-detail budget and the resumable cursor. SAP SuccessFactors: the job page gives the description, and the job page is the apply link. Details: [EXTRACTION-METHODS](EXTRACTION-METHODS.md).
- Local database: `scripts/renormalize-locations.mjs` re-read the locations of 21,377 open jobs never edited by an admin (6,463 rewritten over 2 passes) and refreshed every open job. Under the old rule 0 drafts passed the location check; now 2,058 drafts are ready for their company's next sync run to publish (the local sync worker is not running, so none were published yet), and 190 drafts of active companies stay held for location. Drafts counted as needing review went from 8,817 to 3,395.
- Live estimate (read-only): of 4,770 drafts from active companies, about 2,571 would pass the location rule (0 under the old rule), 274 stay held for location, 1,474 lack a description or apply link, 451 have no matched role. The 6,456 drafts of inactive companies leave the review count.
- Tests: `tests/location-rule.spec.ts` (7), `tests/detail-selection.spec.ts` (3); `tests/normalization.spec.ts` now expects "Boston, MA" to be Massachusetts, US. 11 tests in ingestion, job-management, normalization-integration and providers fail the same way on a clean copy of the last commit.

## 29 December 2026 · A signed-in administrator only sees the admin site

Live 29 December 2026, 15:47 UTC, release `20261229154057-a0a2106f0f06`, branch `release/seo-gaps`.

- While an administrator is signed in, the homepage and every customer page go straight to `/admin/dashboard` (Durga). The password and email-link pages stay open. Guests and customers see no change. Details: chapter 16.
- Test: `tests/admin-home.spec.ts`.

## 28 December 2026 · Only one administrator

Live 28 December 2026. Database change only (`only_admin_v1`), run by hand on the live database; no release.

- Durga's account is the only administrator. The role was taken from the old administrator account, and its sessions were signed out. No account or data was deleted.
- The database refuses the role for every other account, also for `scripts/admin-role.mjs` and SQL. How it works and how to move to another email: chapter 16, "Only one administrator".
- Checked live: giving the old administrator the role is refused (42501, rolled back). `npm run test:only-admin` passes (7 checks).

## 28 December 2026 · Every public page open to search engines

Live 28 December 2026, 04:59 UTC, release `20261228044520-466394997cbc`, branch `release/index-fixes`.

Durga forwarded a Search Console notice (noindex, duplicate with another canonical, redirect) and asked for every public page to be indexed.

- `/explore` and `/companies` are `index, follow`, in `/sitemaps/static.xml` and linked from the homepage's footer ("Newest jobs", "Companies"). A guest's plain address has the list in its HTML, with its data for the app, as job pages do. The list is kept for a minute, and up to 15 minutes while a new one loads, so the page doesn't wait for the query each time.
- A search or filter of those two (`?q=`, `?role=`) is `noindex, follow` with the plain address as canonical, so there is no endless number of addresses. Campaign tags such as `utm_source` don't count as a search.
- Company pages are indexed from 1 open job (was 3), and a role's own page from 1 job (was 5). Role pages with a place or level still need 5.
- `/index.html` and `/home/index.html` go to `/` (301). They were copies of the homepage; the first had no canonical.
- Job pages say the place in the title and description: "Data Engineer at Acme, London", "London and 2 more places", "Remote, India (Pune)" (`jobDocumentTitle`). Of 424 groups of jobs with the same company, title and text, 397 now have a different title for every job. Heading, address and canonical are unchanged. The line under the heading is the same in the server's HTML and the app (`src/shared/job-location.ts`), without doubled names.
- Pages of closed jobs took 8 s or more: the query for similar open jobs read every open job's stored text. It ranks on ids first now; the same four jobs in 1.2 s on the live database.
- The scan log cleanup finds old runs through an index. It read all 21 million rows of `sync_observations` each time and found nothing, because nothing is 90 days old before 9 March 2027. No new index, and the same rows are deleted as before.
- Left out on purpose: sign-in, account, onboarding and admin screens, closed jobs, and companies and roles without open jobs. Redirects from `www` and `http` are right as they are.
- Tests: seo-pages, billing, public-search, customer and customer-completion pass on desktop and phone, `test:sync`, `test:listing`, `test:customer`, and `npm run test:runtime` (19 checks). The 4 tests in customer-discovery fail on both, the same way without this change.

## 28 December 2026 · Admin forgot password at /forgot

Live 28 December 2026, release `20261228035257-ff7acaeb98b8`.

- `/forgot` resets an administrator's password by email and returns to `/admin/login`. The admin login page no longer shows "Forgot your password?" (Durga).
- Tests: `tests/admin-forgot.spec.ts`, auth, auth-design, admin and seo-pages pass.

## 27 December 2026 · A short job page without Premium

Live 27 December 2026, release `20261227050112-b35d21abed02`.

- Guests and Free accounts now read about two lines about a job, for example "Example has a full time opening for Senior Designer. Remote, only for people in the United States." (Durga). Title, company, place, work type, job type, level, department and found date stay.
- Locked for them: the full description, pay, skills, visa line, posted date, last day to apply, contract type, working hours, and the link to the original. The page lists these under "Full job details". The trial and Premium see everything as before.
- Locked too: the company's website, careers page and LinkedIn links, on job and company pages, because they led around Premium. The line "You can still check their official career page directly." shows only with the link.
- All of it is left out on the server: not in the API, the job lists or the page's HTML. Search engines get the same short page.
- Every open job keeps the "Apply with Premium" button. It leads to sign-up (guests) or the plans (Free accounts), never to the job.
- Share is now a white icon button next to Apply, both in one line on phone and desktop, for everyone. The price and trial text under "Apply with Premium" is gone, and the company card in the green header is white (Durga).
- Job page, five clean-ups (Durga): no "Role details" box, no "About company" box (the company card opens the company page, which has the website and careers links), no place tag when the line above already says it, no "Last checked", and the link to the role page is now at the bottom, also in the server's HTML. Contract type and hours moved from the box to the tags at the top, so Premium still shows them; only "Field" is gone.
- Matches screen and `/welcome`: the number is every job ever found for the picked roles, open or closed, without the work type, experience or date (`/api/jobs/found`). It was the open jobs that fit all the answers, and this week's on `/welcome`. The sign-up title no longer has a number, and the event `weekly_count_viewed` is gone.
- Sign-up progress circle counts answered questions: 0% until a role is picked (was 33% with nothing picked).
- Homepage: no grey band between the green "How it works" section and the white testimonials (Durga).
- New local command `npm run dev:plans` with `/__preview` to see the site as a visitor, Free, trial or Premium account (PAYMENTS-DODO.md).
- Changed texts, now saying "full details and apply link": the plan list and line on `/pricing`, the refund policy, Terms, the plan box in the profile, the homepage question "Is it free?", the comparison pages and `llms.txt`.
- Tests: billing, seo-pages, public-search, onboarding and customer-completion pass on desktop and phone; runtime check 19 of 19.

## 26 December 2026 · The apply link is only for the free trial and Premium

Live 27 December 2026, release `20261227050112-b35d21abed02`.

- Durga: "free user can see jobs only". The rule that opened the apply link to everyone after 2 days is gone, with `src/shared/apply-access.ts` and its countdown. Guests and Free accounts see every job without its link, on screen, in the API and in the page's HTML.
- Job pages carry no JobPosting data any more, and the Google Indexing API stays off (`JOB_PAGES_HAVE_JOB_DATA`). Pages stay open to normal search. See [Public pages](SEO-PUBLIC-PAGES.md).
- Changed texts: the bottom bar, the job page, the plan box in the profile, `/welcome`, `/pricing`, Terms, Refund policy, the homepage questions "Is it free?" and "Why do I need Premium to apply?" (was "Why do I have to wait 2 days to apply to some jobs?"), How it works, the guide to design job sites, both comparison pages and `llms.txt`.
- Tests: billing, seo-pages, public-search, onboarding, customer-completion, auth-design and design-system pass on desktop and phone; runtime check 19 of 19. `customer-completion.spec.ts` now expects the quiz after sign-in. `customer-discovery.spec.ts` still fails its 4 old tests.
- Checked at the same time: the scan schedule did not change. Every active company at least every 24 hours; grades A, B and C every 4, 8 and 12 hours by default.

## 26 December 2026 · Job cards on the matches screen

Live 27 December 2026, release `20261227050112-b35d21abed02`.

- The 3 rows under "Newest for you" are now a stack of 3 job cards (Durga, with a picture for the style): one in front, the others tilted behind it (`JobStack.tsx`). Each card has the company, the full job title, the "New" label, and location, work type and found time as tags.
- Swipe or click the stack, press one of the dots, or use the left and right arrow keys on the dots. It never moves by itself. With 1 or 2 jobs it shows 1 or 2 cards; a single one has no dots.
- The welcome screen after sign-up keeps its rows (`JobRow`).

## 26 December 2026 · New testimonial section

Live 27 December 2026, release `20261227050112-b35d21abed02`. Hidden on the live site until `TESTIMONIALS` in `src/shared/reviews.ts` has real entries.

- Layout from a picture Durga sent, on white: three columns of cards at different heights, fading out at the top and bottom. A card has a quote mark, title, text, picture, name, job role and a small tag for the field. Without a picture it shows a plain person outline. No stars or rating.
- The columns move slowly and stop on hover and focus. With reduced motion, or fewer than 6 testimonials, they stand still. On narrow and touch screens the cards are one row to swipe.
- New line under the title: "From people who look for jobs with ApplyStraight."
- `npm run dev` fills it with 9 made-up testimonials in natural words, as Durga asked for the preview, with avatars drawn for this project. They live in `scripts/sample-testimonials.mjs`, which the live server never runs. Each is marked `sample: true`: the section then says "Sample preview", the live homepage leaves the entry out, and `npm run test:runtime` fails if one is in `reviews.ts` or on the homepage.
- The arrow on the guide cards is now the shared Phosphor icon; it was the last hand-drawn one.

## 26 December 2026 · "New" label on jobs

Live 27 December 2026, release `20261227050112-b35d21abed02`.

- A job shows a blue "New" label (`--new`, `Badge variant="new"`) for exactly 24 hours after we first found it (Durga), then the label goes by itself, also on a page that stays open. It counts from `jobs.first_seen_at`, not from the company's posted date, and a later scan of the same job doesn't start it again. Rule: `src/shared/new-job.ts`.
- Where: job cards (job list, company page, similar jobs), the rows on the matches and welcome screens, the job page and the job panel, and the role pages for search engines (`NewBadge.tsx`, `jobItem` in `seo-pages.ts`).
- When a company is added, all its open jobs are new to us, so they show "New" for a day, even if the company posted them earlier.

## 26 December 2026 · One icon set

Live 27 December 2026, release `20261227050112-b35d21abed02`. Rules: [Design system, Icons](19-DESIGN-SYSTEM.md#icons).

- Every icon in the homepage, public pages, sign-up, app and admin is now a Phosphor outline icon (Durga: one open source library with rounded, professional outline icons, "and use that one only across the whole app"). `lucide-react` is removed. `@phosphor-icons/core` is a development package; only the icons in the list are in the site.
- One line weight and three sizes, set in one place.
- Same meaning, same icon: links that leave the site had two different arrows and a typed "↗"; warnings had a clock or a triangle; "no jobs" had a compass, sparkles, a clock or a bag.
- Different meaning, different icon: Office no longer shares the company icon, and Normalization no longer shares the Filters icon.
- Dropped because they repeated the words beside them: arrows in buttons ("Unlock all the jobs", "Send code", "View job", pay buttons), the search icon in Search buttons, the globe beside website links, the envelope above "Check your email", and icons beside "About {company}", "Your preferences" and "Popular job categories". Admin stat cards no longer take an icon, because they never showed it.
- The red crosses and green checks in the homepage comparison are outlined instead of filled, and the checks on `/pricing` have no box, like on `/welcome`.

## 26 December 2026 · More white space in the sign-up journey

Live 27 December 2026, release `20261227050112-b35d21abed02`.

- `/welcome` (Durga: "looks so crowded add some whitespace"): 32px between its parts instead of 16px, more space around the title, inside the job rows and inside the trial and plan cards. Same words.
- The same rule on every screen from the role question to the welcome screen (Durga: "add some white space in onvboarding whole flow", "keep consistency"): 8px from title to hint and from label to field, 12px between the items of a group, 24px between groups and above and below the content of a card, 20px at the sides on phones. Rules: [Design system](19-DESIGN-SYSTEM.md#states-the-same-for-every-control).

## 26 December 2026 · White header in the sign-up card

Live 27 December 2026, release `20261227050112-b35d21abed02`.

- The top part of the sign-up card (questions and matches) is white instead of green, with a light line under it (Durga). The hint is grey like on the sign-up card, and the unfilled part of the progress circle is light green so it shows on white.

## 26 December 2026 · No Google button on the email step

Live 27 December 2026, release `20261227050112-b35d21abed02`.

- Sign-up: after "Sign up with email", the Google button is gone (Durga). A Back button at the top of the card shows both choices again. The line under the title is then "Your answers are saved.", because there is nothing left to pick. After a failed Google sign-in both choices show. `/login` still has Google and email together, because it has no choice step.

## 26 December 2026 · No footer on onboarding

Live 27 December 2026, release `20261227050112-b35d21abed02`.

- The onboarding screens (`/onboarding/*`: the questions and the matches) have no site footer (Durga). `/welcome` keeps it, because the plans are sold there and the pricing and policy links must be on that page (Dodo Payments review).

## 26 December 2026 · Job pages and company pages for search engines

Live 26 December 2026, release `20261226141838-41b1ef90f8ea`. Details: [Public pages](SEO-PUBLIC-PAGES.md).

- Job pages (Durga): our own summary first ("In short", with skills, posted date and a link to the original), then the company's full text folded under "Read full description". Both are in the server's HTML. The same in the job panel over a list. This shows the company's posted date to customers again on the job page (it was admin-only since 16 December); job lists still show only the found date.
- Fixed: when Google ran the page's scripts, the app could replace the job with an error and `noindex`, because `robots.txt` blocks `/api/`. The page now carries its own data.
- JobPosting: `validThrough` when the company gives a last day to apply, and no data after that day.
- Company pages (Durga): "{Company} jobs" with a first line about its open jobs, in search engines and `/sitemaps/companies.xml` from 3 open jobs. Visitors who are not signed in now get links to company pages too.
- Google Indexing API for new and closed jobs, off until there is a key. New table `google_indexing_log`.
- Tests that were out of date and are corrected: pay text with a dash and two job titles that the role rule doesn't list (`tests/customer-completion.spec.ts`, `scripts/verify-production-runtime.mjs`). The first test in `customer-completion.spec.ts` still fails at its last part: it expects the job page right after sign-in, but the app opens the quiz first.

## 26 December 2026 · Homepage hero

Live 26 December 2026, release `20261226141838-41b1ef90f8ea`.

- The Live badge says "13K+ pages checked in the last 24 hours" (`roundedCount`, rounded down to whole thousands, so it turns into "15K+" by itself once 15,000 are checked) instead of the new jobs of the week (Durga). The number is real: different boards in `sync_runs` with a completed or partial run in the last 24 hours, counted when the public job data reloads (about every 5 minutes) in `server/customer/seo-catalogue.ts`. On 26 December that was 13,460 of 13,587 active boards. The badge never shows a job count (Durga). If none were checked (a local copy) or the count fails, the file's own "13K+" text shows, so keep that number true.
- The headline has no background highlights any more: "fresh jobs." has a hand-drawn lime circle and "Apply straight" a yellow arrow line under it (`--sun`, `#ffd35c`, used only there). Same words (Durga).
- The hero button says "Start 7 days free trial" (was "See jobs for my role") and still opens the quiz. Under it, "No credit card" and "Cancel anytime" have clearly different icons in place of the three ticks: a card struck through, and a clock with a turn-back arrow, drawn as one set with the same size, line and colors (Durga).
- **Free trial (Durga):** a new account gets Premium for 7 days from sign-up, without a card, then moves to the free plan. Accounts from before 21 December 2026 13:00 UTC keep their 14 days. Accounts made between then and the launch count 7 days from their own sign-up. `FREE_TRIAL_DAYS` in `src/shared/premium-plans.ts`, `trialEndsAt` in `server/billing/dodo.ts`.
- **The $1 first week is off for now (Durga):** weekly is $5 from the first payment. One switch, `WEEKLY_INTRO_ENDED_AT`, brings it back. Checkout sends `trial_period_days: 0` for everyone; the Dodo product is unchanged.
- Texts that follow from this: homepage pricing and "Is it free?", `/pricing`, Terms, Refund policy, `/welcome`, the note under "Apply with Premium" for visitors, the guides' FAQ answer, `llms.txt` and the pricing description for search engines.
- The panel under the hero ("Browse jobs by role" with 20 role links, "See all roles", and 10 newest jobs) is gone, and nothing replaces it (Durga: "remove this cards no dynamic jobs"). "What you get" ("One list of open jobs, newest on top.", 5 cards with real job samples) and its menu link are gone too (Durga), so the homepage shows no jobs at all; the live count stays.
- "Why direct" ("Why not just use the big job sites?") and its menu link are gone (Durga): the new comparison says the same. The menu is now How it works, Pricing, FAQ.
- Job cards no longer show the lock chip "Free to apply in 6 hours" (Durga). The 2-day rule is unchanged, and the job page still says when the job opens for everyone, under "Apply with Premium" (`JobCard.tsx`). The countdown code on the cards and `apply_opens_at`, which nothing read, are gone too.
- "How it works, in 3 steps." has the hero's dark green background with light text and lines and lime step numbers (Durga); words and layout are the same (`.how`).
- Sign-up steps 2 and 3 (Durga): picking an answer moves on, so there is no Continue button, and Back is at the top of the box. An answer picked before is shown and can be picked again. Arrow keys never pick one, and a double click answers one question only. Step 1 keeps Continue, because several roles can be picked. This replaces the 23 Dec rule that only Continue moves on.
- Smaller sign-up box (Durga): on step 1 the job numbers, the "Numbers show every job…" note, the green "New … jobs show up every week" box and the visible "Search roles" label are gone. "Your role", "Work type" and "Experience" at the top right are gone. All steps have a narrower box (`max-w-lg`), a smaller title (`--public-flow-title`), the same gap under the green header, and smaller buttons, 44px on touch screens. `role_totals` and its query in `/api/jobs/filters` are gone, because nothing else read them.
- Sign-up progress (Durga): a circle with 33%, 67% or 100% replaces the bar and "Step 1 of 3" (kept for screen readers). A new start has nothing picked on steps 2 and 3.
- Matches screen (Durga): in the same card as the questions. Removed: "Your matches are ready", "N found this week", "Taken straight from each company's own careers page. You apply on their site." and "Change my answers" (now a small Edit button). "Sign up to see my jobs" is now "Unlock all the jobs".
- Phones (Durga): the main button of the role, matches, email and welcome screens stays at the bottom of the screen, above the keyboard and the cookie question. `/welcome` shows the 3 newest jobs as short rows without "View job"; the title opens the job.
- No prices on the homepage (Durga): the pricing section is gone, the menu's Pricing opens `/pricing`, and the "Is it free?" answer (page and search data) points to the pricing page. `/pricing` is unchanged.
- "Our rules" ("How we run ApplyStraight.", 3 cards) is gone, and so are the two checks and the "Find jobs" button under the three steps (Durga).
- "The problem" is now "The problem, and our fix" (Durga): two cards side by side, "Other job sites" with a cross on each of the three problems and "ApplyStraight" with a check mark on each fix, in the same order. The trial button is below them. The section is plain white, with red crosses and green checks (Durga). The three small drawings (late job, same job three times, You/Agency/Company) are gone. Fixes: "See it while it’s new", "One job, shown once", "Straight to the company".
- The strip "Tech and design jobs, read from company careers pages" with the 8 field tags is gone (Durga). The tags were not links; the FAQ still names the fields.
- Review strip with stars under the hero (Durga), empty for now: add real reviews to `src/shared/reviews.ts` and it appears. Never put made-up reviews, names or ratings there. The same file has `TESTIMONIALS`, longer quotes with optional stars, for a "What people say." section above the questions; it is also left out while empty (Durga). `npm run dev` fills it with clear placeholders ("Sample testimonial text goes here.") from `scripts/dev.mjs`, which the live server never runs; `npm run test:runtime` fails if one shows up in the production homepage.
- 5 role pages were linked only from that panel (data analyst, security engineer, engineering manager, forward deployed engineer, systems engineer). The first three are now in "Popular searches" in the footer of every public page. The last two exist only in the live role list (added in admin), so they are reached from "All roles" (`/jobs`).

Release checks for `20261226141838-41b1ef90f8ea`: runtime check 19 of 19; browser tests for billing, sign-in, sign-up, SEO pages and search passed except out-of-date tests: `customer-completion.spec.ts` (above), four in `customer-discovery.spec.ts` (they fail the same way on the release before) and one in `consent.spec.ts` (expects an "operated by" line that the pricing page did not have before either). `npm run lint` fails on style rules, unused imports and formatting.

## 24 December 2026 · One design system for the whole app

Live 24 December 2026, release `20261224072729-13b45eba5447`.

- The look of the public pages is now the design system of the whole product: sign-in, quiz, job list, job details, profile, settings, payment and all admin pages. Colors, fonts and states are set once in `src/theme.css` and `src/components/ui`. Rules in the admin css that fought the shared components are gone. Wording and features stay the same, except what is listed here.
- `/design-system` shows every control at rest, on hover, pressed, focused, chosen, off, loading and with an error (`src/DesignStates.tsx`), read from the app's own styles.
- Filters work the same on every page (`filter-panel.tsx`). Changed: the Companies page had its filters in a side column, and Job reports, Company import, Monitoring and Normalization had their own rows of fields; all now use the Filters button and panel.
- Filter buttons are white and search boxes very light grey (Durga).
- Phones: table rows become blocks with the column name beside each value, so admin lists need no sideways scrolling. Admin number cards sit two in a row.
- Footer (Durga): one design on every page, lined up on one left edge. All links stay. New: a one-line description, Find jobs, Sign in and Create account when signed out, and "All rights reserved".
- Homepage hero (Durga: more promising, conversion ready, readable): the background lines stay at the sides, the headline is in normal case with room around the two highlights. New words: "We check company careers pages every day and show you the newest jobs for your role.", button "See jobs for my role", ticks "Only 3 quick questions", "Free to look", "No agency ads".
- Every public page speaks as "we", the ApplyStraight team, and doesn't name Durga (Durga). The name stays on Terms, Privacy and Refund. About, the rules section, FAQ, How it works, guides and comparisons are reworded, and the hidden author of blog posts is ApplyStraight.
- Checked: 21 automated tests still fail, and the same 21 fail on the last commit.
- Share image, `logo.png`, `favicon.svg` and `favicon.ico` use the new look.
- Fixed: Job reports in admin never went past page 1. The Location filter no longer says "Nothing to pick yet." when Remote can be picked. "Fetch Methods" stays marked in the admin menu on "How each method works".

## 24 December 2026 · Less text, all-time role numbers, and fixes from using the site like a visitor

Live 24 December 2026, release `20261224072729-13b45eba5447`.

- Homepage (Durga): the headline highlights "fresh jobs" and "Apply straight" in lime; intros, cards, steps and rules are one line on a computer. The Free plan card is gone from the homepage and pricing page, so Premium's list starts with "Every open job, your matches and all filters". What people can do without paying is unchanged. `/jobs`, role pages, blog, About, How it works, pricing's intro and the quiz are shorter too. Articles, FAQ answers and policies keep their text.
- Quiz role step (Durga): the number on a role is every published job found so far, open and closed (`role_totals` in `/api/jobs/filters`, `server/customer/search.ts`), without drafts and repeats. The popular roles are still the ones with the most open jobs.
- Quiz: a refresh or Back keeps picked roles and the work type; Back from experience goes one question back; picked roles stay in sight while searching.
- Job panel over a list (`JobDetailsOverlay.tsx`): the browser's Back closes it and stays on the list (it left the list before); a refresh keeps it open.
- Header search: after Escape, a click in the box shows the suggestions again.
- Profile panels: the role and place lists stay open; a click outside no longer drops unsaved picks.
- Explore: when only this week is empty it says "No new jobs this week" with "Show older jobs" (it said "No jobs yet").

## 23 December 2026 · New design for the pages before sign-in

Live 24 December 2026, release `20261224072729-13b45eba5447`.

- Homepage, `/jobs` and role pages, job pages, About, How it works, blog, guides, comparisons, pricing, policies and the 404 page share one look, measured from the reference Durga picked (uxpilot.ai) and drawn in green: warm grey paper, dark green ink, a lime button, dashed frame lines, square white panels, uppercase Familjen Grotesk headings, Instrument Sans text and Space Mono labels (all open source, from Google Fonts). The words, jobs and mark are ApplyStraight's own. Spec: [DESIGN.md](../marketing-site/DESIGN.md) v13. An earlier version from the same day (v11) was never live.
- Content stays Durga's: the homepage keeps its text, lists and sections in the new look. New on it: the 10 newest jobs beside "Browse jobs by role" (moved up under the search box), one intro line above the rules, and weekly and monthly shown side by side with the pricing page's words. `scripts/check-homepage-text.mjs` lists every text a change adds or removes.
- The homepage headline is "Get fresh jobs. Apply straight to the company." (Durga; it was "Find fresh jobs"). The share image says the same.
- One main button on the homepage (Durga): "Find jobs" opens the quiz at `/onboarding/role` (role, work type, experience, then matching jobs). The search box with role suggestions made earlier the same day is gone. Other pages still use `/explore?pick=role`.
- "For your search" is off the homepage (Durga). In "Why direct" the ApplyStraight card stands out with a lime title bar and a green shadow.
- Claims that don't fit the product are gone (Durga): every "no card needed" (there is no free trial), "Takes about a minute", and pricing's "location and job type", which the quiz doesn't ask. The check times (every 4 hours, once a day) were compared with the scan schedule and stay.
- Pricing, policies and job pages change only while nobody is signed in (`.public-site`). The signed-in app, admin, sign-in and `/explore` are unchanged.
- The quiz, its results, sign-up, the emailed code and the plan screen (`/onboarding/*`, `/signup`, `/verify`, `/welcome`) have the same look, signed in or not (`.public-flow`). The quiz header has one link, "Sign in"; each screen opens at its top.
- Fixed: popular roles no longer disappear when you click or Tab outside the role card. The "Selected roles" view that replaced them is gone; picked roles stay marked in the list.
- Wording in that flow that didn't fit the product: "We'll send them to you" (there are no job emails) is "You'll see them at the top of your list"; "posted this week" is "found this week" (that is what is counted); "Checking thousands of company careers pages" is "Looking through jobs from company careers pages"; "as soon as companies post them" is "as soon as we find them"; "No card needed" is off the plan screen; "1 jobs" is "1 job".
- Pricing, policies and job pages keep their text.
- Addresses, titles, descriptions, structured data and the sitemap are unchanged.

## 23 December 2026 · Fixes from the test of the live site

Live 24 December 2026, release `20261224072729-13b45eba5447`.

- Pricing (approved by Durga): Premium is "for people who want to apply to new jobs first"; the plan a visitor picks is still picked after sign-up; the postal address is on the policy pages only.
- Cookie question: PostHog and Google Analytics start only after a yes. Details: [Google Analytics](ANALYTICS-GOOGLE.md).
- One job posted twice is listed once, the search box understands places, and an empty search says so. Filter counts follow the search. Company search no longer matches the middle of a web address. Details: [Search](18-SEARCH-MATCHING.md).
- Onboarding: Continue moves on, not the pick; design roles are among the popular roles; counts that cover close roles say "and similar". The homepage now names the questions onboarding asks.
- "Popular searches" has no empty or nearly empty pages (Bengaluru, remote India, remote UX designer); remote Europe, San Francisco and backend developer are new.
- Tab titles for sign-in, sign-up and password screens; company pages show the company's name while loading. The matches heading starts with a capital.
- `/jobs` and role pages have the app's header with the search box.
- Job page labels are "Role", "Field" and "Salary"; no salary row when there is none.
- Phone: the onboarding slide no longer makes the page wider than the screen for a moment.
- Tests: `npm run test:listing` (19 passed) and `tests/public-search.spec.ts` (4 passed) are new. SEO, onboarding, billing and sign-in suites pass, except tests that also fail or are outdated without these changes: 7 in customer-discovery, customer-completion and companies, the mobile 'several roles' test, two font checks that expect Inter, and test:worker, which stops at the confirm-email wording. First search after a cache reset, 10,000 jobs: 0.34 s before, 0.51 s now.

## 23 December 2026 · Links from the homepage to every page

- The homepage's footer now links the India post, the 3 guides and the 2 comparisons, which it didn't before. Every public page has the same links. No address redirects to the homepage. Live 23 December 2026 09:29 UTC, release `20261223091858-6570f4d409bb`.

## 23 December 2026 · SEO gaps

- Unknown addresses answer a real 404 with links, not the empty app page with 200. Private screens and `/admin` carry `X-Robots-Tag: noindex`; `robots.txt` lets search engines open the sign-in pages so they can read it.
- `/pricing`, `/terms`, `/privacy` and `/refund-policy` have their H1 and full text in the HTML, rendered from the React pages at build time (`scripts/prerender.mjs`). `/pricing` has Product data for the two plans.
- `/favicon.ico` (16, 32 and 48 px, from `favicon.svg`). Every URL in the static sitemap has a real `lastmod`.
- JobPosting: `validThrough` is gone (it was the last check plus 30 days, not a date from the company); a place without a country, and a remote job with no country at all, are no longer sent.
- Live 23 December 2026 09:29 UTC, release `20261223091858-6570f4d409bb`. `http` and `www` redirect to `https://applystraight.com` (308 and 301). Details: [Public pages](SEO-PUBLIC-PAGES.md).

## 23 December 2026 · Faster job pages

- Cause, measured on the live server (read-only): the related jobs query built the full card, with each job's large stored text, for about 2,900 candidates to show 6 (6.3 s on one frontend job). Since 28124eb the job page also waited for the role page catalogue (8.0 s) after every 5 minutes or admin change.
- `getPublicJobDetail` now ranks on ids and builds the card for the 6 winners only. Same jobs, order and content.
- The role page catalogue loads in the background and at startup; job pages never wait for it. Details: [Public pages](SEO-PUBLIC-PAGES.md). Trade-off: after a quiet spell, the first visitor to a role page sees the last loaded list.
- Tests: `npm run test:fast-jobs` (new) compares the old and new query on seeded jobs and checks the catalogue rules. Live 23 December 2026 06:37 UTC, release `20261223062415-88fa03a905da`. The same 15 jobs, opened one at a time: median 2.3 s before, 0.8 s after; slowest 6.3 s before, 1.3 s after.
## 23 December 2026 · Two plans: monthly and weekly

- Premium is $14.99 a month (picked first, "Best value") or $1 for the first week, then $5 a week (Durga). The one $19 plan and the 7-day free trial, below, never went live. `PREMIUM_PLANS` in `src/shared/premium-plans.ts` has every number; the homepage has them as plain text and `tests/seo-pages.spec.ts` fails when the two differ.
- Each plan is its own Dodo product: `DODO_PAYMENTS_PRODUCT_ID_MONTHLY` and `DODO_PAYMENTS_PRODUCT_ID_WEEKLY` replace `DODO_PAYMENTS_PRODUCT_ID`. The server refuses to start with only some of the settings.
- The $1 week is for an account's first plan only; other checkouts send `trial_period_days: 0`.
- `PlanPicker` on `/pricing` and `/welcome` replaces `PlanPrice`. The bottom bar, the job page and the profile now open `/pricing` to pick a plan instead of starting checkout.
- `/api/customer/billing`: `trial_days` and `trial_available` are gone, `intro_available` is new, `subscription.trialing` is now `subscription.first_period`.
- Tests: `billing`, `seo-pages` and `customer` on desktop and phone sizes. Live 23 December 2026 05:29 UTC, release `20261223051608-28124eb10120`.
- The old single plan is gone from the code (Durga). A Dodo product that isn't one of the two plans never gives Premium: its webhook is not saved, and an old record of one counts as no plan.
- A first payment that fails no longer uses up the $1 week, and the account can try again (it said "update your payment method" before). New column `customer_subscriptions.started_at`, migration `subscription_started_at_v1`.

## 23 December 2026 · Free trial kept

- The first checkout of an account starts with 7 free days, then $19 a month (Durga). `PREMIUM_TRIAL_DAYS` in `src/shared/premium-plans.ts` drives checkout, pricing, terms and refund copy.

## 22 December 2026 · Public role pages, answer pages, 2-day apply rule, one $19 plan

- New server-rendered pages (`server/customer/seo-pages.ts`, `seo-catalogue.ts`, `seo-content.ts`, `seo-html.ts`): `/jobs`, role, place and level pages, `/about`, `/how-it-works`, `/blog` and the India post, 3 guides, 2 comparisons, `/llms.txt`. Details: [Public pages](SEO-PUBLIC-PAGES.md).
- Job pages: canonical and sitemap URL are now the same slug; title, description, breadcrumbs and page text are in the HTML; JobPosting only from day 2, with `validThrough` and `directApply: false`. Closed jobs answer 200 with similar jobs for 30 days (not indexed), then 410.
- Company pages and `/explore` are `noindex`; no company URLs in the sitemap (Durga: role pages only).
- Sitemap index with static, roles and jobs files. The stale `public/sitemap.xml` is gone. `robots.txt` names the AI crawlers and no longer blocks the homepage's own CSS and JS.
- Homepage: Browse by role, live count in the HTML, FAQ data that equals the visible answers, tech and design wording. New `og.png` and `logo.png` (`scripts/make-share-images.mjs`).
- Company names are public; the apply link is Premium for a job's first 2 days (`src/shared/apply-access.ts`). One plan, $19 a month; `PlanPicker`, the week and 3-month plans and the discount codes are removed.
- Fixed while testing: the apply link of an early job was still readable in `description_excerpt`.
- Public copy rewritten in Durga's voice ("I", short plain lines, no dashes). The homepage's sample job cards are now filled with real open jobs (`fillSampleJobs` in `seo-pages.ts`), with neutral text when the database can't be read. "Early alerts" and "advanced matching" removed from the homepage, pricing and terms because no code does either.
- No dashes in our own job locations, pay and filters ("Remote, India", "USD 130,000 to 225,000"); the homepage's job pictures no longer repeat a job while there are enough.
- Tests: `billing`, `seo-pages` (new) and `customer` pass on desktop and phone sizes. These fail the same way on commit 15337ef: `customer-discovery` (4), `customer-completion` admin lifecycle, `auth-design`, `companies:81`, `onboarding:796` on phone, `verify-step15-completion`, and the later parts of `verify-production-runtime` and `test-worker` (their new public page checks pass). `customer-completion:170` now stops at a sign-in step that expects the old onboarding. `companies:717` failed on `.ins-nav` in the admin insights work, 15 px too wide at 320 px; the period label now shrinks and the test passes.
- Not committed or deployed.

## 22 December 2026 · HTML page (custom) method; run recipes; early stop

- New provider `html_page` ("HTML page (custom)"): careers pages read as plain HTML, JobPosting JSON-LD first, else CSS selectors; paging by page, offset or next link (≤20 pages); IDs from the link, a pattern or an attribute; ISO, relative and day/month dates. Job pages only for unseen, role-matching, non-stale jobs. Public-host check with pinned address, at most 3 same-site redirects, robots.txt obeyed. Admin "HTML page settings" with Detect (`POST /api/admin/ats/html-detect`) and an ATS hint when the page links a supported board. Migration `20261222040000_html_page_method.sql` (`html_page_method_v1`).
- Every method declares its run recipe (`runRecipes` in `src/shared/extraction-methods.ts`), shown on /admin/methods under "How a run works" and in [Extraction methods](EXTRACTION-METHODS.md#how-a-run-works-per-method-22-december-2026).
- Early stop: JSON API and HTML page boards with `sort: newest_first` stop paging at a page whose jobs are all listed or stale. Success with an incomplete snapshot (closes nothing; worker records it completed); `incremental.early_stopped` and `pages_skipped`. Off by default and for built-in providers.
- Tests: new HTML page and JSON API early-stop tests in tests/providers.spec.ts. Not committed or deployed.

## 22 December 2026 · Google Analytics and Tag Manager

- `public/google-tag.js` loads container `GTM-W6R6WKFP`, which carries Analytics stream `G-FRMW4Q0909`, on the homepage and customer app, only on applystraight.com (locally with `?ga_test=1`), never on admin. Privacy page and Cloudflare CSP updated. Details: [Google Analytics](ANALYTICS-GOOGLE.md).
- Not committed or deployed.

## 22 December 2026 · Board status model; Capgemini provider removed

- Board status (derived by `public.board_status`, migration `20261222030000_board_status.sql` / `board_status_v1`): Not verified, Verified, Connected, Disconnected. New column `sync_board_settings.last_fetch_ok_at`, backfilled from completed/partial sync runs and set by the worker on each completed or partial run. Identity edits also clear the fetch times.
- Fetching now takes every board whose test once passed (verified, connected, disconnected), so disconnected boards retry; not-verified boards are skipped (sync scheduling, run-now, per-method run, worker checks, manual fetch/import, monitoring counts).
- Admin: board badge, list filter (`status=not_verified|verified|connected|disconnected`), summary cards and provider breakdown use the four words; the save button for an untested board reads "Save as Not Verified". Method rows show one status: Connected while any page fetched in 24 hours, Disconnected only when all fetched pages failed. The earlier "Not tested" on every row came from a dev server still running the older server code (no activity field); the rows now fall back to board counts.
- Capgemini provider removed: adapter file, registry, allowlist host, job-page exception and legacy filters. Migration `20261222020000_retire_capgemini_provider.sql` (`retire_capgemini_provider_v1`) adds `*_no_capgemini` checks when no row uses the value. The JSON API Capgemini preset stays.
- Not committed or deployed.

## 22 December 2026 · JSON API (custom) method; Capgemini moved onto it

- New provider `json_api` ("JSON API (custom)"): one method for any careers page that loads jobs from an open JSON API. Each board saves its list URL, paging (none, page, offset), jobs array path, total path, field map and up to 5 skip rules in the new column `company_boards.source_config`. No per-company code. Details: [Extraction methods](EXTRACTION-METHODS.md#json-api-custom-22-december-2026).
- Safety: settings are validated (https, public domain name, no IP/port/login; plain dot paths only, `__proto__`/`constructor`/`prototype` refused). Requests for these boards resolve the host, require only public unicast addresses and connect to the checked address (`server/ats/public-host.ts`, `publicHost` option in `server/ats/http.ts`); other providers keep the fixed allowlist. Career discovery now uses the same address check.
- Capgemini: country job-search pages are detected as JSON API boards `capgemini-{country}` with a Capgemini preset that maps the feed exactly as the old adapter did. Migration `20261222010000_json_api_method.sql` (`json_api_method_v1`) adds the column and checks and moves existing `capgemini` boards and their job/run rows in place (guard triggers paused only for that update). "Capgemini (legacy)" stays readable but is no longer offered for new boards and is hidden on the dashboard with 0 boards.
- Admin: Add ATS Board has a JSON API settings section; Test Connection shows the count and the first 3 jobs as mapped. Method sheet on /admin/methods.
- Checks: tsc passed; admin UI check 0 violations (the app check still reports 5 in other threads' customer files PlanCard/PlanPicker); new JSON API tests in tests/providers.spec.ts. Not committed or deployed.

## 22 December 2026 · Rippling job details and a polite delay for Workday and Rippling

- `server/ats/extraction/rippling.ts`: boards with 150 jobs or fewer now fetch each job's detail from `https://ats.rippling.com/api/v1/board/{slug}/jobs/{id}` (the `/api/v2/...` detail path returns 404 on every board), 4 at a time with a 200 ms pause. Adds description (role + company HTML), posted date from `createdOn`, employment type and the pay range. Bigger boards (Rippling's own, 733 jobs) stay list-only so their content doesn't flip between full and partial runs.
- `server/ats/extraction/workday.ts`: 200 ms pause after each job-detail request.
- Method sheet updated. Checks: tsc with unused checks passed; `.local-checks/remote100/verify-new-methods.ts` passed (adds a Rippling detail run and a big-board run). Not committed or deployed.
- Note: the same day's live check found Cloudflare blocks the app's Node fetcher on ats.rippling.com, so these details only help once that block is solved.

## 22 December 2026 · Live check of Workday, Rippling and Gem boards from the server's fetcher

- No code change. Ran the app's own `extractJobs` (Node `fetch`, as the server does) against 11 boards, and the raw list APIs from PowerShell and a browser.
- Works: Salesforce Workday `salesforce.wd12/salesforce/External_Career_Site` (1,328 jobs; status `partial` because the 250 detail requests run out), Gem `gem` (1), `clarity` (4), `silkline` (4), `snout` (13). Gem endpoint `api.gem.com/job_board/v0/{slug}/job_posts/` confirmed. Ready to import: `outputs/ats-live-check/ats-live-check-import.csv`.
- Blocked for the server: Rippling (`ats.rippling.com`) shows a Cloudflare "Just a moment" challenge (403) to every non-browser client, even with browser headers; the slugs `rippling`, `opendoor`, `boom-supersonic`, `d-wave-quantum`, `anaconda` all work in a browser. Workday tenants behind Cloudflare (NVIDIA wd5, Adobe wd5, Intel wd1) answer Node with 429 while PowerShell gets 200 from the same IP a minute apart; Salesforce wd12 is not behind Cloudflare. The same 429 hits 6 of the 7 Workday boards in `outputs/remote-100/remote-100-import.csv` (Zillow passed), and Root's Rippling board there is blocked too. Not tried: changing the fetcher to get past these checks.
- Dell left Workday: jobs.dell.com redirects to Oracle Recruiting Cloud; the old tenant returns 422. List in `outputs/ats-live-check/ats-live-check-skipped.csv`.
- Checked only from this Windows machine (Indian residential IP); the hosted server's IP may be treated differently.

## 22 December 2026 · Insights: Day, Week and Month views in India time, popular roles

- `/admin/insights` now has **Day** (24 hourly columns), **Week** (Monday to Sunday, 7 columns) and **Month** (day 1 to the last day of that month) views, all in India time (Asia/Kolkata), with previous/next buttons to step back through earlier days, weeks or months. Replaces the old rolling Weekly/Monthly/Yearly view (12 weeks, 12 months, 5 years, UTC), which mostly showed empty history because jobs only go back to late November, and whose last point always dropped because the newest bucket was still filling.
- Hours or days still in the future are left empty instead of drawn as zero; the one in progress is drawn lighter. Columns instead of a line.
- **Count by** switch: "Found by us" (`first_seen_at`, default, exact to the minute for every job) or "Posted by company" (`source_published_at`, falling back to `first_seen_at`). The page states for the jobs on screen how many have an exact posted time, a date only (shown at 05:30, midnight UTC) and no posted date.
- Comparison badges compare with the same stretch before: today until now vs yesterday until the same time; a finished day, week or month vs the whole one before.
- New **Popular roles** card: top roles today, this week (Mon to Sun) and this month with job counts and totals. New API `GET /api/admin/insights/popular-roles?basis=`.
- API `GET /api/admin/insights`, `/roles/{id}`, `/companies/{id}` now take `view=day|week|month`, `offset` (0 = current) and `basis=found|posted`; responses add `range` and posted-date coverage counts. Sparklines are now India-time weeks. Role details and Company details Hiring trend cards use the same controls.
- Checks (cloud copy of the tree): eslint, tsc (unused), design tokens, admin UI check and prettier pass for the changed files; `vite build` passes. API tested on Postgres 16 with 4,000 synthetic jobs (hourly sum matched a direct count; bad view/offset rejected). Insights page checked in headless Chromium at desktop and phone width. Full `npm run lint` still fails on other, unrelated customer files (PlanCard, PlanPicker, QuizMotion, MatchesPage, OnboardingFlow, RolePrompt, EmailCodeAuth, tests/onboarding.spec.ts). Not checked against real data or production.
- Backups in `.claude-backup/2026-12-22-insights/originals/`.

## 21 December 2026 · Three Premium plans with a plan picker

- Plans (Durga, from a reference screenshot): 1 week $6, 1 month $15 the first month then $20 a month (picked first), 3 months $25 the first 3 months then $40 every 3 months. Catalog: `src/shared/premium-plans.ts`. Details and the Dodo setup still to do: [Payments](PAYMENTS-DODO.md).
- "Choose a plan" rows (`PlanPicker`) on the `/welcome` paywall and `/pricing`: radio, name, "% off" tag, crossed-out full price, the picked row outlined in the primary color; terms line, "Pay $15 →", "Secure checkout by Dodo Payments", "Billing details".
- Checkout takes `{plan}`; each plan is its own Dodo product (new optional settings `DODO_PAYMENTS_PRODUCT_ID_WEEKLY`, `_QUARTERLY`); the lower first payment is a Dodo discount code per plan (`DODO_PAYMENTS_INTRO_CODE_MONTHLY`, `_QUARTERLY`), sent only with an account's first plan. `/api/billing/status` and `/api/customer/billing` add `plans` and `intro_plans`; the summary adds `subscription.plan`.
- No free trial at checkout any more (`CHECKOUT_TRIAL_DAYS = 0`); the week plan takes its place. Unlock bar and job page buy the 1-month plan ("Unlock for $15").
- Pricing, terms and refund pages list the three plans. Tests: `tests/billing.spec.ts` (desktop and phone, 10 passing).

## 21 December 2026 · Onboarding quiz and matches screen

- Questions: role, then work type (Remote, Hybrid, Office), then experience (Fresher, 1–3, 3–5, 5+ years). The location question is gone. Tapping an answer moves on; a Continue button is there too, for coming back with an answer already picked.
- `/onboarding/matches` (MatchesPage) comes after the last question: the open-job count for the answers, then "Sign up to see my jobs" (visitors) or "Continue" right under the numbers, so nobody scrolls for it, then preview cards with no Apply button (`JobCard preview`).
- Signed-in people who just answered the last question go to the matches screen, not Explore (`onboardingRedirect`).
- Sign-up card: room between the two sign-up buttons and under them, so the terms text no longer overlaps on phone or desktop.
- `?experience=` on job search filters out jobs clearly not at that level.

## 21 December 2026 · Sign-up without a password; last-week count on the role screen

- Onboarding no longer asks email-code accounts for a password (`onboardingNextStep` never returns "password"; the server's PASSWORD_FIRST guard is gone). Tests set a password through `/api/customer/password` where they sign in with one.
- The role screen shows how many jobs for the picked roles were found in the last 7 days.
- The home page's "Find jobs" buttons open `/explore?pick=role`, where a visitor without a role is asked "What job are you looking for?" (Choose my role / Just browse). Tests: `tests/role-prompt.spec.ts`.
- Free trial changed (Durga: "7 days free trial no other option"): the first checkout of an account sends `subscription_data.trial_period_days: 7` to Dodo, so the card or UPI mandate is added at checkout, ₹0 / $0 is due today and $9 (₹864.94 in India, tax included) is charged after 7 days unless cancelled. The 14-day no-card trial now applies only to accounts created before 21 Dec 2026 13:00 UTC (`NO_CARD_TRIAL_CUTOFF`). `/api/customer/billing` adds `trial_available` and `subscription.trialing`. Pricing, plan card, unlock bar and job-page buttons say "Start 7-day free trial". Checked on a live checkout session (no payment): "7 days free trial", total due today ₹0.00.

## 21 December 2026 · Live Dodo payments on applystraight.com (release ca4dcc4)

- Dodo Live mode set up in the dashboard: product imported from test (`pdt_0NuYrilDC8UnwRFVqE29I`), webhook endpoint for `https://applystraight.com/api/billing/dodo/webhook`, Adaptive Currency and UPI already on.
- Live key and signing secret pushed from Durga's PC into `/etc/directapply/web.env` (see [Payments](PAYMENTS-DODO.md)); log shows `billing.enabled mode=live`.
- Released `20261221113232-ca4dcc4d24b7` (tag `release-20261221113232-ca4dcc4d24b7`). After deploy: web and sync active, /pricing 200, unsigned webhook 401, `/api/customer/billing/cancel` 401 without a session. A real purchase and refund is still to be done by Durga.

## 21 December 2026 · Dodo live-ready: UPI for India, cancel in the app, failed payments

- Durga: Dodo is approved and live; one plan, $9 a month, monthly autopay, no annual plan; Indians pay with UPI. `server/billing/dodo.ts`: checkout offers cards, UPI (`upi_intent`), Apple Pay and Google Pay, fills the billing country from `cf-ipcountry` when present, and sets a ₹2,000 Indian card-mandate ceiling; new `POST /api/customer/billing/cancel` and `/resume`; `payment.failed` handled; checkout refused (409 `PAYMENT_PROBLEM`) while a renewal is failing; the summary adds `can_cancel`, `can_resume`, `payment_problem`. `PlanCard.tsx`: Cancel Premium (confirm), Keep Premium, Premium (paused) with Update payment method. Test stand-in: `scripts/fake-dodo.mjs` (PATCH, control) and `/__fake-dodo/…` in `scripts/dev.mjs` (tests only). Details: [Payments](PAYMENTS-DODO.md). Backups: `.claude-backup/dodo-live-20261221/`.
- Needs Durga in the Dodo dashboard: Adaptive Currency on, the live product, the webhook with `payment.failed`, and the live keys in `.env`.

## 21 December 2026 · Released ee90785 to applystraight.com

- Pushed `ee90785` (Explore filters, job cards, job details, header, Dodo-ready policies, plus the earlier onboarding/paywall/trial work) to `origin/main`, after `npm run lint`, `npm run build` and `tests/customer.spec.ts`, `billing.spec.ts`, `onboarding.spec.ts` (all passing; the boxed account button was raised from 40px to 44px to meet the tap-target check).
- First deploy attempt failed: the server disk was full. 13 old release folders were deleted on Durga's approval (details in [Deployment](21-DEPLOYMENT-INFRASTRUCTURE.md)). Second attempt: backup `directapply-20261220192322-ee90785c3d4f.dump` (515 MB), build finished on the server after the SSH session dropped, `current` → `20261220192322-ee90785c3d4f`, web and sync services active, home, `/refund-policy`, `/api/auth/ok` and `/api/jobs` return 200, landing footer shows hello@applystraight.com. Tagged `release-20261220192322-ee90785c3d4f`.

## 21 December 2026 · Policies checked against Dodo Payments' website review

- Durga asked whether the refund, terms and privacy pages have everything Dodo asks for. Checked against Dodo's "Preparing Your Website" list (what you sell, pricing with interval, Terms, Privacy, Refund and Cancellation Policy, contact route, links on every page, HTTPS). Gaps found and fixed in `src/customer/LegalPages.tsx`, `src/components/customer/CustomerNavigation.tsx`, `marketing-site/index.html` and `styles.css`:
  - **Contact route:** Durga chose **hello@applystraight.com** as the public contact address (`BUSINESS.contactEmail`, replacing the personal Gmail address). It now shows in the app footer ("Contact us: hello@applystraight.com", mailto), in a new "Contact" column in the landing page footer (grid widened to 4 link columns), and in a new "Contact us" section on the Terms, Privacy and Refund pages, as well as in the "Last updated" business line and the profile's account-reopen link.
  - **Cancellation:** the Refund page is renamed "Refund and Cancellation Policy" (page title, header and both footers) and has a "How to cancel" section with the real steps (Profile → Your plan → Manage billing → cancel in Dodo's billing portal), what happens after, and an email fallback. Terms and Pricing name the same path.
  - **Terms match the pricing page:** Premium is described as the company and apply link for every job plus early alerts and advanced matching, with the 14-day no-card trial (it said only "early alerts and advanced matching" before). The outdated "sign-in codes are sent there" line now reflects password sign-in.
  - **Privacy:** new "Cookies" section (sign-in, sign-up progress, PostHog; no advertising cookies) and "How long we keep your data" (profile and preferences deleted within 30 days of a deletion request; payment records kept by Dodo as tax law requires).
  - Terms, Privacy and Refund pages are dated 21 December 2026. Checked signed-out at `localhost:5173/refund-policy` and the landing page footer. HTTPS can only be checked on the live server. The full checklist is in [Premium payments (Dodo)](PAYMENTS-DODO.md).

## 21 December 2026 · Explore: remove filters one at a time

- Durga: "instead of giving a clear all filter button, we will give a clear button with each filter … India ×, Full Time ×". `src/customer/ExplorePage.tsx`: the "Clear all filters" button is gone. Every applied filter now has its own chip with an × that removes only that filter (list labelled "Applied filters"): Remote, each country (name from the facets, falling back to `Intl.DisplayNames` so "IN" never shows), each job type, and Posted when it isn't the default This week. The existing role, search, category, city, company and salary chips are kept. The chip row shows whenever at least one chip exists. Checked: removing Full Time left Remote, India and This month in the URL and the badge went from 4 to 3.
- Durga: "keep apply button little blue gray, it should not be highlighted too much". The Filters panel's Apply button is now the soft accent style (`bg-accent text-accent-foreground`, pale blue-grey with blue text) instead of solid primary blue.
- Job details phone/tablet bar (Durga, screenshot: "one left aligned, the other right aligned, and give the spacing in between"): `src/customer/JobDetailPage.tsx` bottom bar is now `justify-between` across the full width: Share job at the left edge, Apply directly (content width, caption under it) at the right edge. The desktop sidebar keeps Share left + Apply filling the rest. Checked at 768×1024.
- Durga: "Continue on the company's website, remove this text from details page". Both captions under Apply directly ("Continue on {company}'s official website" in the sidebar, "Continue on the company's website" in the phone bar) are removed from `JobDetailPage.tsx`. The Apply button's aria-label still says it opens the official website in a new tab.
- Header account button (Durga: "put it inside the box like the filter"): `src/components/customer/CustomerNavigation.tsx` account menu trigger is now boxed like Explore's Filters button: outline, white card fill, grey border, 8px radius, 44px tall (the minimum tap target `tests/customer.spec.ts` checks), avatar + name + chevron inside.
- Follow-ups (Durga: "put one line before dropdown", "full line touch other too", "1px only same as other"): a divider sits between the name and the chevron. It spans the full box height (button `py-0`, divider `self-stretch`) and is drawn as `border-l border-border` on a zero-width span, so it renders at exactly the box border's width and colour.
- Search boxes (Durga: "reduce search grey color, now it's very dark, and add same border to search as well"): `src/components/ui/search-field.tsx` fill changed from `--muted` (#eef1f6) to the lighter `--background` (#f6f8fa), and the border from transparent to `--border` (same grey as the Filters and account boxes); focus still turns the border to the ring colour.
- Filters panel (Durga: "Pick what you want, then tap Apply. remove this line from filter popup"): the description under the "Filters" title is removed from `ExplorePage.tsx`; `SheetContent` gets `aria-describedby={undefined}` so Radix doesn't warn about a missing description (no console warning on open).

## 21 December 2026 · Job details: Share next to Apply

- Durga: "keep share job next to apply in details page as a secondary button". In `src/customer/JobDetailPage.tsx`, "Share job" (outline button, shows "Link copied" with a check after sharing) now sits on the same row as Apply directly, in the desktop sidebar card and in the phone's sticky bottom bar. The same is true when Apply is locked (Unlock button + Share). With no apply link, Share shows alone in both places; the phone bar now always renders so Share stays reachable. The Share button in the top bar was removed, so the top bar only holds Back (and is not rendered in the embedded panel). Checked at 1280×800 and 375×812.
- Follow-up (Durga: "keep apply directly in right and share in left with auto layout"): Share is now first (left) and sizes to its content; Apply directly (or the Unlock button) is on the right and fills the remaining width (`flex-1`). Same on desktop and phone.

## 20 December 2026 · Job cards: facts as chips

- Durga (screenshot of "Portugal +5 · Remote · Full Time · 7 days ago", "show this in chips with white background and grey border"): `JobMeta` in `src/components/customer/JobCard.tsx` (used by signed-in and guest cards) now shows each fact as its own chip, a `<ul>` of `<li>`: place (map pin), work type, job type, and age (clock, "Found" for screen readers). Chips are 28px, rounded, `bg-card` (white) with `border-border` (grey #dcdee4), 12px muted text, 6px apart, and wrap to a new row on narrow screens; a very long place name is cut with "…" inside its chip. Checked at 1280×800 and 375×812 (no sideways scroll). `tsc -b` and ESLint clean; no test matched the old "A · B" text.
- Follow-up (Durga: "use 4px radius for chip and add some top padding"): chips use the new `rounded-chip` token (`--radius-chip: 0.25rem`, 4px, added to the `@theme` block in `src/theme.css`; `rounded-sm` here is 6px and `rounded-xs` is used by tooltip arrows and close buttons, so neither was changed). The chip row has 8px top padding, 12px from the company name.
- Follow-up (Durga: "use bag before job type like full time, part time and show remote also inside chips"): the job-type chip has a briefcase icon (`BriefcaseBusiness`), and the work-type chip has its own icon via `WorkplaceIcon`: house for Remote, arrows for Hybrid, building for Onsite (no icon for any other value). Every chip now leads with an icon. Checked at 1280×800 on the Any date list.
- Follow-up (Durga: "remote is also location, show remote and other location in one only with character limit"; "if jobs is remote and hybrid or office all type then show only remote"; "if its hybrid or office show location, if multi location show first and + how many"): place and work type are now one location chip with the map pin, e.g. "Portugal +5 · Remote", "Brampton, Canada +3", "Levallois-Perret, France · Hybrid". The separate work-type chip (and its icons) is gone; job type keeps the briefcase. Rules in `JobCard.tsx`: `cardWorkplace` shows "Remote" whenever any of the job's own location texts says remote, even if the job is also marked hybrid, onsite or unknown (the importer's `location_type: "remote"` is not trusted for this, because it also tags a plain "Hybrid" entry); `cardPlaces` lists countries for remote jobs and "City, Country" offices for the rest, skipping entries that only name a work type; the chip shows the first place plus "+N". The first place is cut at 24 characters with "…" (United States of America → USA, United Kingdom → UK first); the full list is in the hover title and for screen readers. `formatJobCardCountry` in `Formatting.tsx` is no longer used by cards.

## 20 December 2026 · Landing page: hero preview removed

- Durga ("remove image from landing page which is coming in hero section"): the job-board preview under the hero buttons (browser-style window with three example job cards and "This is the real job board…") was removed from `marketing-site/index.html`. The hero now goes from the ticks straight to "Jobs in every field…". `marketing-site/app.js` no longer fetches the board's "of N open jobs" total (`#boardTotal`); the "Live" chip count still loads. The `.shot`, `.browser`, `.br-*` and `.ex-*` rules in `marketing-site/styles.css` are now unused and were left in place. Checked at 1280×800 and 375×812 as a signed-out visitor.

## 20 December 2026 · Explore Filters panel: side panel on desktop, bottom sheet on phones, chips

- Durga ("open right side popup on desktop and full width popup in mobile which comes from down like a ios popup"; "give some proper space"; "remove the dropdown… give a title and option below which user can tap… checkbox"; "show multi option in one row if we have space"): the Filters button on `/explore` now opens the shared `Sheet` (`src/components/ui/sheet.tsx`) instead of a popover. Desktop (≥768px, `useIsMobile`): slides in from the right, 384px wide, full height. Phones: full width, slides up from the bottom, rounded top corners, grab handle, at most 85% of the screen, padded for the iPhone home bar.
- No dropdowns inside. Each filter has a title and its choices as tappable chips that wrap several to a row: Posted (one choice, `role="radio"`), Job type and Location (many, `role="checkbox"`, with job counts). Chosen chips show a check mark and the primary outline. Location shows the top 8 countries plus "Show all N countries"; chosen countries always show. 28px between sections, 8px between chips. Footer: "Clear" (resets location, job type and posted) and "Show jobs" (closes). Choices apply at once, as before. `OptionChip`, `ChipOptions`, `FilterSection` in `src/customer/ExplorePage.tsx`; `SinglePillFilter` and the `MultiSelectField` use there were removed.
- Counts (Durga: "show number in bracket and also show number for today this week and for all other option"): chip counts now read "Contract (63)". The Posted chips also have counts: while the panel is open, `usePostedCounts` asks `/api/jobs` once per date range (`limit=1`, every other current filter including the profile role) and shows `total`, so each number matches the list after tapping it; it re-asks when the other filters change. Job type and Location counts still come from `/api/jobs/filters`, which is not limited by date, and job type is not limited by role either: for Durga Test, Posted showed This week (0), Last 2 weeks (71), Any date (71), while Full Time showed (1,646).
- Apply button (Durga: "when user click on any option dont refresh… user have to click on apply button"): taps in the panel now change a draft only; the job list and URL stay as they are until **Apply** (which replaced "Show jobs"). Closing the panel (X, Escape, tapping outside, swiping) drops the draft; it is copied from the applied filters each time the panel opens. "Clear" clears the draft only. The badge now counts Remote too.
- Location order (Durga: "show remote at first then usa, india and other country"): a "Remote" chip comes first (the same `workplace=remote` filter as the Remote only switch), then United States, India, then the rest by job count (`PINNED_COUNTRIES` in `ExplorePage.tsx`); 7 countries show before "Show all".
- Counts in the panel follow the draft: `useDraftCounts` (replaces `usePostedCounts`) asks `/api/jobs?limit=1` per Posted choice and once for Remote, 250 ms after the draft stops changing, so each number is what the list shows after Apply (7 small requests per change, only while the panel is open). Checked: picking Last 2 weeks + Remote showed (26) on both with the URL unchanged; Apply set `?workplace=remote&discovered=14d`, closed the panel, listed jobs and turned the Remote only switch on; picking Today then Escape left the URL unchanged and reopening showed the applied choices.
- Checked in the browser at 1280×800 and 375×812: side panel vs bottom sheet; tapping "Contract" and "Spain" set `?employment=contract&country=ES` and the badge; Clear empties the URL; Show jobs closes. `tsc -b` and ESLint clean. Playwright specs not run.

## 20 December 2026 · Explore: one Filters button beside Remote only

- Durga ("just one filter with icon and filter text next to the remote button… toggle and remote text inside the box like filter"): on `/explore` the three dropdowns under the title (Location, Job type, Posted) are gone. Beside the title there are now two matching boxes: "Remote only" (switch and text inside a bordered box) and a "Filters" button with a sliders icon. The button opens a panel with the same three dropdowns and shows a count badge (and `aria-label` "Filters, N applied") when any are set. Both boxes share `controlBox` (36px, white card, border, 8px corners, 14px medium text) in `src/customer/ExplorePage.tsx`; `ExploreFilterBar` became `ExploreFiltersButton`. On phones the two boxes wrap under the title instead of cutting it to "Your j…".
- Checked in the browser: both boxes 36px with the same colours; picking "Contract" in the panel sets `?employment=contract` and the badge to 1; fits a 375px screen with no sideways scroll. `tsc -b` and ESLint clean. Playwright specs not run.

## 20 December 2026 · Grey search boxes

- Durga (screenshot of a grey search bar, "dont kep enter word"): every `SearchField` (`src/components/ui/search-field.tsx`) now has a soft grey fill (`--muted`, #eef1f6 light / #232731 dark), no border and no shadow, with the focus border kept. It uses `!` classes because the global field rule in `theme.css` sets every input background with `!important`. The header search dropped its `bg-background` override (`CustomerNavigation.tsx`). No "Enter" hint was added. Checked in the browser on `/explore`: background `rgb(238, 241, 246)`, transparent border.

## 20 December 2026 · Company name closed in descriptions and search

- Durga ("finish the last step also"): for guests and Free accounts after the trial, `server/customer/premium-access.ts` now replaces the company's name and web domain in job descriptions with "the company", drops company suggestions and the company filter list, and tells search (header `x-applystraight-hide-companies`) to skip company-name matching (`search.ts`, `public-service.ts`, `hideCompanies` in `src/shared/jobs-discovery.ts`). The SEO page keeps the company for Google job listings. Backups: `.claude-backup/hide-company-gaps-20261220/`.
- Tests: the "Server hides company…" test in `tests/billing.spec.ts` now also checks descriptions, search by company name (hidden for locked viewers, found in the trial), suggestions and filters. Billing, onboarding and customer specs 30 passed, 2 skipped; `customer-discovery.spec.ts` still fails the same 4 tests per project as before.

## 20 December 2026 · Company and apply link hidden on the server

- Durga ("complete last task", 20 Dec): the company and apply link are now left out by the server, not just hidden on screen, for guests and Free accounts after the 14-day trial (payments on). New `server/customer/premium-access.ts` wraps the public jobs API and the customer API (`server/auth.ts`); `hasFullAccess` added to `server/billing/dodo.ts`. Job lists, job pages, recommendations and company job lists are masked; company filters are ignored; apply clicks answer 403. Details and limits (description text, company-name search, SEO JSON-LD) in [Customer application](14-CUSTOMER-APPLICATION.md).
- Browser: `JobDetailPage.tsx` treats an empty company as locked (guests get "Sign up free to apply", the mobile bar shows for locked jobs, closed jobs without a company drop the company links); `PremiumUnlock.tsx` (`signupHref`); the browser-only "2 free jobs" (`rememberFreePreview`) was removed from `plan.ts` and `WelcomePage.tsx`.
- Tests: new "Server hides company and apply link…" in `tests/billing.spec.ts`. Billing, onboarding and customer specs: 30 passed, 2 skipped (desktop and mobile). Still failing for older reasons, not this change: `customer-discovery.spec.ts` (4 per project), `customer-completion.spec.ts` (2 per project), and the `companies.spec.ts` admin dashboard text "Jobs found (24h)" (1 per project).

## 19 December 2026 · 14-day free trial, no card

- Durga: keep the price in dollars ($9/month, no rupee price for now) and give a 14-day free trial with no payment or card. New accounts have everything open for 14 days from sign-up; then the paywall applies. `/api/customer/billing` returns `trial_days` and `trial_ends_at` (`server/billing/dodo.ts`, `FREE_TRIAL_DAYS`). Browser: `plan.ts` (`trialDaysLeft`, `hasFullAccess`, `usePlan`), `WelcomePage.tsx` (trial card instead of the price wall), `PremiumUnlock.tsx` + `CustomerNavigation.tsx` (reminder bar in the last 3 days), `PlanCard.tsx` ("Free trial"), `LegalPages.tsx` (pricing and refund text, `FREE_TRIAL_DAYS`), `EmailCodeAuth.tsx` (sign-up line). Backups: `.claude-backup/free-trial-20261219/`.
- Tests: new "Free trial" test in `tests/billing.spec.ts` (trial open → reminder at 12 days → locked at 15 days); the paywall test now ends the trial first; the onboarding funnel test again clicks "View job" and expects `job_apply_clicked`. Checks: `tsc -b` and ESLint clean; billing, onboarding and customer specs 28 passed, 2 skipped (desktop and mobile).
- Still browser-side only, like the paywall: the APIs return company and apply URL to everyone.

## 19 December 2026 · Paywall walkthrough fixes

- End-to-end walk (desktop and Pixel 7, local test server with fake Dodo in test mode): role → work style → location → "We found N … this week" sign-up → email code → password → `/welcome` (2 jobs + blurred 3rd) → locked job list → locked job page → checkout. Found and fixed: (1) the locked job page still showed the company name, logo, "About" card and "More jobs at" section; now hidden for Free accounts. (2) The 2 free jobs on `/welcome` opened as locked; now they open in full. (3) "Not now" opened the job list scrolled halfway down; it now opens at the top. Files: `JobDetailPage.tsx`, `WelcomePage.tsx`, `lib/customer/plan.ts`. Backups: `.claude-backup/onboarding-paywall-20261219-walk/`.
- Checks: `tsc -b` and ESLint clean; billing, onboarding and customer specs pass. `tests/customer-completion.spec.ts` fails 2 tests (desktop): a guest on `/explore` now goes to onboarding, and the "Posted: This week" default hides an older test job. Both are older behaviour, not this change; not fixed here.
- The Office/Hybrid "Popular places" list only shows cities that have office jobs right now; with none, only the search box shows.

## 19 December 2026 · Paywall: Free customers see jobs locked

- When Premium checkout is on, signed-in Free customers see locked job cards (company hidden, "Unlock"), "Unlock to apply · $9/month" on job pages, and a bottom unlock bar on job lists. `/welcome` shows the 2 newest jobs in full and the 3rd blurred with "Unlock all N jobs · $9/month". Premium and payments-off see everything. Browser-side only: the APIs still return company and apply URL. See [Customer application](14-CUSTOMER-APPLICATION.md).
- New: `src/lib/customer/plan.ts`, `src/components/customer/PremiumUnlock.tsx`. Changed: `JobCard.tsx` (`unlocked` prop, locked card), `JobDetailPage.tsx`, `CustomerNavigation.tsx` (bar), `WelcomePage.tsx`, `PlanCard.tsx` (`from` values `unlock_bar`, `job_detail`), `LegalPages.tsx` (pricing features and text; Pricing "Last updated" 19 December 2026). Test added to `tests/billing.spec.ts`. Backups: `.claude-backup/onboarding-paywall-20261219-blur/`.
- Checks on 19 Dec 2026: `tsc` and ESLint clean; billing, onboarding and customer specs pass (desktop and mobile). The onboarding funnel test no longer expects `job_apply_clicked`: Free accounts see locked cards. `tests/customer-discovery.spec.ts` fails 4 tests on both projects (old `/home` "Welcome back"/"Recommended for you" screens, a draft job heading, the IST window API); that spec was last changed 13 Dec and tests screens that no longer exist, so these failures predate this change and are not fixed here.

## 19 December 2026 · Onboarding: role first, work style, "jobs this week", Premium paywall

- New order: Role → Office/Hybrid/Remote → Location (Office and Hybrid only) → sign-up screen headed "We found N new … jobs this week" / "Where should we send them?" (Google first, email code) → password (email accounts, unchanged) → new `/welcome` page with the count, the 3 newest matching jobs and a $9/month Premium card (existing Dodo checkout; "Not now" opens the free job list). Details in [Customer application](14-CUSTOMER-APPLICATION.md).
- Name screen dropped from onboarding: `onboardingNextStep` no longer returns `name`; the role step no longer answers 409 `NAME_FIRST`. "Skip for now" on preferences is gone; one work style is saved.
- New: `src/customer/WelcomePage.tsx`, `src/lib/customer/weekly-jobs.ts`. Changed: `OnboardingFlow.tsx`, `EmailCodeAuth.tsx`, `CustomerApp.tsx`, `App.tsx` (`/welcome` is a customer route), `onboarding-draft.ts` (`WELCOME_PATH`), `PlanCard.tsx` (`from: "onboarding"`), `LegalPages.tsx` (exports `PREMIUM_FEATURES`), `server/customer/repository.ts`, `src/shared/customer.ts`. Tests updated: `tests/code-auth.ts` (`chooseWorkStyle`, `leaveWelcome`), `tests/onboarding.spec.ts`, `tests/customer.spec.ts`.
- Backups of the edited files: `.claude-backup/onboarding-paywall-20261219/`.
- Checks run locally on 19 Dec 2026: `tsc --noEmit` clean; ESLint on `src` clean; Playwright `tests/onboarding.spec.ts` + `tests/customer.spec.ts` 22 passed, 2 expected skips; `tests/billing.spec.ts` + `tests/customer.spec.ts` 8 passed. Not run: the full regression suite, Google sign-in (no OAuth credentials locally), a real Dodo checkout from `/welcome`.

## 19 December 2026 · Jobs list: no result count, no subtitle

- The customer jobs list (`/explore`, `src/customer/ExplorePage.tsx`) no longer shows the "Showing N of M open jobs" line above the results. Active filter chips and the job cards are unchanged.
- The subtitle under the "Your jobs" / "Find a job" heading ("Straight from each company's own careers page. You apply on their site.") is removed; the heading sits directly above the filter bar.
- Filter layout follows a pill-dropdown pattern: the heading is smaller (`text-xl`, `sm:text-2xl`) and shares a row with the "Remote only" switch on the right. Below it, three compact dropdowns ("Location Anywhere", "Job type Any", "Posted This week") replace the single Filters popover and the boxed filter card; on phones the row scrolls sideways. `MultiSelectField` takes an optional `label` shown before the value, and its option list no longer shows a stray horizontal scrollbar. The "Reset filters" button is gone; "Clear all filters" under the row still resets everything.
- "Not relevant" on job cards is hidden everywhere for now (`SHOW_NOT_RELEVANT = false` in `src/components/customer/JobCard.tsx`); the code and API are kept.

## 19 December 2026 · Legal pages name Dodo Payments as Merchant of Record

- Paddle declined ApplyStraight, so Premium payments stay with Dodo Payments. The Privacy Policy "Payments" paragraph (which named Paddle earlier the same day), the Terms "Free and Premium plans" payment paragraph and the Refund Policy refund sentence now name Dodo Payments as Merchant of Record. These three pages show "Last updated 19 December 2026"; Pricing keeps 13 December 2026. No other site change.

## 19 December 2026 · Privacy page: payments through Paddle

- Payments are moving from Dodo Payments to Paddle (Paddle reviews `/privacy`). The privacy page's "Payments" paragraph now names Paddle.com as online reseller and Merchant of Record; its "Last updated" is 19 December 2026 (`LastUpdated` takes an optional `date`; Terms, Refund policy and Pricing keep 13 December 2026). Nothing else on the site changed; the Dodo integration code is untouched.

## 19 December 2026 · Product analytics with PostHog (US Cloud)

- `posthog-js` added; [src/lib/analytics.ts](../src/lib/analytics.ts) starts it when `VITE_POSTHOG_KEY` is set (off in tests/QA and on admin pages). Page views, autocapture, session replay (inputs and `data-private` masked), identify by account id only, reset on sign-out. Events: onboarding funnel (mirrored), `signed_in`, `signed_out`, `app_visit` (once per tab session of a signed-in customer), `job_viewed` and `apply_clicked` (with job title and company), `job_marked_not_relevant`, `job_searched`, `premium_checkout_started`, `premium_started`, `billing_portal_opened`. See [Analytics](ANALYTICS-POSTHOG.md).
- Live builds read the key from `/etc/directapply/build.env` (`scripts/deploy/release.sh`); `public/_headers` CSP allows PostHog US. Fix: the project is in US Cloud, so the host is `https://us.i.posthog.com` (events sent to the EU host were dropped).
- Privacy policy: new "How we learn what to improve" section (PostHog, replays with typed text, name and email hidden, US storage); account details now mention the hashed password.
- Verified locally: events reach the PostHog host, the signed-in user is identified by id with no email stored, `/admin` sends nothing; lint passes.

## 19 December 2026 · Standard email + password sign-in

- Durga's rule: every customer sets a password during onboarding, so `/login` is now a standard sign-in: Google, email, password (with the eye), "Forgot password?", "Sign in". The email-code sign-in and the "Sign in with password" link are gone. Sign-up (`/signup`) still confirms the email with a 6-digit code ("Send code"), then the onboarding password step.
- `/login/password` redirects to `/login` (keeps `?next`). A customer password reset now returns to `/login?updated=1`. Older accounts without a password use "Forgot password?" to set one.
- Tests: `tests/code-auth.ts` sends the sign-up code directly (as `/signup` does) and has `signInWithPassword`; the customer sign-out test now expects the home page (Dec 14 decision). `customer.spec.ts`, `onboarding.spec.ts`, `billing.spec.ts` all pass on desktop and phone; lint passes.

## 19 December 2026 · Premium payments through Dodo Payments (test mode)

- Premium checkout through Dodo's hosted page: "Go Premium" on `/pricing` and a Plan card on `/profile` (Free/Premium, renewal date, Manage billing). Signed webhooks record the subscription in the new `customer_subscriptions` table (per user and mode). See [Payments](PAYMENTS-DODO.md).
- Going live is configuration only: `DODO_PAYMENTS_MODE=live` plus the live key, webhook secret and product id. Without the settings, payments stay off and pricing says "coming soon".
- Dodo test mode: product "ApplyStraight Premium" (`pdt_0NuN6ORSNdVKVQcPwYlxx`, $9/month, SaaS) and a webhook endpoint for `https://applystraight.com/api/billing/dodo/webhook` (all `subscription.*` events and `payment.succeeded`) were created in the dashboard. The API key and webhook secret are not in the repo; Durga adds them to `.env`.
- Verified: `tests/billing.spec.ts` passes on desktop and phone; lint passes. Local only, not deployed.
## 16 December 2026 · Mobile layout, keep-one preferences, password eye, live search

- Mobile: login/sign-up screens keep a 24px side gutter under 540px (`auth-card.css`). Job cards put View job full width under the text on phones (`JobCard.tsx`), "Not relevant" is 44px tall on phones, and the Delete account card wraps instead of squeezing its text (`ProfilePages.tsx`). Checked at 320, 360 and 375px: no sideways scroll on home, profile, companies, pricing, login, sign-up.
- Durga's rule: profile preferences can be switched but never emptied. The side panels lock the last role/location chip (`MultiSelect` `minItems`), and workplace/job type refuse to clear the last choice, with a "Keep at least one…" message. "Open to any role" / "No location preference" count as a value. Server: `assertNoPreferenceEmptied` in `server/customer/repository.ts` (PUT `/api/customer/preferences` returns 400 `PREFERENCE_REQUIRED`). Lists that were already empty may stay empty; onboarding endpoints unchanged.
- Password eye: the toggle's positioning only applied inside `.auth-card`, so on onboarding step 4 it sat under the field. Now global (`.auth-password-toggle`), and pressing it keeps focus in the field.
- Live search (Durga approved 16 Dec): shared rules in `src/lib/live-search.ts` (300 ms pause, 2+ characters, Enter searches at once, stale requests cancelled, previous rows kept while loading). Admin lists (companies, jobs, boards, sync, administration, role jobs/builder) use `LiveSearchForm`/`useLiveSearch`; customer companies use `useUrlSyncedQuery`. Roles: `/api/customer/taxonomy/roles?all=1` loads every role once and the browser filters it per keystroke (`src/lib/customer/role-catalog.ts`, onboarding + profile). Places (onboarding + profile) and the header search wait for the pause and abort stale requests.
- Verified (cloud copy with local test server): tsc clean, eslint/prettier clean, 16 onboarding specs pass; customer.spec failures are blocked fonts and sign-out landing on `/explore` (not this work). Local only, not deployed. Backups `.claude-backup/2026-12-16-mobile/` and `2026-12-16-live-search/`.

## 16 December 2026 · Customers sort and see only the date we found a job

- Durga's rule: the company posted date is admin-only, because Rippling and Capgemini never give one, Workday's is approximate and Ashby's can be a re-post date. Customers get one date-based sort, "Latest" (`discovered`, by `first_seen_at`), now the default on Explore, company pages, home matches and `/api/jobs/recent`.
- Removed the `published` sort from `sortOptionValues` (`src/shared/jobs-discovery.ts`) and its branches in `server/customer/search.ts`; an old `sort=published` URL falls back to the default instead of failing. Home matching (`server/customer/matching.ts`) and recent jobs (`server/customer/repository.ts`) order by `first_seen_at`.
- Job cards and the job page show "Found <time>" only. JobPosting JSON-LD for search engines still uses the posted date when there is one (not shown on the page).
- Admin: the date is labelled "Posted on career page" (job details, job form, job filters, duplicate review). Stored data unchanged.
- Verified: `tsc --noEmit --noUnusedLocals --noUnusedParameters` clean, prettier/eslint clean on changed files, parser check (default/`published` -> `discovered`). DB-backed search scripts not run. Local only, not deployed. Backups in `.claude-backup/2026-12-16-remove-posted-sort/`.

## 16 December 2026 · Password is a required step of first onboarding

- Durga's rule: the password is asked only during first onboarding, and it is required. The skippable `/set-password` prompt after every code sign-in is gone.
- New onboarding step `password` (`/onboarding/password`, `PasswordStep` in `src/customer/OnboardingFlow.tsx`), step 4 of 4. `onboarding_next` is `password` when the account is past the role step, has not finished, and has no login of its own: no credential password and no Google account (`needs_password` in `server/customer/repository.ts` loadProfile). Admins and Google sign-ups never see it; finished accounts are never asked.
- The finishing preferences step returns 409 `PASSWORD_FIRST` until the password is set. A signed-out visitor's draft stops before preferences and is kept; saving the password applies the rest and opens results. Signed-out visitors opening the step go to `/signup`.
- `/set-password` stays only for Settings (older code accounts with no password); its button is now "Not now".
- Tests: new "first onboarding requires a password, which then signs in"; helper `setOnboardingPassword` in `tests/code-auth.ts`, used by `completeOnboarding` and the guest sign-up tests. Cloud copy: 8 of 9 onboarding specs pass. The 360px spec fails at the role screen's Continue button (the collapsible role search panel added in another change closes on blur and the tap misses); customer.spec fails on blocked fonts and on sign-out now landing on `/explore` (another change), not on this work.
- Fix: tapping Continue (or any button below) while the role or place search panel was open did nothing on phones. The panel closed on pointerdown/blur, the card shrank, and the button moved before the tap ended. `useSearchPanel` (`src/components/customer/OnboardingControls.tsx`) now closes on the click, and ignores a blur caused by a press in progress.
- Fix: a signed-in person whose roles are all typed-in titles that match no known role saw every job on Explore. Explore (`src/customer/ExplorePage.tsx`) now shows "No <role> jobs right now." with a Change your role link instead, and skips the search. Mixed lists (known + typed roles) still filter by the known ones. All 9 onboarding specs pass in the cloud copy.
- Backups in `.claude-backup/2026-12-16-password-onboarding/`.

## 16 December 2026: Self-service Delete account (deactivate only)

- Profile > Delete account now closes the account after a confirm step (Durga chose deactivate only; no data is erased). `POST /api/customer/account/deactivate` sets the same `banned` flag an admin suspension uses, with `banReason` "Closed by the customer (Delete account)", ends every session, and logs `user.self_deactivate` in the security audit log. Admin accounts get 403. Profile, preferences and history stay in the database.
- Signing in again shows "This account was deleted. Contact support to reopen it." (admin suspensions say "suspended"); Better Auth's admin plugin blocks the session. Support reopens it from Admin > Users > Restore.
- Verified: `scripts/verify-customer.mjs` check `delete_account_deactivates_and_keeps_data`. Local only, not deployed.

## 15 December 2026: Add companies by method

- Fetch Methods > Add companies: pick a method, upload its Excel template or add one company; every row is checked and tested live before anything is saved. Per-method templates and verified sample files. See EXTRACTION-METHODS.md. Local only, not deployed.

## 15 December 2026 · Posting score, grades and two scan workers

Durga approved the design on 15 Dec. Full description: `PROJECT_KNOWLEDGE/SCAN-SCHEDULE.md`. Committed locally 16 Dec, not deployed. Needs `npm run db:migrate`.

- **Posting score:** 3 × new jobs in the last 7 days + 2 × days 8–14 + 1 × days 15–30 (non-baseline `job_listings`). Grades A ≥ 30, B ≥ 12, C ≥ 4, else D; a grade only drops below 80% of its cutoff. A burst (3+ new jobs in 24h after 30 quiet days) lifts a company to at least B for 3 days. Recomputed hourly by `refresh_company_grades()`, replacing the 6-hourly tier refresh.
- **Two workers:** `directapply-sync` (daily lane) scans every active company once every 24h and skips companies already scanned this cycle; new `directapply-sync-priority` (`sync-worker.mjs --priority`, queue `board-sync-priority`) scans only active A/B/C companies every 4/8/12h. Moving up a grade rescans within 30 minutes. Inactive companies are in neither lane. Dormant (every 3 days) is gone: everyone gets a daily scan.
- **Admin:** Synchronization → Overview → "Scan schedule" edits cutoffs, cycle hours, burst rule and priority concurrency, with company counts per grade. Companies list has a "Grade · score" column, grade filter and score sort. Company → Synchronization shows score, grade, next daily and priority scans, and can pin a grade (old tier pins mapped busy → B, normal → C, quiet/dormant → D).
- **Deploy:** `release.sh` creates the priority unit from the `directapply-sync` unit on first run and restarts both workers; `rollback.sh` keeps it stopped on releases without the priority lane.
- Migration `20261215020000_posting_score_two_workers.sql`. Files: `server/sync/{repository,worker,service,company-schedules}.ts`, `scripts/sync-worker.mjs`, `scripts/migrate.mjs`, `scripts/deploy/{release,rollback}.sh`, `server/companies/repository.ts`, `src/shared/{sync,companies}.ts`, `src/admin/ScanScheduleSettings.tsx`, `src/admin/SynchronizationPage.tsx`, `src/admin/companies/{CompanyList,CompanyFilters,CompanySyncSettings,components}.tsx`, `package.json` (`sync:priority`, `test:scan-lanes`).
- Verified in a Linux container on a copy: TypeScript clean; new `scripts/verify-scan-lanes.mjs` 10/10 checks; `verify-sync.mjs` all 39 checks (new: daily lane skips a company scanned this cycle). `verify-admin-completion` and `verify-intelligence` fail the same way before and after this change (admin account protection; role classification fixtures). TypeScript also clean on the device. The admin pages were not opened in a browser.

## 15 December 2026 · ATS Integrations menu renamed to Fetch Methods

- At Durga's request, the admin "ATS Integrations" menu and its page headers, links and descriptions now say "Fetch Methods". This section will list every legal way to fetch job data: ATS APIs, career-page scraping and others.
- The second tab, formerly "How each ATS is read", is now "How each method works".
- Routes `/admin/integrations` and `/admin/methods`, file names and component names are unchanged. The dashboard card "ATS integrations" (it lists ATS boards) and "ATS Configuration" on the company page are unchanged.
- Files: `src/admin/navigation.ts`, `src/admin/ats/AtsTabs.tsx`, `src/admin/ats/BoardWorkspace.tsx`, `src/admin/ats/MethodsPage.tsx`, `src/admin/normalization/NormalizationPage.tsx`, `src/admin/Dashboard.tsx`, `src/admin/AdministrationPages.tsx`, `tests/admin-foundation.spec.ts`, `qa/tests/journey.spec.ts`, and docs 05, 13, 23 and EXTRACTION-METHODS.
- Not committed, not deployed.

## 15 December 2026 · Fixes from the 14 December site review (search, duplicates, workplace, companies, filters, mobile)

From Durga's review of applystraight.com (signed out and in). Not committed, not deployed. Needs `npm run db:migrate`.

- **Search relevance (1):** a search of up to 3 words (`SHORT_QUERY_MAX_WORDS` in `server/customer/search.ts`) matches the job title, the stored role, the category or the company only; the description counts from 4 words up. Migration `20261215010000_search_weights_dedupe_key.sql` rebuilds `job_effective_values.search_document` with the title weighted `A` and the description `C`, so `word:A` matches title words only and `ts_rank` prefers title hits.
- **Duplicate jobs (2):** new `jobs.dedupe_key` = hash of cleaned title (gender tags like "(m/f/d)", underscores and punctuation removed) + cleaned places (country-only places keep the source text) + description (`server/jobs/dedupe.ts`, written via `hashes()`). On every import the newer copy with the same company + key is linked to the oldest open copy (`duplicate_suppressed` + `canonical_job_id`), logged in job history (`duplicate.auto_linked`) and in `job_duplicate_candidates` as confirmed (`auto-1.1.0`; no key, so no auto-link, without a location or description). Nothing is deleted; admins can reopen/dismiss in the Duplicates review, and dismissed pairs are never re-linked. `guard_job_write` now allows the worker operation `sync_dedupe` to set the link (false → true only). Existing rows: `npm run review:cleanup` (dry run report) then `-- --apply --actor <admin email>`.
- **Workplace (3):** `normalizeWorkplaceType` (`server/normalization/employment.ts`): a remote statement in the title ("(100% Remote within Spain)", "- Remote") or "100% remote" / "this role is (fully) remote" in the description wins over the ATS field and fills a blank workplace. Ignored when the title says hybrid/on-site/non-remote, "remote option" or "remote sensing/monitoring…"; generic mentions of "remote" in a description do not count. Existing jobs are fixed by the same cleanup script.
- **Companies (6):** `src/shared/company-display.ts`: HTML codes decoded (`&#x2B;` → `+`), a name that is a web address or page title ("careers.scalearmy.com", "Redirecting to …") shown as the domain's name, a description that is only a domain hidden, and the website taken from the careers page domain; when the careers page is on an ATS/job board the stored website is shown only if its name equals the board name (ALTEN → altenew.com, Sia → siamphone.com, HRtechX → united-media.com are hidden; City of New York → cityofnewyork.co still shows and needs a manual fix). Applied on Companies pages and job pages; the company card no longer falls back to the domain. Import/edit (`validateCompany`) decodes HTML codes, rejects page-title names and replaces the website with the careers page's own domain when it is not an ATS.
- **Account settings (4, 5):** the "awaiting retention policy approval" text is replaced by a plain line with a working "Contact support" email link (BUSINESS.contactEmail). Self-service deletion is not built yet. Saving preferences says "Your preferences are saved."
- **Search filters (7):** header suggestions close on Enter and on a pick (`CustomerNavigation.tsx`); Enter searches at once. A role from search or a link gets a "Role: …" chip and counts in the Filters badge; Reset clears it. `/api/jobs/filters?role=…&adjacent=1` returns country counts for that role's jobs, used by Explore.
- **Mobile (8):** card titles wrap to two lines, the place line wraps; Explore searches again only when the filters really change and keeps the current results (dimmed) while loading instead of placeholders.
- **Counts (9):** suggestion counts use the results page's own count (`countPublicJobs`) with the current Explore filters (date window default `EXPLORE_DEFAULT_WINDOW` = 7d). Homepage: the fixed "12,425" is gone; the board and the hero chip show the live total for this week (same as Explore's default).
- **Small ones (10):** customer page is a flex column so the footer sits at the bottom; `/login/password` and `/set-password` use the shared sign-in card without the old header; "Customer Account" label removed; signed-in card button says "View job"; the country list in Explore Filters closes after a pick (`closeOnSelect`); sign-out goes to the home page; jobs whose stored role is not an enabled role are left out of every customer list (`CUSTOMER_ELIGIBLE_SQL`).
- Checks (cloud copy): tsc, eslint (src), prettier on changed files, design tokens, `test:roles` pass. `verify-step14-search` passes (100k-job timings: keyword 4.0 s vs 2.9 s before, recent 1.7 s vs 1.0 s, from the role-tag eligibility check). `verify-sync` passes with a new check ("same opening under two source ids is linked, not deleted"), including the edge suite. `verify-job-management` passes. `verify-ingestion` fails the same way before and after (known). Explore at 500 px, sign-in with password and a short page checked in headless Chromium against the local dev server with stubbed job data.
- Backups: `.claude-backup/2026-12-15-site-review/`.

## 14 December 2026 · Workday, Rippling, Gem and Greenhouse EU methods; 100 remote companies prepared

- New providers `workday`, `rippling`, `gem` in `src/shared/ats.ts` (detection, identifiers, endpoints) with adapters in `server/ats/extraction/`. Greenhouse accepts region `eu` (boards-api.eu.greenhouse.io, job-boards.eu.greenhouse.io). Workday's list is a POST, built in `server/ats/http.ts` `workdayRequest` from `?offset=&limit=` on the list URL; details are fetched only for jobs posted in the last 30 days. Engine allows 100 Workday pages (2000 jobs).
- Migration `20261214020000_workday_rippling_gem_greenhouse_eu.sql` (version `workday_rippling_gem_greenhouse_eu_v1`, in `scripts/migrate.mjs`) widens the provider, region, identifier, board URL and API URL checks with OR, keeping every earlier rule.
- Method sheets for the three new providers in `src/shared/extraction-methods.ts` (shown on `/admin/methods`); see `PROJECT_KNOWLEDGE/EXTRACTION-METHODS.md`. Monitoring provider groups include the new providers and Greenhouse EU.
- Import file for 80 of the 100 companies: `outputs/remote-100/remote-100-import.csv`; skipped list with reasons: `outputs/remote-100/remote-100-skipped.csv`; once-a-day schedule SQL: `outputs/remote-100/remote-100-daily-schedule.sql`.
- Checks: tsc with unused checks passed; `.local-checks/remote100/verify-new-methods.ts` and `verify-import-csv.ts` pass (80/80 rows valid); migration tested on PostgreSQL 16 over the earlier constraint migrations. Playwright suites not run. Not deployed.
- Backups in `.claude-backup/2026-12-14-remote100/`.

## 14 December 2026 · Several roles in onboarding, and an optional password after code sign-in

- Onboarding role screen (`src/customer/OnboardingFlow.tsx` RoleStep) is now multi-select: click a chip to pick or unpick, up to 10 roles, typed roles too. The step API takes `{ step: "role", roles: [...] }` (`src/shared/customer.ts`); an older client's single `role` is still accepted. The signed-out draft keeps `roles` (old drafts with one `role` are read as a list of one). Profile > Preferences already allowed 10 roles.
- Jobs for you and Explore already matched any chosen role (stored role tag, `any(...)`); Explore's headings now name every role ("Newest jobs for A or B", "All A or B jobs"; 4+ roles show the first three and "or N more").
- After an email-code sign-in, an account with no password is sent to `/set-password` (`src/components/auth/SetPassword.tsx`) before its next page. Optional: "Skip for now" goes on; it is offered again at the next code sign-in until a password is set. Min 12 characters, same as the rest of the app.
- New `GET/POST /api/customer/password` (`server/auth.ts`): GET `{ has_password }`; POST `{ password }` adds a password through Better Auth `setPassword` only when the account has none (409 otherwise; changing stays on `/account/change-password`). Audit event `auth.password_set`.
- `/login` has a "Sign in with password" link to the new `/login/password` (the existing password form, customer flow). Settings shows "Set password" instead of "Change password" when there is none.
- Tests: `tests/onboarding.spec.ts` gains "several roles can be picked…" and "after a code sign-in a password can be set, then used to sign in"; existing code sign-ins skip the prompt (`skipPasswordPrompt` in `tests/code-auth.ts`). Cloud copy: all 9 onboarding specs pass; customer.spec flows complete but fail only on the known blocked-font console errors. tsc, eslint and prettier clean on changed files (only error repo-wide: missing `recharts` in local node_modules, run `npm install`).
- Backups in `.claude-backup/2026-12-14-multirole-password/originals/`.

## 14 December 2026 · Admin Insights: role and company rankings with charts

- New admin page **Insights** (`/admin/insights`, `src/admin/insights/InsightsPage.tsx`, under Overview in the menu): KPI cards (new jobs, companies hiring, roles with jobs, jobs without a role, each with change vs the period before), a "New jobs over time" line chart, and ranked bar lists for roles and companies (top 10/25/50). A Weekly / Monthly / Yearly switch sets the chart buckets (12 weeks, 12 months, 5 years, UTC, weeks start Monday) and the ranking window (last 7, 30 or 365 days vs the same span before). The choice is remembered in the browser.
- Role details (`/admin/intelligence/roles/{id}`) and Company details (Overview tab) now open with a **Hiring trend** card: the same chart plus top companies for that role, or top roles at that company.
- **Last 8 weeks** sparkline column on Companies and on Jobs by role.
- New admin-only, read-only API `GET /api/admin/insights`, `/api/admin/insights/roles/{id}`, `/api/admin/insights/companies/{id}`, `/api/admin/insights/sparklines?kind=role|company&ids=` (`server/admin/insights.ts`, routed in `server/auth.ts`). A job counts on `jobs.first_seen_at`; role is `job_role_tags.role_id`. No schema change.
- New dependency: `recharts` ^3.11.3 (admin chunk only). Run `npm install` after pulling.
- Checks (cloud copy of the tree): `npm run lint` passed (UI check, eslint, design tokens, tsc unused, prettier); `npm run build` passed (admin chunk 751 kB, over Vite's 500 kB warning). API queries run against Postgres 16 with 3,000 synthetic jobs: weekly sum matched a direct count, 404/400 on bad role/period. Insights page checked in headless Chromium with a stub session and synthetic data (desktop and phone width); Role and Company detail cards not opened in a browser. No Playwright spec added yet.
- Backups of edited files in `.claude-backup/2026-12-14-insights/originals/`.

## 14 December 2026 · Freshest jobs first in customer feeds

- Jobs for you (`server/customer/matching.ts`) sorted by match score first, so an older, better-scored job sat above a newer one. It now sorts by the date the card shows (`source_published_at`, else `first_seen_at`) newest first; score only breaks ties. The 800-job candidate pick uses the same date.
- Explore's default "published" sort (`server/customer/search.ts`) put jobs with no posted date at the very bottom (`to_timestamp(0)`), even when found today. It now falls back to `first_seen_at`, matching the card date. Cursor uses the same expression.
- Homepage "Recently discovered" (`/api/jobs/recent` in `server/customer/public-service.ts`) and the For You recent fallback (`matching.ts`) were forced to sort by `first_seen_at`, so a job found today but posted 7 days ago sat above one posted 3 days ago. Both now use the "published" sort (posted date, else found date). The section text now says "newest first" and View all opens Explore's default sort.
- TypeScript check passed. Backups in `.claude-backup/2026-12-14-feed-order/` and `.claude-backup/2026-12-14-feed-order-home/`.

## 14 December 2026 · Jobs by role page

- New Job Intelligence tab **Jobs by role** (`/admin/intelligence/role-jobs`, `src/admin/intelligence/RoleJobs.tsx`): jobs found per role in the last 24 hours, 7 days, this month (UTC) and all time, open now and companies, with totals cards. Sort by any column or the Sort by menu; filter by name, category and on/off roles.
- New admin-only API `GET /api/admin/intelligence/role-jobs` (`server/intelligence/service.ts`). Read only; no schema change.
- Test "Jobs by role…" in `tests/intelligence.spec.ts`: admin only, counts match the database, sorting works, no sideways scroll on phones.

## 14 December 2026 · Visual role builder in Job Intelligence

- `/admin/intelligence/roles` now opens a visual builder (`src/admin/intelligence/RoleBuilder.tsx`). The old table is at `/admin/intelligence/roles?view=table`, with a link each way.
- Add a role (name, category, family). Pick a role on the left, then drag job titles (from "Titles without a role" or typed) and skills onto it. Each item also has a + button for keyboard and touch. Click a skill's label to cycle Core, Supporting, Rules it out. Drag a title onto another role in the list to move it. Switches for On, In onboarding and Import new jobs.
- No schema or API changes: it uses the existing `/api/admin/intelligence` roles, aliases and role_skills endpoints, so the admin check, `expected_version` check, version bump and activity log (`classification_logs`) apply to every change.
- Matching (`server/roles/title-tagging.ts` `compileRules`): roles in `role-rules.config.ts` now also match the job titles attached to them in the database (`role_aliases`). Before, those titles were ignored for config roles. Attached titles are cleaned like incoming job titles; the config's exclude terms still win. On the local data (21,513 jobs, 27 attached titles) no job's role changed. The rules version changes when titles change, so the sync worker re-tags jobs.
- Tests: new "Role builder…" test in `tests/intelligence.spec.ts` (desktop and mobile); the roles table test now opens `?view=table`.
## 14 December 2026 · Tech-only roles and companies (migration `tech_only_roles_and_companies_v1`)

- `database/migrations/20261214010000_tech_only_roles_and_companies.sql`, applied by `scripts/migrate.mjs` on every database at startup or release.
- Roles: an explicit list of 317 role slugs gets `is_enabled`, `onboarding_enabled` and `import_enabled` false: exactly the roles off locally after Management Consultant was kept on. Roles not on the list (including roles that exist only on live, such as AI Product Manager) are not touched.
- Companies: an explicit list of 2,546 companies (Jobgether, and companies whose role-tagged jobs were all in those roles on the local data) gets `status = 'inactive'`. Matched by id, or by slug when the id differs between databases. Companies not on the list, including ones added later, are not touched. Listed rows that do not exist are skipped; rows already off are not changed again.
- Old values go to `public.job_roles_flags_backup` and `public.companies_status_backup` (batch `migration_tech_only_v1`), and each company change gets a `company.deactivated` audit row with actor type `system`. Undo by hand with `20261214010000_tech_only_roles_and_companies.down.sql` (not run automatically).
- On a fresh copy of the local database, reset to before 14 December: 317 roles and 2,546 companies changed (the same sets as the local database), 2,546 audit rows; an added AI Product Manager role and a new company stayed on/active; a second run changed nothing; the undo restored all roles and companies.
- Local database: Management Consultant switched back on and its 6 companies reactivated (`company.activated` audit rows; old values in batch `mc-back-on-2026-12-14`). Onboarding, sign-up and sign-in tests pass (24 passed, 2 skipped).

## 13 December 2026 · Any city or country in onboarding, no similar-roles switch

- Preferences step: a "Search a city or country" box next to the popular city chips. Results come from the public `/api/customer/taxonomy/locations` (now open to signed-out visitors like role search; place names only). Names that start with the typed text come first. Up to 5 places; a place and Remote can be picked together.
- Explore: the "Also show … jobs" switch is gone. Hand-picked similar roles are always fetched and shown under "Similar roles" only when the chosen role has fewer than 3 jobs.
- Explore: "Newest jobs for … Change preferences" sits on the "Jobs for you" heading row instead of its own row, so jobs start higher.
- Live database: role tags backfilled after the job_role_tags release (17,665 of 21,413 jobs have a role).

## 13 December 2026 · Pricing page ($9/month Premium), refund policy, fuller terms and privacy

- For Dodo Payments merchant review. New public pages `/pricing` (Free $0 and Premium $9/month, billed monthly, no annual plan, cancel anytime) and `/refund-policy`; `/terms` (now "Terms of Service") and `/privacy` rewritten to match: browsing free, Premium = early alerts and advanced matching, software service only, no placement fees, never applies for you, payments through Dodo's hosted checkout. All in `src/customer/LegalPages.tsx`.
- No checkout yet: Premium buttons lead to sign-up / `/pricing` with "Checkout coming soon". Premium features themselves are not built.
- Business details in `BUSINESS` at the top of `LegalPages.tsx` (sole proprietor, address, contact email, governing law India) were filled in by Durga on 13 Dec. Defaults kept: 7-day refund window, 2-business-day reply, 30-day price-change notice.
- Footer: new `CustomerFooter` in `CustomerNavigation.tsx` (Pricing, Terms, Privacy, Refund) on every customer page; homepage footer links Pricing to `/pricing` and adds Refund Policy.
- Homepage (`marketing-site/`): pricing section now two cards (Free, Premium $9/month); removed "$0 free, always", "That's the whole plan" and "you never pay"; FAQ "Is it free?" mentions optional Premium. Asset version 10.9 → 11.0.
- Routes added to `customerAppPrefixes` (App.tsx), `ALWAYS_OPEN` (onboarding guard), sitemap (`server/customer/seo.ts`, `public/sitemap.xml`) and `robots.txt`.
- Verified: tsc, eslint, prettier, design-token and admin-UI checks pass; vite build passes in a cloud copy and the four pages plus homepage pricing were screenshotted at 1280 and 390 px. Backups in `.claude-backup/2026-12-13-pricing-pages/`.

## 13 December 2026 · Relevant jobs only for a chosen role

- Found on live: a Management Consultant in Bengaluru had 0 matches (0 such jobs in India; 10 worldwide), so "Jobs for you" filled with same-family/category jobs (Executive Assistant, Facilities Manager, operations).
- `matching.ts`: no family/category matching; new `elsewhere_matches` (same role outside the chosen places when fewer than 3 matches); no any-role `recent_fallback` in personalized mode. `/explore` sections and empty message; role step shows open jobs per role. Migration `consulting_role_relationships_v1` adds curated Management/Strategy Consultant links (used by the opt-in "Also show … jobs" switch). See [18](18-SEARCH-MATCHING.md).

## 13 December 2026 · Onboarding asks the questions first, email and code last

- New visitors now answer Name → Role → Preferences first, then give their email and the 6-digit code. `/signup` sends anyone with unanswered questions to `/onboarding/name`. No question or wording added or changed.
- Answers before sign-in are kept in the browser (`src/lib/customer/onboarding-draft.ts`) and saved to the account straight after the code (or Google) sign-in, through the existing `PATCH /api/customer/onboarding/step`. A finished account is never overwritten.
- `GET /api/customer/taxonomy/roles` is now public so role search works before sign-up. `/login` unchanged.
- Files: `OnboardingFlow.tsx`, `CustomerApp.tsx` (guest guard), `EmailCodeAuth.tsx`, `server/customer/service.ts`, tests `onboarding.spec.ts`, `code-auth.ts` (`signUpWithCode` now uses `/login`), `customer.spec.ts`. Backups in `.claude-backup/2026-12-13-onboarding-order/`.
- Verified in a cloud copy: `tests/onboarding.spec.ts` 11 of 11 pass on desktop and mobile; tsc, eslint, prettier, ui:check and design-token check pass. Other customer specs fail the same way with and without this change (blocked font host in that sandbox), so they say nothing either way. The role-count change another session made to the role screen at the same time was kept.

## 13 December 2026 · Stored role per job, exclude rules, "Not relevant"

- New editable rules file `server/roles/role-rules.config.ts` (include/exclude terms per role, role groups, adjacent roles). Title cleanup + tagging at ingestion stores one role and `match_source` (rule/ai/none) in new table `job_role_tags` (migration `job_role_tags_v1`); exclude terms win.
- `/explore` and "Jobs for you" filter on the stored role only. Product Designer covers the product-design group; Visual Designer etc. only with the new "Also show … jobs" switch (`adjacent=1`).
- Backfill/report: `npm run roles:backfill -- --local`. Worker re-tags stale jobs when rules change.
- Optional AI for unclear titles (`ROLE_AI_CLASSIFIER=on` + `ANTHROPIC_API_KEY`), cached once per job. Not tested against the live API.
- "Not relevant" button on job cards (`job_relevance_flags`) and admin Intelligence → "Marked not relevant".
- Tests: `npm run test:roles` (28 pass), `scripts/verify-role-tags.mjs` pass, `verify-step14-search` fixtures now insert tags. Lint unchanged from before (two pre-existing unused variables in ExplorePage.tsx). See [ROLE-RULES](ROLE-RULES.md).

## 13 December 2026 · Onboarding analytics, code-flow tests, new copy and release scripts

- First-party drop-off events: `public.onboarding_events` (migration `onboarding_events_v1`), `POST /api/events`, `src/lib/onboarding-analytics.ts`. No email or code is stored; see [the table reference](DATABASE-REFERENCE/public.onboarding_events.md). `google_completed` is defined but not wired (Google deferred).
- Playwright: new `tests/onboarding.spec.ts` (funnel events, hourly send limits per email and IP, expired code, too many tries, 360 px phone, returning user) and `tests/customer.spec.ts` moved to the email-code flow; all pass on desktop and mobile. `tests/auth.spec.ts` keeps the `/auth/*` password pages for operators; email-link verify and password reset now return to `/auth/sign-in`.
- Copy: sign-up heading "Find new jobs while they’re fresh" with the problem shown under it (`AuthCard showSubtitle`), sign-in "Welcome back", spam hint on the code screen, role and preferences hints, "Newest jobs for …" on first results.
- Release scripts in `scripts/deploy/` (database backup, build in a new release folder, migrate, switch, health check with automatic switch-back; `rollback.sh`) and a GitHub workflow for a `deploy` branch (needs the `DEPLOY_SSH_KEY` secret; not active yet).
- Homepage (`marketing-site/`): hero title "Find fresh jobs. Apply straight to the company.", "No agency, no middleman" in the lead, icon before each hero point (Free account, No card needed, Newest jobs first, No middleman). Paragraph text 20% smaller, with a 13 px floor; a base `p{font-size:.8em}` covers paragraphs without their own size.
- Not run: a full-suite comparison against the previous commit (many admin/ingestion specs already failed before this change).

## 13 December 2026 · Email-code sign-up and three-step onboarding

- `/signup` and `/login` now use a 6-digit email code (Better Auth email-OTP) or Google when configured; new `/verify` screen with paste, auto-submit, tries left, expiry and a 60 s resend timer. Code email has the code only, no links.
- Onboarding replaced with Name → Role → Preferences (skippable) screens, `PATCH /api/customer/onboarding/step`, server-side `profile.onboarding_next`, and a routing guard; finishes on Explore "Jobs for you". Old `OnboardingPage.tsx` removed.
- Per-email/IP code limits in the existing rateLimit table; no migration.
- Verified once locally with a real disposable inbox (see [14](14-CUSTOMER-APPLICATION.md)). Found and fixed: after a wrong code, focus stayed on the last box. Not verified: Google, Playwright suites. Also removed an unused `Check` import in `src/App.tsx` that was failing lint. `src/admin/desktop.css` still fails the Prettier check (already the case before this change).

## 13 December 2026 · Blue full homepage (v10) and sign-in lands on jobs

- **Homepage:** `marketing-site/` was rebuilt in blue, following the founder's reference layout. The page has these sections:
  - hero
  - live product window
  - problem
  - "What you get" bento
  - how it works
  - "For your search" tabs
  - comparison
  - three rules
  - pricing (free)
  - FAQ
  - final CTA

  Details and honesty rules are in `marketing-site/DESIGN.md` (v10). No fake ratings, avatars, logos or quotes.
- **Copy: fresh jobs, not closed-job removal:** the homepage no longer says closed jobs are taken down, because jobs are not re-checked after they are found. The hero, problem section, feature card, steps, comparison, rule 02, FAQ, final CTA and meta descriptions now say the same thing: new jobs appear soon after the company posts them, and the newest are at the top.
- **Old green removed:**
  - `src/theme.css`: every green- or olive-tinted token (ink, muted text, borders, inputs, overlays, shadows and the illustration `--art-color-*` palette, light and dark) was shifted to the brand blue hue, keeping lightness so contrast is unchanged. `--secondary` and `--muted` are now `#eef1f6`.
  - Elsewhere: the favicon, the `index.html` theme-color and the auth email colours are blue/neutral.
  - Only `--success` (and its foreground) stays green, as a status colour, along with the "Open" badges on the homepage.
- **Hero preview:** shows 3 fixed example cards posted "25 min / 1 hour / 2 hours ago" (founder request, homepage only). Only the open-jobs total is fetched live from `/api/jobs/recent`. The real `/explore` page is unchanged.
- **Hero preview:** the hero now shows a copy of the real `/explore` guest board, filled with live jobs. It replaces the made-up mock window.
- **Colour:** the app logo tile (`--brand-icon-bg`) is now blue too. The app theme (`src/theme.css`: `--primary` #2347e8, `--primary-hover` #1b37c4, `--accent` #eef2ff, `--accent-foreground` #1a33b0, `--ring`) and the auth email brand colour (`server/auth-email.ts`) are now blue.
- **Sign-in destination:** sign-in always goes to `/explore` (or a safe `next`). It no longer forces `/onboarding` for unfinished profiles, so setup is offered from the jobs page instead. `signedInHome()` sends non-admins to `/explore` instead of `/account`. The email-verify callback goes to `/login?verified=1`. E2E assertions in `tests/customer.spec.ts` and `tests/customer-completion.spec.ts` were updated but not run.
- **Deployed on scraper-1:** rebuilt on the host. The previous homepage is backed up in `/opt/directapply/home-backup-v8`.

## 13 December 2026 · Homepage v8: the departures board

- The founder said the homepage looked "vibe coded", so `marketing-site/` was rebuilt around one idea: a live board of real jobs. The brief, tokens and what was removed are in `marketing-site/DESIGN.md` (v8).
- **The board** (`app.js`) reads `/api/jobs/recent?limit=50` and shows 8 rows: when found, role, field, place and "Open". The header shows the live total. It re-checks every 60 s and slides in only jobs found after the last check. Rows are filtered so the board never names a company:
  - Titles that contain the company name are skipped.
  - So are titles with "at/for/@ <Name>", a comma or "&".
  - Tails such as " - EMEA" or "(Contract)" are cut off.
  - The board shows one job per company.
  
  It has a pause button, stays still under reduced motion, and keeps 8 sample rows (shown without times) if the API fails.
- **Removed:**
  - the fake social proof (i.pravatar.cc avatars, ★★★★★ "Loved by job seekers")
  - the auto-scrolling card slider with staged "Closed" cards
  - the dashed step path, the ✓/✕ icons and the green CTA block
  - scroll-reveal animations
  - the unsourced "8,800+ companies" claim
  - the placeholder privacy FAQ and the "Sample homepage" footer note
- **Type and tokens:** JetBrains Mono (Google Fonts) is added for data and labels. Satoshi drops to 500/700. The radius is 4px everywhere. `public/_headers` CSP now allows `fonts.googleapis.com` and `fonts.gstatic.com`.
- **Deployed on scraper-1:** the files were copied into `/opt/directapply/current/{dist/home,marketing-site}`. The v7 files are backed up in `/opt/directapply/home-backup-v7`.
- **Checks:** live at about 980px and at 375px, with no layout overflow, and the board shows real rows.
  - Known limit: a brand used as a skill, such as "AWS Solution Architect", can still appear.

## 12 December 2026 · Branded verification and password-reset emails

- `server/auth-email.ts` builds both auth emails. Each has a branded HTML version and a plain-text copy for email apps that don't show HTML.
  - Verify: "Confirm your email". Reset: "Reset your password".
  - Each email has a greeting with the person's first name, one button, the link to copy if the button fails, a "works for 1 hour" line and an "ignore this" line.
  - The HTML uses only tables and inline styles, with no images or remote fonts, so it shows the same in most email apps. Colours come from `src/theme.css`.
- `AuthMail` (`server/auth.ts`) gained optional `kind` ("verify" or "reset") and `name`. Both senders, the Cloudflare Worker (`server/worker.ts`) and the standalone VPS server (`server/web-runtime.mjs`), now send `text` and `html` from this template.
- Both auth links are now set explicitly to expire after 1 hour (`emailVerification.expiresIn` and `resetPasswordTokenExpiresIn`, from `AUTH_LINK_MINUTES`). This matches Better Auth's defaults and the wording in the email.
- Local development (`scripts/dev-real-mail.mjs`, used by `scripts/dev.mjs`): plain `npm run dev` sends auth emails **through Resend only**. It reads `RESEND_API_KEY` and `EMAIL_FROM` from the environment or `.env` and refuses to start without them; the check runs before the local database starts. The local test inbox on port 8025 and the "Open local test inbox" link are gone from normal development. Test and QA modes (`--test`, `--qa-live`) still use the captured inbox on ports 8026–8028, because automated tests read verification links from it. Made-up addresses (`example.test`, `example.com`, `.test`, `.invalid`, `.localhost`) are logged and never sent, to avoid bounces. Links in emails sent from local development point to `http://127.0.0.1:5173`, so they only open on the same computer.
- Resend setup (operator, values not recorded): the sender must be on the verified root domain, because Resend treats a subdomain such as `mail.` as a separate domain. A test send through the production sender was delivered.

## 12 December 2026 · Three-question onboarding, simpler job page

- Onboarding (`src/customer/OnboardingPage.tsx`) is now one screen with three questions: role (required, up to 5), job type (Full-time, Part-time, Contract, Internship; none means any) and location (up to 5 places, plus "Remote jobs only"). It saves through `/api/customer/onboarding/complete`. Experience level, other job types and hybrid or on-site stay at "any" and can be changed on the Preferences page. Suggestions appear only while typing; exact and shorter names rank first, so "United States" picks the country, not "United States Minor Outlying Islands".
- Job page (`/explore`; `/home` redirects there):
  - Up front there is only a "Remote only" switch and one "Filters" button. The button opens a panel with country, job type and date, and shows how many of them are set. Date defaults to "This week" and stays out of the URL; "Any date" is written as `discovered=any`.
  - Role is not on the bar: it is set in onboarding and changed in Profile. Role, category, city, company and salary filters from links still work and show as removable chips.
  - Signed-in people see one "Jobs for you" list. Matches and close roles are shown together, without "Similar role" labels or "Edit preferences" links. The bar filters apply to this list too, and it is hidden when a search or a link filter is used.
- Job card (`src/components/customer/JobCard.tsx`): one line of facts (country only, work type, job type, level, then age), title and company cut to one line, no description excerpt, and an arrow on Apply. `formatJobCardCountry` was added to `Formatting.tsx`.
- Borders: on job seeker pages (`.customer-shell` in `src/theme.css`), fields and dropdowns use the light card border (`--border`). Radios and checkboxes keep the stronger `--input` border so they stay visible. Admin pages are unchanged.
- Checked with a headless browser as a throwaway local account, at 1440px and 390px; the account was deleted afterwards. `CustomerHomePage.tsx` is not routed, and the e2e test `tests/customer-discovery.spec.ts` still checks its old wording, so that test needs a rewrite against `/explore`.

## 12 December 2026 · New roles for common unmatched titles; role-only matches; onboarding asks only for roles

- Job Intelligence (local data, saved through the admin CSV import, versions 9 → 12):
  - 27 new roles: Cashier, Assistant Store Manager, Shift Supervisor, Optometrist, Behavior Technician, Behavior Analyst, Caregiver, Social Worker, Psychologist, Medical Receptionist, Janitor, Property Manager, Security Guard, Food Service Worker, Baker, Hairstylist, Forward Deployed Engineer, Systems Engineer, Salesforce Developer, Business Development Manager, Data Entry Clerk, Mechanic, Field Service Technician, Project Engineer, Project Coordinator, Commercial Driver, Surgeon.
  - 39 "Title contains" rules (`title-<role>`) and 3 exact-title aliases (Account Director, Sales Director, Security Officer).
  - Phrase aliases were not used. They score 85, which is about 60 after the 70% title weight and below the 65 assign threshold when there is no skill evidence, so a phrase alias alone never assigns a role. An admin "assign" rule does.
- Before saving, a dry run of the real classifier over every open listing title gave 22,670 newly matched listings (6,832 titles). 526 already-matched listings gain a second role, for example "RN Case Manager" also gets Care Coordinator.
  - "Test Engineer → QA Engineer" was dropped because it matched hardware test jobs.
  - Role names that would over-match were avoided: "Security Guard" instead of "Security Officer", "Commercial Driver" instead of "Driver".
- The sync worker reclassifies stored listings after the version change, 2,000 titles per pass, and moves companies with newly matched listings to the front of the queue so the jobs are imported.
- Recommendations (`server/customer/matching.ts`): only the chosen role, or the customer's typed title, counts as a match. Related, same-family and same-category roles now go to the separate section, labelled "Similar role: <name>". Before, a Graphic Designer feed had 7 Graphic Designer jobs among 81 other Design-family jobs, all shown as matches. The home page section is now called "Similar jobs".
- Onboarding step 1 and the preferences page ask only for roles: the "Filter by category" dropdown and the category text under each suggestion were removed.

## 12 December 2026 · Admin performance check

- Every admin page was measured locally as admin. Most load their data in about 0.5 s.
- The Dashboard copied the whole monitoring snapshot (122 KB) into `/api/admin/dashboard`. `server/companies.ts` now selects only `overall` and `quality.summary`. The response went from 150 KB to 28 KB (about 280 ms down to about 170 ms), and the page shows the same values.
- Still slow, not changed yet:
  - `/api/admin/intelligence/unmatched-titles` takes about 0.7–1.1 s. It groups about 125,000 open listings that have no role into about 79,000 titles on every request. Refreshing statistics or grouping in two steps did not help, so it needs a summary table kept up to date by the classification worker.
  - Every Job Intelligence tab first loads `/configuration`, which is 304 KB (roles 144 KB, skills 88 KB).
  - The admin JavaScript is one block: `AdminApp` is 77 KB gzipped and the shared `index` is 146 KB gzipped. Loading each page on demand would cut the first load.

## 12 December 2026 · Faster Monitoring, roomier Jobs table, one ATS menu item

- Monitoring:
  - Every Monitoring response used to carry all boards, capped at 10,000 rows, which came to about 4.7 MB. The stored snapshot now keeps the 200 boards that have gone longest without a successful sync, plus `board_counts {total, overdue}` taken from every board. Overview and the overdue alert use the exact counts: 645 of 16,230 boards were overdue, where the old 10,000-row list found 444. Freshness says it shows only part of the list.
  - `overview()` runs the providers, queue and quality reads at the same time. The quality summary reads each job record once with `jsonb_to_record` instead of twice, and the counts are unchanged.
  - Measured: about 1.2 s down to about 0.4 s, and 4.7 MB down to 156 KB. The Dashboard was already under 0.5 s once the first full sync stopped loading the database.
- Jobs table:
  - Visibility is a badge with "Shown" or "Not shown"; the eligibility rules moved into a hover title.
  - Source shows the provider, plus the source status only when it isn't active.
  - Data quality is a single line, "Needs review · 80/100", where "Needs review" links to the job. Below it is the first warning, limited to two lines with a "+N more" count; the full list is in the hover title. The separate Review button is gone.
  - Headers no longer wrap and the column widths are set. Rows went from about 150 px to about 90–108 px.
- Menu: Extraction Methods is no longer its own item. ATS Integrations has two tabs, "Boards" (`/admin/integrations`) and "How each ATS is read" (`/admin/methods`, `src/admin/ats/AtsTabs.tsx`). The menu item stays highlighted on both.

## 12 December 2026 · Admin clean-up: held drafts, monitoring, companies table

- Jobs → Needs review and Drafts show why drafts are held (`src/admin/jobs/HeldSummary.tsx`). The counts are the auto-publish counts from `/api/admin/sync/publication`, and only the rules switched on are listed. "No role" and "Location not recognised" link to the matching drafts. The jobs-list `missing=location` filter now uses the auto-publish location rule: no recognised place and not remote.
- Monitoring:
  - "Last successful sync" now reads `max(last_success_at)` over all boards. Before, it read from the 10,000-row board list sorted oldest-first, which could miss the newest success and show "No successful run".
  - Overdue boards raise one summary alert (`boards.overdue`) instead of one per board, so about 470 open alerts became 10.
  - Workers that shut down, or that have sent no heartbeat for over a day, show as "stopped" rather than "unavailable".
- Companies:
  - Default sort is now Most jobs (`jobs_total_desc`), and the sort labels were shortened.
  - A "Show 25/50/100 per page" picker sits next to Sort. The bottom picker also offers 25/50/100; the server still accepts 10.
  - The Industry column, which was always empty, is gone.
  - Columns are renamed "Jobs · 24h" and "Jobs · all time", matching the Roles columns. The old tooltip text ("since 9:00 AM Asia/Kolkata") was wrong; the count is a rolling 24 hours.
  - Headers no longer break per letter and domains no longer split mid-word. The table has fixed column widths and scrolls sideways below 900 px.
  - Checked in the browser at 1440 px and 1024 px. 100 per page showed "1–100 of 15,994".
- Normalization: the "Job Categories and Roles" and "Unclassified Review" tabs were removed, because roles now come only from Job Intelligence. The Overview links to Job Intelligence → Roles. The role rule engine still runs, but its result is replaced (see below).

## 12 December 2026 · Job Intelligence is the only source of a job's role

- Before: Normalization (`classifyRole`) and Job Intelligence (`classify`) each picked a role. 1,633 of 3,427 jobs had a Job Intelligence role but no Normalization role. That held them as drafts with "No reliable role rule matched", blocked auto-publish and halved the Roles job counts.
- At ingestion (`server/jobs/repository.ts`), `applyIntelligenceRole` (`server/jobs/admission.ts`) puts the Job Intelligence primary role and category on the normalized job and drops the legacy role warnings.
- `refreshEffectiveJobs` (`server/jobs/effective.ts`) uses the primary `job_role_mappings` row and drops the legacy role warnings when a role is set. Admin role overrides still win; there were none.
- When reprocessing in Job Intelligence changes a job's primary role, `processJob` refreshes that job's effective values.
- `scripts/refresh-effective-jobs.mjs --local` recomputed all 3,986 jobs. It then moved the 277 companies with newly publishable drafts to the front of the sync schedule, because only the worker, which holds the board lease, may publish. Result: drafts missing a role fell from about 1,633 to 20, and 1,131 drafts became publishable.

## 12 December 2026 · Create role form fixes

- "Create role" (and every Job Intelligence create form) rendered below the 25-row list, so it looked like nothing happened. It now scrolls into view and focuses the first field.
- When a required field (for example Category or Family, which are custom selects) is empty, the browser blocked the save with no message. It now says what is missing, for example "Fill in: Category, Family."
- The slug is filled in from the name until it is edited by hand. New records use the slug as their stable id (`frontend-developer`, like the seeded roles) instead of a random UUID.
- The server create path was checked with a rolled-back insert and works unchanged.
- Labels: "Category Id" and similar now read Category, Family, Role, Related role and Skill, in forms and tables. Form titles are singular ("Create role").
- Checked in the browser as admin (no role saved): the form scrolls into view; an empty save says "Fill in: Name, Slug, Category, Family."; the name "Front-End & UI Engineer" fills the slug `front-end-and-ui-engineer`. The Roles table showed live counts sorted by Most jobs, and the Software Engineer 24h link opened 161 matching jobs with both filter chips.

## 12 December 2026 · Method sheets for Ashby, Workable, SmartRecruiters

- `src/shared/extraction-methods.ts` now has full `documented` sheets for Ashby, Workable and SmartRecruiters, alongside Greenhouse. Each covers setup inputs and examples, endpoints, pagination, posting date, field mapping, the per-run steps and limits, all taken from the adapters.
- Ashby's `publishedAt` is marked not trusted because it is the last publish date. Summary table: `PROJECT_KNOWLEDGE/EXTRACTION-METHODS.md`. Code behavior is unchanged.

## 12 December 2026 · Full sync started, live role counts

- Local only: the sync worker (`npm run sync:local`) was started for all 15,740 enabled company schedules. `sync_settings.concurrency` was raised from 3 to 10; `provider_concurrency` stays at 2 because Workable returns 429 when pushed. The worker reads settings every tick, so no restart was needed.
- Measured pace at concurrency 6 was about 13 companies a minute. Companies whose stored listings match an import-enabled role are moved to the front of the schedule.
- `useCompanyResource(path, { refreshMs })` (`src/admin/companies/api.ts`) can now refresh quietly in the background. It keeps the current rows on screen and only runs while the tab is visible. Job Intelligence → Roles uses it every 15 seconds, so the job counts update live.
- Roles can be sorted by "Most jobs" (`sort=jobs`: all-time count, then 24h count, then name).

## 12 December 2026 · Job counts per role

- Job Intelligence → Roles has two new columns, "Jobs · 24h" and "Jobs · all time". Both count jobs by their effective role (`job_effective_values.normalized_role_id`). The 24-hour column uses the rolling `first_seen_at` window, the same as the dashboard's "Found · 24h".
- Each count links to the admin jobs list filtered to that role: `/admin/jobs?role=<id>`. The 24-hour link adds `&discovered_within=24h`, a new jobs-list filter (only `24h` is accepted), which shows as a removable "Discovered: Last 24 hours" chip.
- New index `effective_role` (migration `20261212010000_role_job_counts_index.sql`) keeps the counts fast. All 374 roles are counted in about 8 ms.

## 12 December 2026 · Job import turned on for every role

- At the owner's request, `import_enabled` is now true for all 374 enabled roles in `public.job_roles` (it was on for 2: Product Designer and UI/UX Designer).
- The change ran in one intelligence transaction. It is recorded in `classification_logs` as `role.import_enabled.bulk`, and the classification version moved to 9.
- When the sync worker next runs, `listings.reclassify()` re-checks the stored open titles. Companies with newly matching listings that have not been imported yet move to the front of the sync schedule.
- At the time of the change, 22,182 of 53,822 indexed open listings matched a role (190 under the previous two roles). The first passes will therefore fetch many job details and grow the database: it was 586 MB before the change.
- To undo for a role, turn off its import setting in Job Intelligence → Roles. Jobs already imported stay until their source closes them.

## 12 December 2026 · Smaller filter chips

- Active filter chips on Explore and Companies (`FilterChip` in `src/components/customer/Controls.tsx`) are now compact.
- They are 28px tall with 12px text, and the remove button is 20px. Before, the button used the 44px `icon` size, which made each chip taller than the search field.

## 12 December 2026 · Ashby, Workable, SmartRecruiters and Greenhouse company imports

Companies came from the owner's provider sheet. They were imported through the normal admin import pipeline, using the default settings: existing companies are reused and connections are tested. The imports ran one at a time.

| Import | Rows | Imported | New companies | Job pages connected |
| --- | --- | --- | --- | --- |
| Ashby | 4,276 | 2,931 | 654 | 2,968 of 2,985 Ashby |
| Workable | 4,410 | 4,400 | 3,810 | 4,400 of 4,400 Workable |
| Greenhouse (websites added to the sheet) | 6,231 | 6,142 | 2,357 | 6,153 of 6,159 Greenhouse |
| SmartRecruiters | 11,514 | 783 | 368 | 784 of 784 SmartRecruiters |

- Totals are now 15,994 companies and 16,230 job pages (8,805 and 8,581 that morning).
- Skipped rows and their reasons are in the repository root as `ashby-`, `workable-`, `greenhouse-` and `smartrecruiters-skipped-rows.csv`. Almost all of them have no website, which is required: 10,731 of the SmartRecruiters rows have only a SmartRecruiters page.
- **Duplicates.** The database allows one company per website domain (ignoring `www.`) and one job page per provider, region and board identifier. A check after the imports found 0 of either.
- **Open data issues, not yet fixed:**
  - About 15 companies have a job-board or hosting address saved as their website (for example `boards.greenhouse.io` or `apply.workable.com`). Any later row with the same address would be matched to that company.
  - Four companies appear twice, under a `careers.` or `jobs.` subdomain and under their main domain: team.blue, Easyfairs, Telenor and Rentokil Initial.
- **Operations notes:**
  - One import file is limited in rows, so the 11,514-row SmartRecruiters tab was uploaded as only its 783 rows with a website.
  - A batch that stops halfway (the computer slept) resumes safely: leases expire and rows that were already processed are kept.
  - Workable rate-limits connection tests during bulk imports. The tests retry in the operations worker.

## 12 December 2026 · Homepage: How it works, slider, FAQ

- Added a dark "How it works" section after the hero. It has three job-seeker steps on a dashed path, each with a small product picture, and makes no mention of how jobs are collected.
- New page order: hero, How it works, free account, comparison, FAQ. The nav follows the same order.
- The hero card slider now always runs, including when the OS reduced-motion setting is on (the owner's decision).
- The FAQ is now an accordion: one answer is open at a time. There is also less space between each question and its answer.
- Details are in `marketing-site/DESIGN.md` (v7).
- **Conversion pass.** The homepage now promises only what the product does:
  - The "saved jobs" perk was removed, because the app has no save feature.
  - The free account is now sold on its real perks: company names are hidden from guests on /explore and shown after sign-up, and matches are based on the user's preferences.
  - "Free account · no card needed" now sits under the hero button.
  - A FAQ was added for "Why can't I see the company name?".
  - The company count is now 8,800+ (8,805 in the database).
  - The logo matches the app: a green tile with an up-right arrow, with "Straight" in a lighter weight.

## 12 December 2026 · Administrator accounts protected on the Users page

The Users page now has two views, **Customers** (default; it always requests `role=user`) and **Administrators** (`?role=admin`). The Role field is gone from the filter drawer.
- Admin rows show **View** instead of **Manage**. The admin detail panel has no account-action form, only a note that administrator access changes use the trusted operator procedure.
- Server: `userAction` (`server/admin/repository.ts`) returns 403 `ADMIN_ACCOUNT_PROTECTED` for `suspend` and `revoke_sessions` when the target is the acting administrator or any account with role `admin`. `restore` is still allowed.
- Before this change only the final usable administrator was protected (DB constraint), so an admin could suspend or sign out themselves or another admin from this page.

The customer suspension test (`tests/admin-completion.spec.ts`) is unaffected. Check: `tsc` and ESLint passed; the screen was not clicked through (no admin session available to the agent).

## 12 December 2026 · Compact admin stat cards

`StatCard` (`src/admin/Dashboard.tsx`) now shows only the label and number. The icon tile and the info tooltip are no longer rendered; the `icon`, `info` and `supporting` props are still accepted so existing callers compile. A closing block in `src/admin/desktop.css` removes the fixed minimum height and the value margins. Padding is now `--space-3`/`--space-4` with a `--space-1` gap. Check: on `/design-system` a stat card measures about 83px at its natural height, with no icon or tooltip; `tsc` and ESLint passed.

## 11 December 2026 · Simpler admin review and Job Intelligence

Dashboard stat cards are fully clickable: a stretched title link via `data-linked` in `desktop.css`, with the info button kept above it. Needs review now shows the issue reasons in the job list with a Review button. Job details open with a two-step checklist (fix what's flagged, then publish) in place of the buried "Data quality review" block; resolved and dismissed issues show as "Review history". The single "Publish Job" button moved into the checklist.

Job Intelligence has five main tabs plus a "More" row, a Start here explainer with Add a role, Titles without a role and Test a title, and technical panels folded away. Plain labels replace terms like "Classification Tester" and "Unmatched Titles". No API, permission or data changes.

Checks: `tsc` and ESLint passed on `src/admin`. The screens were not clicked through: no admin session was available to the agent, and the local admin password is the user's.

## 11 December 2026 · Lever company import and one button style

**Lever import (local database).** The "Lever" tab of the ATS list sheet (2,039 rows) went through the standard admin bulk-import pipeline (upload → map → validate → confirm with `importDefaults` → import → connection verify), batch `44decb92-6013-46a2-857b-7a99cc67f7cb`. Results:
- Validation: 999 rows valid; 1,040 rejected (1,024 had no website, 104 of those also no name; 8 had invalid board identifiers; 8 had other name or URL errors). The rejected rows, with reasons, are in `lever-skipped-rows.csv` at the repo root for completion and re-import.
- Of the valid rows, 852 matched existing companies and boards and were reused. The import created 131 companies with boards and added 16 boards to existing companies.
- Lever boards: 1,006 total; 1,003 connected and 3 failed (connection checks left in retry).
- Totals: 8,674 → 8,805 companies and 8,434 → 8,581 boards.

**Buttons.** The app now uses the homepage brand green.
- `src/theme.css`: `--primary` #1a7a47, `--primary-hover` #0f5531, `--ring` #1a7a47, `--accent` #e2efe5, `--accent-foreground` #0f5531. These match `--accent` and `--accent-ink` in `marketing-site/styles.css`. Dark-mode tokens are unchanged.
- `src/components/ui/button.tsx`: the label weight is now bold, and the default hover uses `--primary-hover`.
- `src/components/auth/auth-card.css`: the submit button uses `--radius-control` (8px), weight 700 and `--primary-hover`.

Check: filled buttons on `/explore`, `/login`, `/signup`, `/forgot-password`, `/companies`, `/privacy` and `/admin/login` all render #1A7A47, weight 700, 8px radius in Satoshi, matching the homepage `.btn`.

## 11 December 2026 · Main-domain entry gate and ApplyStraight brand

**Entry gate.** `server/home-gate.ts` decides `GET /`. A request carrying a Better Auth session cookie (`better-auth.session_token` or `__Secure-better-auth.session_token`) gets a 302 to `/explore`. Everyone else gets the ApplyStraight marketing homepage at `/`. Only the cookie's presence is checked, with no database call, so a stale cookie lands on the public `/explore`. Where it applies:
- the Vite dev server (`applystraight-home` plugin in `vite.config.ts`, which also serves `marketing-site/` files under `/home/`)
- the Node runtime (`server/web-runtime.mjs`, which reads `dist/home/index.html`)
- the Cloudflare worker (`server/worker.ts`, which fetches the `/home/` asset)

The build copies `marketing-site/{index.html,styles.css,app.js}` to `dist/home/`. The React `/` route (`RootEntry`) forces a full page load so in-app links to `/` reach the gate, and goes to `/explore` instead if `/` was already a full load (no gate in front). Checks:
- 7/7 gate unit cases passed.
- A temporary Vite server on :5180 returned the homepage (200) for a guest `/` and `302 /explore` with a session cookie, and served `/home/*.css|js`.
- `vite build` emitted `dist/home/*`.
- `tsc --noEmit` passed.

The Node and Cloudflare paths were not run. Known limit: `public/_headers` CSP (`img-src 'self' data:`) blocks the homepage's placeholder avatars from i.pravatar.cc on Cloudflare; self-host real avatars under `marketing-site/`.

**Brand.** User-visible "DirectApply" is now "ApplyStraight" across the app: logos, titles, metadata, auth screens, legal and profile copy, SEO titles, auth email subjects, the 404/410 job copy and the root `index.html`. Matching test assertions were updated. Internal identifiers are unchanged on purpose: database schemas and roles (`directapply_auth`, `directapply_server`, `directapply_queue`), `set_config('directapply.*')` keys, HMAC salts, storage keys, the package and Worker names, and the schema.org `directApply` field. The codebase and documentation keep "DirectApply" as the code name. Checks: no visible "DirectApply" on `/explore`, `/login` or `/privacy`; `tsc` passed. ESLint shows only the 4 pre-existing Explore errors.

## 11 December 2026 · Explore: freshest first, 800px feed

Default job sort is now `published` ("Newest employer date") for every request, searches included (`parseCustomerSearchParams` in `src/shared/jobs-discovery.ts` and the Explore page's initial filters). Relevance and the other sorts remain selectable. Jobs without an employer date sort after dated ones. The Explore page container is capped at 800px through a new `--container-feed` theme token (`max-w-feed`). Checks: `tsc --noEmit` passed; locally the page shows "Newest employer date", requests `sort=published`, and the container measures 800px. ESLint reports 4 pre-existing `design-system/tokens` errors in Explore's filter dropdown markup (lines ~191, 647, 650, 716) that this change did not touch. The running dev server must be restarted before API calls *without* a `sort` parameter use the new server default.

## 11 December 2026 · App landing page removed

The app's `/` route no longer renders the old `Landing` page ("Discover your next opportunity"). It redirects to `/explore`. The public homepage is the separate ApplyStraight marketing site (`marketing-site/`). Removed `Landing`, the now-unused `Footer` and five unused icon imports from `src/App.tsx`. Checks: `tsc --noEmit` and ESLint passed; locally `/` lands on `/explore` with no page errors.

## 11 December 2026 · Guest job cards hide the company

Signed-out visitors see job cards without company name, logo or excerpt (blurred placeholder), and every click on a card goes to `/signup?next=…`. Added `useOptionalCustomerSession` in `src/lib/customer/session.tsx`. Checks: `tsc --noEmit` passed; ESLint and Prettier passed on the changed files; guest Playwright check on local `/explore` passed. See [14 Customer application](14-CUSTOMER-APPLICATION.md).

## 11 December 2026 · Auto-publish completeness rule

Auto-publish is on by default after migration, requires role and location in addition to title, apply URL and description, publishes drafts that later become complete, and is configurable under Synchronization → Overview. See [JOB-PIPELINE.md](JOB-PIPELINE.md).

## 11 December 2026 · Satoshi typography and type scale tokens

Replaced Syne (Google Fonts) with Satoshi from the Fontshare CDN (preconnect + stylesheet in index.html, CSP allows api/cdn.fontshare.com) across admin and customer apps. Added a semantic type scale (display, h1-h5, body-lg, body, small, caption, overline) with size, line-height and letter-spacing tokens plus Tailwind utilities, remapped Tailwind text sizes to the scale, and replaced every component font size in src CSS (except logo wordmarks and decorative illustrations) with the tokens; 19 unused `--type-size-*` tokens were removed. Google Fonts was removed from index.html and the CSP. Updated the font check in `scripts/check-admin-ui.mjs` and the font test in `tests/desktop-admin.spec.ts`. Verified on a copy of the tree: `tsc -b`, `check-design-tokens`, `ui:check` (0 violations) and `vite build` passed; eslint and prettier show only pre-existing issues in ExplorePage and five untouched TSX files. Playwright and browser QA were not run. Backups: `.claude-backup/2026-12-11-typography/`. See [19-DESIGN-SYSTEM.md](19-DESIGN-SYSTEM.md).

## 11 December 2026 · Keep jobs, identity-based newness, listing index, adaptive schedules

Stopped all job deletion; new jobs are unseen IDs with a 30-day staleness limit (7 days on baseline); rolling 24h counts; `public.job_listings` thin index with title-only role classification and reclassification on taxonomy change; Unmatched Titles admin tab; adaptive per-company schedule tiers. Details and verification: [JOB-PIPELINE.md](JOB-PIPELINE.md).

## 11 December 2026 · Extraction methods and incremental Greenhouse runs

Added `src/shared/extraction-methods.ts` and the `/admin/methods` page. Scheduled Greenhouse syncs skip unchanged tracked jobs (`greenhouseKnownUpdatedAt` in `server/ats/extraction/engine.ts`, `knownUpdatedAt` in `import-lookup.ts`) and emit `extraction.incremental` counts from `server/sync/worker.ts`. `detectBoard` accepts Greenhouse embed URLs. Added two cases to `tests/providers.spec.ts`. TypeScript passed; Playwright, build and browser QA were not run.

## 11 December 2026 · Responsive job cards and Explore controls

The logo sits beside the job title and company name. Location appears with employment and workplace tags. View details and Apply are at the top right on wide cards and below the excerpt on narrow cards. Filter and the desktop sort dropdown share a white field surface, control height, radius and text size. Both use shadow-free triggers. The sort dropdown exposes its name to screen readers and displays the selected order.

## 11 December 2026 · Explore listing details and header alignment

Grouped the Explore heading and subtitle on the left and the Filter and Sort controls on the right in the same desktop row. Removed the salary strip from shared customer listing cards. Chromium verified one desktop row at 1024 and 1440 px, a stacked layout at 320, 390 and 768 px, and no horizontal overflow at those widths. For a job with published pay, the salary appeared in job details and was absent from its listing card. The minimum salary submenu opened. The production build passed.

## 11 December 2026 · Compact cascading Explore filters

Replaced the wide desktop filter panel and quick filter buttons with one compact Filter menu and cascading category submenus. Added in-menu search for large lists and retained existing URL-backed selection state. Sorting remains a separate dropdown. The mobile filter sheet uses compact multi-select dropdowns with search for large lists. The production build passed; desktop menu visuals were checked locally, while mobile visual QA and automated browser tests were not performed.

## 11 December 2026 · Consistent Explore control radius

Changed the quick-filter buttons to the same shared medium corner radius as the workplace and More dropdown triggers. TypeScript and the production build passed; browser QA was not performed.

## 11 December 2026 · Customer account and filter alignment

Added a chevron beside the customer name in the existing header account dropdown. Matched Explore quick-filter button heights to the 44px workplace and More filter triggers for a consistent, aligned control row, while preserving pill versus rectangular shapes. The TypeScript and production build passed; browser QA was not performed.

## 11 December 2026 · Explore filter canvas

Removed the enclosing white card styling from the Explore heading and quick filter area. Kept the same controls on the existing light page background and preserved their behavior.

## 11 December 2026 · Header-only live search and admin sidebar cleanup

Moved debounced customer search and autocomplete into a narrower shared header field, removed the duplicate Explore search form and its separate submit button, and kept URL-backed results updating while typing. Removed the duplicate administrator identity block from the desktop sidebar and mobile navigation drawer; account settings and sign-out remain in the header menu.

## 11 December 2026 · Customer header search, filters and job actions

Added a responsive customer header search that submits to the existing Explore query URL. Removed Jobs and Companies navigation links. Workplace and advanced filters now share the same popover surface. Moved View details and Apply beside each job title, with company identity below the title; retained full-width job rows, the job detail sheet and application tracking.

## 11 December 2026 · Full-width customer job rows and Syne typography

Changed the entire customer Explore feed to show one full-width job per row on desktop, tablet and mobile, so personalized matches and remaining search results use a consistent layout. Switched shared sans and serif typography to Syne from Google Fonts through the central font-family token. Hid the admin navigation scrollbar indicator while retaining sidebar scrolling. Added a company-row sync action and a provider-wide ATS action to queue eligible boards through the existing worker system.

## 10 December 2026 · Smaller ATS requests

Lever connection checks validate one page of up to 50 records. Extraction requests 50 records per page and continues within its existing time and byte budgets. Greenhouse scheduled sync and direct imports read a lightweight list and fetch full details for tracked jobs and new jobs inside the fixed 09:00 IST window. Ashby continues to use its publication date with the shared admission policy.

## 10 December 2026 · Company registry sorting and job counts

Added fixed-window jobs-found and total tracked ATS job counts to the administrator company registry, with ascending/descending sorts for company name and both counts. The “24h” count follows the established 09:00 Asia/Kolkata window and measures first discovery by DirectApply. The focused company browser/API suite passed 10 desktop/mobile tests.

## 10 December 2026 · Compact customer card actions and optional facts

On the Explore job cards, moved View details before Apply and shortened the application action to “Apply.” Added an optional two-line job description excerpt. Compensation, workplace, employment and seniority rows now disappear when values are unavailable or unknown; the Apply action is omitted when the official link is not valid. The existing full-width recommendation/detail cards retain their current actions.

Dates below come from migration filenames and existing reports; they are not invented Git commit dates. Git HEAD/author history is unavailable in the inspected checkout.

| Evidence period                          | Established work                                                                                                                         | References                                               |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| 29–30 November 2026 migration series     | Better Auth/admin security, companies/boards, extraction activity, normalization, storage and job management                             | Actual ordered SQL files and historical reports          |
| 1–2 December migration series            | Lever/Ashby extraction, synchronization/worker controls, administrative completion/audit                                                 | scripts/migrate.mjs and archived phase 10–12 reports     |
| 2–3 December historical live QA          | Cloudflare/Spotify/Notion/Prima public source/API reconciliation                                                                         | Historical verification and sanitized evidence register  |
| 4 December migrations                    | Company daily schedules and company-only/default schedule corrections                                                                    | company schedule migrations and synchronization tests    |
| 5 December migrations                    | Job intelligence, customer foundation/search and search performance                                                                      | Actual migration/source records, customer/phase 13–14 QA |
| 6 December customer completion migration | Saved jobs, reports, application click/SEO completion                                                                                    | Customer completion implementation and tests             |
| 5–6 December design-system work          | Central theme/typography/geometry, shared controls, registry/detail hierarchy and enforcement                                            | Preserved design-system QA; later source inspection      |
| 6 December unfinished Step 16            | Parameterized independent QA ports; partial Node production adapter and smoke tooling; fresh regression failures recorded                | Step 16 initial audit, command records and known issues  |
| 6 December knowledge handover            | Centralized source/schema/API/route/feature references, historical consolidation, editable diagrams, isolated screenshots and validation | This folder and documentation validation results         |

For future changes, append concrete behavior, source/migration/API impact, compatibility and executed test evidence. Attribute a commit only when a real commit exists. Keep prior reports intact but mark their milestone scope rather than presenting them as today's release status.

## 9 December 2026 — Local PostgreSQL independence

Moved 22 active migrations to `database/migrations` and preserved original SQL hashes and migration IDs. Archived one unused provider-specific identity migration without running it. Updated migration and test paths; removed unused Supabase environment entries. Kept the current local PostgreSQL cluster, Better Auth credentials, source data, queues and worker setup in place. Added `npm run db:check` and explicit `npm run db:migrate -- --local` support. The company detail security test now checks the already-public profile response and explicitly verifies that internal fields remain excluded. Validation evidence: [migration report](POSTGRESQL-INDEPENDENCE.md).

## 9 December 2026 — Company contract and standalone PostgreSQL completion

Resolved the two historical anonymous company-detail expectation failures against the existing guest discovery/security contract. Expanded the real HTTP fixture to assert the exact public response by ID/slug for guest/customer, guarded admin reads, rejected public writes, cached deactivation/missing 404 and reactivation. The company suite passed 10 checks across desktop/mobile; public access and authorization rules were preserved.

Wired `npm start`, web health, restricted runtime-login provisioning and standalone runtime testing. Strengthened the independence check to cover transitive SDKs and hosted-service calls in active SQL. Corrected the Node smoke fixture to respect role-change session revocation, and fixed a real oversized-request socket reset in the Node adapter.

Completed Step 15 + standalone core PostgreSQL parity fixes (9 December 2026 follow-up):

- Replaced `ON CONFLICT DO UPDATE` with `ON CONFLICT DO NOTHING` + `SELECT` in `server/customer/saved-jobs.ts` so `directapply_server` needs only `SELECT, INSERT, DELETE` privileges on `public.saved_jobs`.
- Aligned `src/customer/JobDetailPage.tsx` apply CTA visibility (`hidden lg:block` / `lg:hidden`) and added Step 15 tests to `scripts/test-worker.mjs`, `scripts/verify-step15-completion.mjs`, and `tests/customer-completion.spec.ts`.
- Unified core PostgreSQL `_FILE` secret and URL validation (`postgresUrlConfiguration`) across `server/runtime-config.mjs`, `scripts/migrate.mjs`, `scripts/provision-runtime-logins.mjs`, `scripts/sync-worker.mjs`, `scripts/sync-health.mjs`, `scripts/seed-intelligence.mjs`, and `scripts/admin-role.mjs`, and added baseline security headers to static asset responses in `server/web-runtime.mjs`.
- Resolved `QA-003` mobile guest search race in `src/customer/ExplorePage.tsx` and stabilized `pg-boss` child-crash test supervision timing in `scripts/verify-sync-edges.mjs`. Re-rendered all `57` Mermaid diagrams (`validate.mjs` `CONDITIONAL GO`, `0` findings) and verified `npm run test:runtime` (`17` checks), `npm run test:sync` (`34` checks), `npm run test:worker`, `20` customer+project Playwright checks, and `249` non-customer regression checks (`9` skips, `0` failures). See [Phase 15 QA](QA-REPORTS/QA_REPORT_PHASE_15.md) and [single-server runbook](STANDALONE-POSTGRESQL.md).

## 9 December 2026 — Administrator taxonomy to customer role matching

Updated classification dispatch to automatically discover stale active jobs after taxonomy version changes, enqueue them in 100-job slices, coordinate concurrent discovery with row locks, and avoid repeating a completed version sweep on every poll. Updated admin configuration feedback to describe background reclassification and customer matching. Added an isolated integration scenario for the full admin alias → classified role mapping → published job → customer-selected role result path. Evidence: [role matching QA](QA-REPORTS/QA_REPORT_ADMIN_CUSTOMER_ROLE_MATCHING.md).

Configured the local `UI/UX Designer` admin role with four additional title aliases and a guarded title rule matching UI/UX or UX/UI plus designer/design. Reprocessed 50 active title candidates through the shared classifier: 33 UI/UX Designer, 15 unclassified for review, 2 other roles. The 50 remain draft; no customer-visible publication was performed. See [role matching QA](QA-REPORTS/QA_REPORT_ADMIN_CUSTOMER_ROLE_MATCHING.md).

On 9 December 2026 the administrator publication workflow published all 33 reviewed local UI/UX Designer openings. All 33 passed the customer eligibility check after publication.

Jobs opens one searchable feed at /explore. The default feed places up to eight personalized matches first and deduplicates cards by job ID. /home redirects to the feed and preserves search parameters. Profile is under Account. Text inputs, textareas and select fields use the shared white field surface.

The desktop Jobs filter bar keeps workplace, discovery time and advanced filter controls on one row. All workplaces includes every workplace type. Mobile uses the Filters drawer.

Company directory filters use left-aligned field labels, compact panel spacing and separate control IDs for the desktop sidebar and mobile drawer.

## 9 December 2026

Scheduled syncs and administrator ATS imports now apply a rolling 24-hour admission window to unseen jobs.

## 10 December 2026 · Role-based ATS imports

Added per-role ATS admission controls and a board import preview. The local configuration enables UI/UX Designer and Product Designer. Existing jobs stay eligible for source updates. [Admin workflow](13-ADMIN-APPLICATION.md) · [Verification](23-PROJECT-STATUS.md)

## Career source setup, 10 December 2026

Added employer career-page discovery, simplified board setup and six SAP employer profiles. Verified seven boards including Sopra Steria and saved company records for the 20-domain review. [20-employer source and coverage report](QA-REPORTS/SERVICE-EMPLOYER-CAREER-SOURCES.md).

Added and configured the Hexaware Oracle Recruiting board. Verified all 315 requisitions, including alphanumeric IDs, in two requests.

## 10 December 2026 · Capgemini country feeds

Added dedicated Capgemini Careers country feed support for India (`in-en`) and the US (`us-en`), including their distinct official page paths, shared JSON API, country-aware pagination and separate board constraints. The adapter maps job details while treating indexing timestamps as unavailable for publication-age checks. New jobs with unknown posting dates continue to be excluded under the existing 24-hour rule.

Verification: the public feeds returned 930 India and 599 US results. Local migrations for both country routes are applied; TypeScript passed; all 20 desktop ATS/extraction tests passed. No country board has been created in the admin database yet.

Verification: local PostgreSQL migration applied; TypeScript passed; all 19 desktop ATS and extraction tests passed. The knowledge-base validator still returns NO GO for repository-wide existing inventory, link, source snapshot, environment, source-contract and diagram checks; the Capgemini feature reference itself passes.

## 10 December 2026 · Fixed daily admission cutoff

Aligned unseen-job admission with the existing 9 AM–9 AM Asia/Kolkata cleanup and customer window. Documented that daily pruning removes older records and causes the admin total to decrease at the cutoff.

## 10 December 2026 · Rule-based automatic publication

Set the local synchronization publication policy to `auto`. Boards inheriting the global policy will automatically publish newly ingested jobs only after the fixed daily admission and enabled-role checks, and only when publication validity, active source state, duplicate suppression, admin blocks and admin edits permit it. The policy change does not retroactively backfill existing drafts. Local worker health was healthy (one active worker, zero expired attempts); see [business rules](11-BUSINESS-RULES.md), [worker behavior](17-WORKERS-SYNCHRONIZATION.md) and [project status](23-PROJECT-STATUS.md).

## 10 December 2026 · Publish eligible Product Designer jobs

The 20 existing Product Designer drafts passed active-company, enabled-role, publication-validity, safe apply-link, duplicate, admin-block and open-review-blocker checks. Published them with the standard audited job-management action. All 20 became customer-eligible and the running customer jobs API returned HTTP 200 with `total: 20`. The local database currently has no customer profiles or preference rows, so personalized recommendations for a specific account could not be verified; public customer discovery is verified. See [project status](23-PROJECT-STATUS.md).

## Dashboard metric title alignment

Removed the dashboard heading help button, shortened the 24-hour metric title, and placed each metric tooltip beside its single-line title.

## Company registry ATS filter

Added a provider filter to the company registry and made dashboard ATS rows open the registry filtered to companies with that provider configured.

## Customer job cards

Changed customer job listings to one full-width card per row. Put the job title above the company name, reduced excess space before the actions, and made action buttons full width and stacked on mobile. Kept location, posted/discovered time, employment type and optional salary; removed role/category/seniority tags, match-reason badges and description excerpts. See [customer application](14-CUSTOMER-APPLICATION.md).

## Admin job count investigation

Verified the list pagination does not cap results at 20. The database/API had 20 records; 102 of 106 recent scheduled syncs completed but created no rows because 3,161 source records failed the date-window or enabled-role admission checks. The worker and scheduler were healthy. Recorded 20 separate manual-sync retries by provider error for follow-up. See [troubleshooting](25-TROUBLESHOOTING.md) and [project status](23-PROJECT-STATUS.md).

## Full ATS sweep started

Queued 6,367 eligible boards across 6,365 active companies using the durable sync queue. Reused 20 active tasks, added 6,347, and saw no enqueue errors. The configured 9 AM Asia/Kolkata window and UI/UX Designer/Product Designer role filters remain active. The worker is draining the queue; record final results after it completes. See [project status](23-PROJECT-STATUS.md).

Early progress check: 186 syncs completed during the latest 10-minute interval, one was running, 6,226 remained in backlog and 19 were retrying. Worker health was healthy with zero expired attempts. The current 20 jobs were unchanged; final import results are pending queue completion.

Latest sweep snapshot: 6,526 runs in 45 minutes observed 18,963 source rows, created/updated zero, and recorded 18,961 aggregate admission exclusions plus 8 role-review exclusions. The queue still had 5,553 pending, 12 retrying and 2 running. Date-versus-role exclusion reasons are not separately persisted. The sweep remains active.

# 10 December 2026 · Customer job discovery home

Restyled the shared Jobs/Explore page to follow the supplied compact job-board layout: clear heading, search-first controls, live result count, dynamic role shortcuts and responsive three-column desktop job cards. Cards show title, company, available compensation, work mode, employment, seniority and direct application/details actions. Added Jobs and Companies navigation links, preserving the existing search, URL filters, matching and pagination behavior. The reference’s salary-only positioning and employer posting action are omitted because those capabilities are not supported by the current product.
## 10 December 2026 · Top 100 tech company intake

Imported all 100 company rows from the supplied 2026 hiring plan through the existing administrative CSV workflow. The batch completed with 39 new companies, 61 reused records, 29 new boards and 54 reused boards; existing company data and ATS board ownership were preserved. Eighty-three boards are configured. Seventeen profiles remain company-only because 12 use unsupported providers and 5 requested identifiers already belong to another company record. Eighty-one board connections verified; Palantir/Lever and Saronic/Ashby returned `RESPONSE_TOO_LARGE` and remain retrying. Newly created companies have the default 09:00/21:00 Asia/Kolkata schedules; no post-import sync was recorded yet. The reference's job counts are not represented as live data. See [Top 100 intake QA](QA-REPORTS/TOP-100-TECH-HIRING-IMPORT.md).

## 10 December 2026 · Admin and customer design refresh

Refined shared colors, page headings, cards and table labels across admin and customer. The dashboard uses responsive metrics and a clearer active navigation state. Customer discovery groups search and filters in one panel, with compact job cards and result counts beside the listings. The ATS form uses the shared disclosure control for manual setup.

## Customer job cards and responsive details sheet

Customer job cards now open their existing public job detail in an overlay. The title and View details both open it without navigating away from the listing. Direct job URLs continue to render full pages and retain the existing metadata path.

## 11 December 2026 — ATS posting dates

Before 09:00 Asia/Kolkata the eligible posting date is yesterday. From 09:00 it is today. An explicit date qualifies without a time. Timestamped postings use their Indian calendar date. Enabled role matching still applies to new jobs. Known jobs continue through update checks regardless of date. The TypeScript check and 42 desktop Playwright tests across career sources, providers, normalization and ingestion passed.
