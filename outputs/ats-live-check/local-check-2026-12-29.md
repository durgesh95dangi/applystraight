# Local ATS check, 29 Dec 2026

I ran this on the local server and local database only. Nothing on the live site was touched.

## How I ran it

- I used one company per ATS, one ATS at a time, with a 3 second pause between them.
- Each one got the app's own connection test, which saves the result to the board like the Test button does.
- Then it got a real fetch through the same extraction code the scheduled sync uses, including the Greenhouse light list.
- Jobs were read but not imported. The local sync worker isn't running, so nothing was saved as jobs.
- "Not in local DB yet" counts fetched jobs that the local jobs table doesn't have.
- The PC lost its connection partway through the first pass. I re-ran every ATS that hit the drop, and the table shows the re-runs.

## Added to the local database

- Companies: Capgemini, Python Software Foundation.
- Boards:
  - Archer Review on Rippling (`archer`);
  - Capgemini on JSON API (`capgemini-in-en`, from the preset);
  - Python Software Foundation on HTML page (`python-jobs`, selector mode on python.org/jobs).

## Results

| ATS | Company | Test | Fetch | Jobs listed / read | Not in local DB yet | With description | Time | Board status after | Result |
|---|---|---|---|---|---|---|---|---|---|
| Greenhouse | SpaceX | connected, 3,628 jobs | partial | 3,628 / 2,506 | 2,497 | 147 | 60 s | Connected | Working. Large board: the 60 s run budget ended while reading details, and the rest come on the next runs. |
| Lever | inspiring vet care | connected | partial | 622 / 622 | 577 | 622 | 4.6 s | Connected | Working. "Partial" only because one job's salary range was unreadable. |
| Ashby | Clera | connected, 260 | success | 260 / 260 | 260 | 260 | 0.4 s | Connected | Working |
| Workable | Weekday AI | connected, 1,246 | success | 875 / 875 | 849 | 875 | 2.3 s | Connected | Working |
| Teamtailor | OrderYOYO | connected | success | 175 / 175 | 164 | 175 | 0.9 s | Connected | Working |
| SmartRecruiters | Turner & Townsend | connected, 3,617 | partial | 3,617 / 3,617 | 3,503 | 250 | 19 s | Connected | Working. Descriptions stop at the 250 detail-request budget per run. |
| Recruitee | TYTAN Technologies | connected, 46 | success | 46 / 46 | 40 | 46 | 1.0 s | Connected | Working |
| BambooHR | Marrina Decisions | connected, 24 | success | 24 / 24 | 17 | 24 | 3.6 s | Connected | Working |
| SAP SuccessFactors | NTT DATA | connected, 1,164 | partial | 1,025 / 1,025 | 929 | 0 | 41 s | Connected | Working. Paging hit its limit before the end of the list, and descriptions aren't in the list. |
| Oracle | Hexaware | connected, 283 | success | 283 / 283 | 275 | 12 | 2.3 s | Connected | Working |
| Workday | Salesforce | connected, 1,132 | partial (timeout) | 300 / 300 | 279 | 250 | 60 s | Verified | Partly working. The 60 s run budget and the polite delay between requests stop it at 300 of 1,132 jobs per run. |
| Rippling | Archer Review | failed, HTTP 403 ACCESS_DENIED | not run | - | - | - | 0.3 s | Not verified | Not working: the site blocks us. Rippling's Cloudflare returns 403 to this PC for every board, even its own example board `joinroot`. |
| Gem | Snout | connected, 12 | success | 12 / 12 | 12 | 12 | 1.5 s | Connected | Working |
| JSON API (custom) | Capgemini India | failed, TIMEOUT | not run | - | - | - | 8 s | Not verified | Not working: the site isn't answering. Capgemini's jobs API (cg-jobstream-api.azurewebsites.net) timed out after 40 s from this PC as well, while their careers page loads fine. |
| HTML page (custom) | Python Software Foundation | connected, 16 | success | 16 / 16 | 16 | 0 | 0.9 s | Verified | Working. The list page has no posting dates or descriptions, and job page reading was off for this test. |

## Summary

- Working: 12 of 15. Greenhouse, Lever, Ashby, Workable, Teamtailor, SmartRecruiters, Recruitee, BambooHR, SAP SuccessFactors, Oracle, Gem and HTML page work. Some large boards are "partial", which is the per-run budget and not an error.
- Partly working: Workday. It reads 300 of 1,132 Salesforce jobs per run, because of the 60 s budget plus the polite delay.
- Not working, site side: Rippling (Cloudflare 403) and Capgemini's JSON API (no response).
- No code bugs found.
