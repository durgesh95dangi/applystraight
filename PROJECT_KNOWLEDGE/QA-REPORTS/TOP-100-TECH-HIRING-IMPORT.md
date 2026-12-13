# Top 100 tech hiring company intake

Date: 10 December 2026  
Source: user-provided “DirectApply integration plan — Top 100 tech hiring companies 2026” pasted text. Provider names and listed open-job counts come from that document; they are not a live re-count.

## Import result

The confirmed local PostgreSQL company-import batch completed all 100 rows with no invalid, skipped, or failed rows. It created 39 companies and reused 61 existing company records without updating existing company fields. It created 29 ATS board records and reused 54, for 83 distinct configured boards. All 100 source rows now resolve to a company record.

Of the 83 configured boards, 81 currently report a successful connection and 2 report `RESPONSE_TOO_LARGE`: Palantir (Lever) and Saronic (Ashby). Their verification tasks remain in retry. The connection tester enforces a 5 MiB response cap; do not raise this limit without evaluating memory impact. The extraction engine has a separately bounded 16 MiB default budget, so the connection-check error alone does not prove a later extraction will fail.

## Provider coverage and gaps

The plan lists 88 companies using providers supported by the current adapter registry: Greenhouse (69), Ashby (15), Lever (3) and SmartRecruiters (1). Five identifiers could not be attached because those provider/identifier pairs already belong to other company records: Waymo, Reddit, Notion, Intercom and Lambda. Their company/career-page records were imported without creating or moving a board. Existing board ownership and its jobs were preserved.

The remaining 12 profiles were imported as company-only records because their listed source is not supported by the current adapter registry: Workday (7), Eightfold (2), Amazon API (1), Google Careers API (1) and Kraken (1; provider unclear in source). Their official website/career-page fields and source notes remain for future connector research. No new provider endpoint or adapter was inferred from the plan.

Therefore, the current intake has 83 configured ATS boards and 17 company-only profiles (12 connector gaps plus 5 ownership conflicts); this is not a claim that all 100 are scrape-ready.

## Scheduling and scraping state

There are 97 enabled company schedules across the 100 imported companies. Newly created company records receive the existing Asia/Kolkata 09:00/21:00 defaults. Existing company schedules were preserved. No synchronization run associated with these imported companies had started at the time of this check; the import itself only registered/tested companies and boards. The system-wide worker health check reported one active worker, five sync tasks in backlog and two administrative tasks in backlog. Use the ordinary scheduled or administrator Sync Now flow for extraction; do not treat the plan’s stated 44,267 openings as locally fetched jobs.

## Evidence and limits

- Import batch: `e57df51c-ecca-41fd-b908-a19b80d532b8` (completed; 100/100 processed).
- Database queries confirmed distinct company/board totals, provider connection states, and schedule counts.
- Worker health: healthy; database healthy; one active worker; zero expired attempts.
- Local API was reachable through authenticated administrative requests during import.
- No application code, database schema, or provider adapter was changed for this intake. No automated tests were run; this was a data-only operation.
- The two oversized connection checks remain in retry and may complete or fail under the automatic retry policy.
