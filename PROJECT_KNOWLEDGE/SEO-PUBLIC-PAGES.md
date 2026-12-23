# Public pages for search engines and AI assistants

Built 22 December 2026 from Durga's approved SEO and AEO plan. Decisions by Durga the same day: company names are public on job pages; jobs older than 2 days are free to apply to; **no company-specific pages**, role pages only.

## Pages

| Path | What it is | Source |
| --- | --- | --- |
| `/jobs` | Every role with its count | `renderJobsHub` |
| `/jobs/{role}` | Every enabled role | `renderRolePage` |
| `/jobs/{role}/{place}` | 7 design roles in 16 places | `renderRolePage` |
| `/jobs/{level}-{role}/{place}` | senior, staff, lead, junior; design roles | `renderRolePage` |
| `/jobs/{title}-{company}-{id}` | One job: the app, with its text also in the HTML | `server/customer/seo.ts` |
| `/about`, `/how-it-works`, 3 `/guides/*`, 2 `/alternatives/*` | Written pages | `server/customer/seo-content.ts` |
| `/blog`, `/blog/remote-design-jobs-open-to-india` | Index, and a post with live numbers | `seo-pages.ts` |
| `/llms.txt` | Summary for AI assistants | `renderLlmsTxt` |

`seo-catalogue.ts` groups the eligible jobs by role, place and level. It loads in the background at startup, and again on the first visit after 5 minutes or an admin change; that visit still gets the last one. Only one load runs at a time. A failed load keeps the last one, logs `seo.catalogue_failed` and waits 30 seconds before the next try. Role pages wait only when there is no catalogue at all; job pages never wait and leave the role link out instead. `seo-html.ts` is the shared head, header and footer.

## Rules

- A role page with fewer than 5 jobs (`MIN_INDEXED_JOBS`) opens but is `noindex` and not in the sitemap. An unknown role or place is 404.
- Company pages and `/explore` work for people using the app. They are `noindex`, not in the sitemap, and not linked from public pages.
- JobPosting data is sent only once a job is 2 days old, because Google asks that visitors can apply without paying. `datePosted` is the company's date or the day we found the job. `directApply` is always false. Remote jobs whose countries are unknown get none.
- Closed jobs: 200, `noindex`, similar jobs for 30 days, then 410.
- Every number on a page comes from the database. Facts about other sites come from those sites, linked on the page; check them again before changing `CHECKED_ON` in `seo-content.ts`.
- The homepage is `marketing-site/index.html`. Its live count and role links are filled in by the server; if the database doesn't answer in 3 seconds the file's own text is shown.

## Checks

`tests/seo-pages.spec.ts`, the last two tests in `tests/billing.spec.ts`, and the public page checks in `scripts/verify-production-runtime.mjs` and `scripts/test-worker.mjs`.

## Not done

- Monthly hiring reports: they need real January and February 2027 data.
- Google Indexing API, Search Console and Bing: need Durga's accounts.
- Storing which page a sign-up came from: needs a database migration.
- Engineering roles have no place or level pages yet (the plan's phase 2).
