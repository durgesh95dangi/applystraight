# Historical document: docs/LIVE_ATS_API_VERIFICATION.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](LIVE_ATS_API_VERIFICATION.md.original.txt).

---

# Live ATS API verification

3 December 2026 (Asia/Kolkata). Executed 2–3 December; structured evidence timestamps use UTC.

Actual HTTPS public GETs, without private ATS API keys. Isolated QA web/worker use passthrough fetch; controlled responses belong only to the separate regression environment.

| Company    | Official careers                         | Provider/region   | Actual endpoint                                                               | HTTP | Received/extracted | Complete |
| ---------- | ---------------------------------------- | ----------------- | ----------------------------------------------------------------------------- | ---- | ------------------ | -------- |
| Cloudflare | https://www.cloudflare.com/careers/jobs/ | greenhouse/global | https://boards-api.greenhouse.io/v1/boards/cloudflare/jobs?content=true       | 200  | 547/547            | true     |
| Spotify    | https://www.lifeatspotify.com/jobs       | lever/global      | https://api.lever.co/v0/postings/spotify?mode=json&limit=100&skip=0           | 200  | 104/104            | true     |
| Notion     | https://www.notion.com/careers           | ashby/global      | https://api.ashbyhq.com/posting-api/job-board/notion?includeCompensation=true | 200  | 179/179            | true     |
| Prima      | https://www.helloprima.com/careers/jobs  | lever/eu          | https://api.eu.lever.co/v0/postings/prima?mode=json&limit=100&skip=0          | 200  | 90/90              | true     |

| Company / provider             | HTTP / preview jobs | Import new / updated / unchanged | Stored / unique identities | Independent sync         | Reconciliation                |
| ------------------------------ | ------------------- | -------------------------------- | -------------------------- | ------------------------ | ----------------------------- |
| Cloudflare / greenhouse global | 200 / 547           | 0 / 0 / 547                      | 548 / 548                  | completed; 547 unchanged | 10 samples; 200 checks passed |
| Spotify / lever global         | 200 / 104           | 0 / 0 / 104                      | 105 / 105                  | completed; 103 unchanged | 10 samples; 200 checks passed |
| Notion / ashby global          | 200 / 179           | 0 / 0 / 179                      | 179 / 179                  | completed; 179 unchanged | 10 samples; 200 checks passed |
| Prima / lever eu               | 200 / 90            | 0 / 0 / 90                       | 90 / 90                    | completed; 90 unchanged  | 10 samples; 200 checks passed |

## Cloudflare

Board: https://job-boards.greenhouse.io/cloudflare. Connection, fetch, normalize, import and independent synchronization passed. Journey preview: 2026-12-02T17:31:59.163Z; 2745ms; 9698597 bytes; 1 request(s). Import 2270d588-3111-45a3-9451-e624798d4f06: completed, 547 received, 547 normalized, 0 skipped, 0 failed. Sync 05dc1aef-e0a6-4814-9cff-0f2789883c91 completed on worker 26f4efec-8df6-4e63-bfd9-a281885fc8c6.

## Spotify

Board: https://jobs.lever.co/spotify. Connection, fetch, normalize, import and independent synchronization passed. Journey preview: 2026-12-02T17:32:42.624Z; 3251ms; 973651 bytes; 1 request(s). Import eed41df7-5bea-470a-96ca-8ef64161e234: completed, 104 received, 104 normalized, 0 skipped, 0 failed. Sync e80ead91-682c-49f8-852c-f029461f4799 completed on worker 26f4efec-8df6-4e63-bfd9-a281885fc8c6.

## Notion

Board: https://jobs.ashbyhq.com/notion. Connection, fetch, normalize, import and independent synchronization passed. Journey preview: 2026-12-02T17:33:20.342Z; 1199ms; 3365907 bytes; 1 request(s). Import 6abb5253-d0c7-4b7c-99d4-df836080dc0a: completed, 179 received, 179 normalized, 0 skipped, 0 failed. Sync 8a460994-f1eb-46cb-ba9c-a37f58edde89 completed on worker 26f4efec-8df6-4e63-bfd9-a281885fc8c6.

## Prima

Board: https://jobs.eu.lever.co/prima. Connection, fetch, normalize, import and independent synchronization passed. Journey preview: 2026-12-02T17:33:56.982Z; 1163ms; 1037532 bytes; 1 request(s). Import 513a420c-a9ea-461c-b8e1-b9d11f78f9bf: completed, 90 received, 90 normalized, 0 skipped, 0 failed. Sync 785bdc65-0492-46be-a764-3d211a93bbf5 completed on worker 26f4efec-8df6-4e63-bfd9-a281885fc8c6.

## Source contracts

Greenhouse requests full content and keeps modified/publication/discovery dates separate. Lever combines all supplied description sections and preserves commitment, locations, optional workplace/salary and direct apply URL. Global/EU use separate official hosts with bounded skip/limit pagination; unavailable or undocumented publication/modification dates are not fabricated. Ashby requests optional compensation, preserves publishedAt, structured employment/workplace/multiple locations and excludes explicitly unlisted postings. Null isRemote remains unknown. Optional missing source values stay null/unknown or require review.

Official references: [Greenhouse](https://docs.greenhouse.io/job-board.html), [Lever](https://github.com/lever/postings-api), [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api).

## Provenance and changing counts

[evidence](../../../../qa/evidence/final-admin/live/baselines.json) records initial successful real HTTP/identity/timing results; [evidence](../../../../qa/evidence/final-admin/live/journey-state.json) contains actual UI extraction/import/sync results and IDs. Browser statuses: [evidence](../../../../qa/evidence/final-admin/network-status.json). Raw public response bodies and SHA256 capture metadata remain private. Boards changed during QA; stored historical identities may exceed a later active snapshot. Counts are not hardcoded.

Original Cloudflare size rejection and Ashby null-field warning are retained in baselines-initial.json/initial-live-findings.json; both were corrected and retested against original captures plus actual live imports.
