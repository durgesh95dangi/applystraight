# Public pages for search engines and AI assistants

Built 22 December 2026 from Durga's approved SEO and AEO plan. Decisions by Durga the same day: company names are public on job pages; jobs older than 2 days are free to apply to (ended on 26 December: the apply link is only for Premium). On 26 December Durga asked for company pages too (first it was role pages only).

## Pages

| Path | What it is | Source |
| --- | --- | --- |
| `/jobs` | Every role with its count | `renderJobsHub` |
| `/jobs/{role}` | Every enabled role, React developer (found by title), and the collections `tech` (every job) and `design` | `renderRolePage` |
| `/jobs/{role}/{place}` | Every role in 19 places; `today` (found in 24 hours) counts as a place | `renderRolePage` |
| `/jobs/{level}-{role}`, `/jobs/{level}-{role}/{place}` | senior, staff, lead, junior; design roles | `renderRolePage` |
| `/guides/companies-hiring-remotely-from-india`, `/guides/design-jobs-today`, `/guides/remote-jobs-with-salary`, `/guides/designer-salary` | Guides made of live numbers | `seo-data-pages.ts` |
| `/jobs/{title}-{company}-{id}` | One job: the app, with its text also in the HTML | `server/customer/seo.ts` |
| `/companies/{slug}` | "{Company} jobs": the app, with its first page of jobs also in the HTML | `server/customer/seo.ts` |
| `/about`, `/how-it-works`, 3 `/guides/*`, 3 `/alternatives/*` | Written pages | `server/customer/seo-content.ts` |
| `/blog`, `/blog/remote-design-jobs-open-to-india` | Index, and a post with live numbers | `seo-pages.ts` |
| `/pricing`, `/terms`, `/privacy`, `/refund-policy` | The React page, also sent as finished HTML | `src/prerender.tsx`, `scripts/prerender.mjs` |
| `/llms.txt` | Summary for AI assistants | `renderLlmsTxt` |

`seo-catalogue.ts` groups the eligible jobs by role, place and level. It loads in the background at startup, and again on the first visit after 5 minutes or an admin change; that visit still gets the last one. Only one load runs at a time. A failed load keeps the last one, logs `seo.catalogue_failed` and waits 30 seconds before the next try. Role pages wait only when there is no catalogue at all; job pages never wait and leave the role link out instead. `seo-html.ts` is the shared head, header and footer. `/jobs` and the role pages have the app's header with the search box (`searchHeader`); it opens `/explore?q=`. The other pages keep the site header.

## SEO, GEO and AEO plan (2 January 2027, built, not live until released)

Durga's plan, "implement this in a way which bring result, don't change app functionality".

- **One count everywhere.** The catalogue has one job per opening (`oneJobPerOpening`, with `sameJobs` from `duplicates.ts`), as the cards of `/explore`. Before, the homepage said 6,134 and `/jobs` 7,089 on the same day. The kept job has the places of all its copies, so each city's page has it.
- **Role pages** start with a dated answer, then four number boxes, 20 jobs, companies, pay by currency (at least 3 jobs with yearly pay), links, and questions. Counts, pay and dates are in `seo-stats.ts`. We say "found", never "posted", because we count from the day we first saw a job.
- **One address per page.** The plan's flat addresses (`/jobs/remote-product-designer`, `/jobs/software-engineer-jobs-in-pune`, `/jobs/remote-jobs-open-to-india`) redirect with 301 to the ones above (`shortRoleAddress`).
- **Trial button** on role pages: `/signup?next=` the app's list of the same jobs (`exploreLink`).
- **Company pages** have the title "{Company} careers: N open jobs", and questions, roles and similar companies under the jobs (`company-about.ts`). The server HTML, the API (`about`) and the app show the same ones.
- **Live guides** name companies and link them; the other content pages don't.
- **Left out on purpose:** JobPosting data (see below), new job addresses, trial emails (emails were dropped the same day), an exit pop-up (it changes the app), design engineer pages (the titles are mechanical and electrical jobs), and any promise that closed jobs are removed.

## Pricing and policy pages as HTML

`npm run build` ends with `scripts/prerender.mjs`: it renders the four React pages, as a guest first sees them, to `dist/prerender.json`. The web server puts that inside `#root`, so readers that don't run scripts get the same words from the same components. The web server doesn't start without the file. `src/main.tsx` loads the customer app before its first render on these pages, so no skeleton shows in between. In dev the page is rendered on each request.

Dates are in `src/shared/page-dates.ts`: the "Last updated" line and the sitemap's `lastmod` both read them. `/pricing` also sends Product data with an Offer per plan, from `premium-plans.ts`.

## Job and company pages

Decided by Durga on 26 December 2026; the short version for guests on 27 December.

- Guests, Free accounts and search engines get a short job page: title, company, place, tags, found date, about two lines about the job (`jobTeaser`), and the list of what Premium adds. The company's text, pay, skills and dates are not in the HTML. Search engines get exactly what a guest gets; showing them more would be cloaking.
- **Cost of this:** job pages have much less text for search engines than before, so they may rank lower or be left out of results. Role pages and company pages keep their lists and are the stronger pages for search now.
- With Premium, a job page starts with our own summary, "In short": pay, where, visa, level, posted date, freshness, last day to apply when the company gives one, and up to 8 skills. Then the link to the original. The company's full text is below, folded under "Read full description".
- The words of both versions are in `src/shared/job-summary.ts`. The visa line is read from the company's text by fixed rules. Anything unclear says "Read that part before you apply".
- Skills come from `job_skills` (`SKILLS_SQL` in `job-detail.ts`): the role's own first. Words that legal and benefits text puts on most jobs show only when they belong to the role.
- `robots.txt` blocks `/api/`, so the server also puts the page's API answer in the HTML (`#page-data`, as a guest gets it). The app starts with it (`src/lib/customer/page-data.ts`), asks the API for a fresh one, and keeps the first if that fails. While nothing is known the app leaves the robots tag alone. Before this, the app could replace the page with an error and `noindex` when Google ran it.
- The title and description of a job page say where the job is (`jobDocumentTitle` in `seo-text.ts`), because companies post one opening per city with the same text. Nothing the title already says is repeated. A remote job posted for one city says so: "Remote, India (Pune)". Lists and links keep `jobPageTitle`.
- A company page without open jobs (`MIN_INDEXED_COMPANY_JOBS` is 1; it was 3 until 28 December) opens but is `noindex` and not in `/sitemaps/companies.xml`.

## No JobPosting data, and no Google Indexing API

Decided by Durga on 26 December 2026. Applying needs Premium, and Google's job posting rules don't allow jobs that people must pay to apply to. So job pages carry no JobPosting data and can't be in Google's job listings box. They stay `index, follow`, in the sitemap, with their title, description and summary, for normal search results.

Google offers its Indexing API only for pages with that data, so it stays off too, even when a key is set. One switch covers both: `JOB_PAGES_HAVE_JOB_DATA` in `server/customer/seo.ts`. The code, the table `google_indexing_log` and the notes below are kept in case applying becomes free again.


`server/customer/google-indexing.ts` runs in the Node web server every 15 minutes. It is off until there is a key, and only runs on an https address. It is not in the Cloudflare entry.

- Sends `URL_UPDATED` once for a job that just became 2 days old and has JobPosting data (found in the last 14 days, newest first), and `URL_DELETED` when a job closes, after checking that its page is closed or gone. Closed jobs use at most half of the day's requests.
- Google's limit is 200 requests a day from midnight in California. After Google approves more, set `GOOGLE_INDEXING_DAILY_LIMIT`. Every request is in `public.google_indexing_log`. When Google refuses or doesn't answer, it waits an hour; one job is tried at most once a day.
- Logs: `google_indexing.enabled`, `.sent`, `.failed`, `.off` (a bad setting; the site still opens).

Setup, by the owner of the Google account:

1. In Google Cloud, make a project, turn on "Web Search Indexing API", make a service account and a JSON key for it.
2. In Search Console, add the service account's email as an **owner** of the site.
3. Save the key file on the server, readable only by the web service, and set `GOOGLE_INDEXING_KEY_FILE` to its path. Never put the key in the repo or in chat.
4. Run the migration `20261226010000_google_indexing_log.sql` (`npm run db:migrate`) before the web server restarts.
5. Ask Google for a higher limit; 200 a day is less than the new jobs of a normal day.

## Unknown addresses and private screens

`src/shared/app-routes.ts` lists the app's screens. Any other address without a file is a real 404 (`notFound` in `seo-pages.ts`). Add new routes there; `tests/seo-pages.spec.ts` reads both routers and fails when one is missing. Sign-in, onboarding, `/welcome`, profile, account and `/admin` documents carry `X-Robots-Tag: noindex`. `robots.txt` no longer blocks the sign-in pages, because a search engine must open a page to read its noindex.

## Rules

- `LIVE_PATHS` in `seo-pages.ts` lists the static addresses whose `lastmod` is the newest job's date.
- A role page with a place or level and fewer than 5 jobs (`MIN_INDEXED_JOBS`), or a role without jobs, opens but is `noindex` and not in the sitemap. An unknown role or place is 404.
- `/companies` and `/explore` are open to search engines and in the static sitemap (Durga, 28 Dec 2026). A guest's plain address has the first list in its HTML (`browsePage` in `seo.ts`), locked as for any guest. That list is kept for a minute, and up to 15 minutes while a new one loads (`browseList`). Searches and signed-in visitors get the app alone, and a search or filter is `noindex, follow` (`isListSearch`); the app leaves the robots tag of both pages to the server. The homepage's footer links both; the other pages' footers don't.
- `/index.html` and `/home/index.html` redirect to `/` (`homeCopyRedirect`).
- While JobPosting data is on (it is off, see above): `datePosted` is the company's date or the day we found the job. `directApply` is always false. `validThrough` is sent only when the company gives a last day to apply (some Greenhouse and Recruitee jobs), because Google asks to leave it out otherwise; after that day the job has no JobPosting data. Every place has a country, and a remote job that names no country and no place (worldwide, a region such as EMEA, unknown) gets no JobPosting data.
- Closed jobs: 200, `noindex`, no JobPosting data, similar jobs for 30 days, then 410. They leave the sitemap at once.
- Sitemap `lastmod` is a real date: the page's own, or for `/` and `/jobs` when the newest job was found.
- Every number on a page comes from the database. Facts about other sites come from those sites, linked on the page; check them again before changing `CHECKED_ON` in `seo-content.ts`.
- Every page in the static sitemap, except `/explore` and `/companies`, is linked from the homepage and from the footer of the other public pages; those two only from the homepage. A new guide or post goes in `GUIDE_LINKS` (`src/shared/seo-text.ts`) and in the homepage's own footer; `tests/seo-pages.spec.ts` fails when one is missing.
- "Popular searches" (`POPULAR_SEARCHES` in `src/shared/seo-text.ts`, and the homepage's own footer) is a fixed list. Add only pages that have plenty of jobs; `tests/public-search.spec.ts` fails when the two lists differ.
- The homepage is `marketing-site/index.html`. Its live count (careers pages checked in the last 24 hours) is filled in by the server. Since 2 January 2027 the server also fills in the price line, the newest jobs, "Why not LinkedIn?", the roles and places with at least 10 open jobs, and the plans table (`homepage-jobs.ts`); a section without real data is left out. If the database doesn't answer in 3 seconds the file's own text is shown. The review strip and the testimonials come from `src/shared/reviews.ts` (real ones only); each is left out while its list is empty.

## Checks

`tests/seo-pages.spec.ts`, `tests/public-search.spec.ts`, the last four tests in `tests/billing.spec.ts`, `server/customer/job-summary.test.ts` (`npm run test:listing`), and the public page checks in `scripts/verify-production-runtime.mjs` and `scripts/test-worker.mjs`.

## Not done

- Monthly hiring reports: they need real January and February 2027 data.
- Search Console and Bing: need Durga's accounts.
- Storing which page a sign-up came from: needs a database migration.
- Engineering roles have no level pages.
