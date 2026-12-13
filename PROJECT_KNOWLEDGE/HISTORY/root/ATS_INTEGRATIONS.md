# Historical document: ATS_INTEGRATIONS.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](ATS_INTEGRATIONS.md.original.txt).

---

# Public ATS extraction and ingestion

Greenhouse, Lever (global/EU) and Ashby share configure → test → temporary preview → normalize → import → manage stored jobs. Manual jobs remain in the unified Jobs module. React/Vite, Better Auth, PostgreSQL and Cloudflare Worker are retained; no framework migration or synchronization is introduced.

## Official contracts

Reviewed 1 December 2026: [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html), [Lever Postings API](https://github.com/lever/postings-api), [Lever public/private API distinction](https://hire.lever.co/developer/support), [Ashby Job Postings API](https://developers.ashbyhq.com/docs/public-job-posting-api). Firecrawl's developer index returned HTTP 402; official pages were read directly. Only public GET endpoints are used, without employer credentials or application submissions. These posting docs do not state a universal numeric GET quota; bounded requests and Retry-After handling apply. Application-POST quotas are not treated as GET quotas. Public API availability is not represented as a new redistribution/license grant or access to private employer data.

| Provider     | Extraction endpoint                                                              | Paging / dates                                                                                      |
| ------------ | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Greenhouse   | `https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true`           | Existing full-list object; first_published / updated_at when supplied                               |
| Lever global | `https://api.lever.co/v0/postings/{site}?mode=json&skip={offset}&limit=250`      | Follow documented skip/limit to short/empty terminal page; no certified publication/update fields   |
| Lever EU     | `https://api.eu.lever.co/v0/postings/{site}?mode=json&skip={offset}&limit=250`   | Explicit EU configuration, no fallback to global                                                    |
| Ashby        | `https://api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true` | No documented pagination; publishedAt means **last published**, not guaranteed original publication |

Ashby `isListed:false` is intentionally excluded, not imported or counted as a validation/storage skip. Missing isListed is accepted from the public published-postings endpoint; a malformed supplied indicator is rejected. Lever's undocumented createdAt remains private and never fills publication/discovery fields.

## Shared architecture

The [Lever customer terms](https://www.lever.co/legal/terms-of-service) and [Ashby customer terms](https://www.ashbyhq.com/resources/terms) were also reviewed. This task accepted no customer agreement and accessed no private employer account. The implementation makes no blanket redistribution-permission claim from those customer-service terms.

`src/shared/ats.ts` owns trusted hosts, identifiers, regions, generated endpoints, connection validation and capabilities. `server/ats/extraction/{greenhouse,lever,ashby}.ts` own provider envelopes/mapping. One runner selects adapters, fetches bounded JSON, validates/maps records and tracks identities, completeness, requests and timings. Existing normalization, storage, management, corrections, visibility and duplicate suppression are reused; there are no provider-specific job tables/services.

Lever descriptions retain combined description (or opening/body), structured lists/headings, additional content and compensation descriptions. HTML wins over its matching plain alternative. New-provider mapped HTML/text use the existing sanitizer; original HTML/plain/provider objects remain private. Sanitizing the mapped copy avoids duplicating bloated markup into bounded storage input.

Ashby identity is the UUID from a validated HTTPS `jobs.ashbyhq.com/{configured-board}/{posting}` path. Queries/fragments do not affect identity. A supplied ID must match. Wrong boards/hosts, credentials, ports, invalid paths and conflicting identities are rejected. Lever preserves its supplied string posting ID. Unique `(board_id,external_job_id)` remains the only source identity rule.

Structured provider addresses enter shared optional `structured_locations`; explicit city/region plus a recognized country precede label parsing. Country context can disambiguate a label. Unknown geography stays unresolved. Multiple locations remain children of one job. City presence never establishes onsite work; Ashby isRemote can mean Hybrid and never proves worldwide eligibility.

Base Salary ranges/components retain currency, supported interval and independent tier labels. Equity/bonus remain private and never become base pay. Tiers are not merged and geographic coverage is not guessed. See [field mapping](ATS_PROVIDER_MAPPING.md).

## Bounds and outcomes

- HTTPS exact-host allowlist, generated paths, GET only, omitted credentials, blocked redirects and bounded UTF-8 JSON streams.
- Default 10-second request timeout; 60-second extraction wall budget checked before requests; 8 MiB per response and 32 MiB across successful bodies. At most 50 requests including retries, 41 pages and 10,000 extracted jobs. Reaching a bound leaves completeness false.
- One transient retry per request. Retry-After longer than one second, or absent on 429, returns promptly and enters the existing durable cooldown. Permanent failures are not retried.
- Lever advances full pages by 250. Duplicate IDs count as skips; no identity progress stops pagination. A later page failure retains earlier valid jobs as partial with the reason. Empty valid arrays succeed; failures never become empty success.
- Existing live administrator/Origin guards, board/company/version rechecks, actor/global limits, per-board leases, concurrency slots, one normalization snapshot and 100-record storage chunks remain. Interactive imports retain the 1,000-job cap. No automatic closure/deletion/reconciliation runs.

For known returned records, `received = excluded + extracted + extraction_skipped`. Eligible source count is received minus excluded, including rows later rejected as invalid/duplicate. Storage divides mapped rows into new/source-updated/normalization-only/unchanged/skipped/failed. Unknown unfetched rows are not invented. Bounded preview imports count eligible rows outside their sample as skips and cannot certify the full board. Normalization never upgrades source completeness.

## Administration and operations

Global integrations show real configured/connected/failed/untested counts, connection success, latest import/time/counters and stored jobs per board. Registry capabilities drive supported actions/information. Stored-job/history links reuse existing modules; imports refresh displayed counts. Preview details include locations, teams, employment, workplace and salary. Normalized previews and result summaries remain shared.

Apply `20261201010000_ats_provider_extraction.sql` (`ats_provider_extraction_v1`) before deployment. It only adds `job_ingestion_runs.excluded_records`, default 0. Existing rows, identity constraints, tables and grants remain. Source geography lives in accepted/private inputs and current location relationships.

Commands: `npm test`, `npm run lint`, `npm run test:worker`, `npm run deploy:check`, `node --experimental-strip-types scripts/verify-providers.mjs` and that command with `--live`. Script modes create isolated databases; live replay uses captured responses. [Phase 10 QA](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_10.md) records actual results/samples and the Step 11 decision. Hosted identity/TLS/resource/deployment verification remains separate.
