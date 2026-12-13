# Historical document: docs/QA_REPORT_PHASE_13.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](QA_REPORT_PHASE_13.md.original.txt).

---

# Step 13 QA — 5 December 2026

> **Customer Step 13 Foundation Update (5 December 2026):** **GO for Step 14.** Customer application foundation, authentication wrappers, 6-step onboarding, preferences schema (`customer_foundation_v1`), profile/account management, mobile/desktop layouts, and public discovery projections are complete and verified (`7/7` DB/RLS/service groups, `6/6` desktop+mobile customer E2E specs, `125` executed auth/security/design/admin regression cases with `0` failures, Worker smoke, and `npm run lint`). See [Customer Step 13 QA Report](QA_REPORT_CUSTOMER_STEP_13.md).

**Status: complete locally with documented taxonomy/evaluation limits. Final full suite: 245 passed, zero failed, nine intentional desktop-only skips.** No critical implementation/regression failure remains. Hosted deployment is separate.

Implementation, schema, endpoints, worker operation, seed provenance, limitations and deployment instructions: [Step 13 implementation](../../../HISTORY/docs/STEP_13_IMPLEMENTATION.md). Requirement-by-requirement comparison: [requirements audit](../../../HISTORY/docs/STEP_13_REQUIREMENTS_AUDIT.md).

## Passed service checks

Executed `node --experimental-strip-types scripts/verify-intelligence.mjs --live --benchmark` against disposable embedded PostgreSQL, using separate owner, `directapply_server` and `directapply_worker` connections. Evidence: [`qa/step13-services.json`](../../../../qa/step13-services.json).

All **25 live/benchmark service-check groups** pass: schema replay, taxonomy CRUD/stable IDs/stale versions/family constraints/dependency-safe deletion, aliases and profiles, directional nontransitive eligibility, ambiguous skill boundaries and ordinary-language negatives, sanitized HTML and required/preferred evidence, rules and explicit exclusions, CSV rollback/partial failures/formula protection, repeat seeds, real ingestion intents, restricted-worker persistence, fingerprints, overrides/merges/backfill progress, review/coverage, override release, injected failure/retry, native expiration recovery, mandatory matching filters/deduplication, existing Step 9 overrides and concurrent-consumer processing. The final controlled suite has **28 passing service groups**, including additional assertions for manual rejection/coverage, required text/fallback activation, nested rules/score reduction/evidence-gated skill absence, and canonical/phrase alias and skill-name conflicts. Evidence: `qa/step13-services-controlled.json`.

## Classification evaluation

The versioned corpus in `tests/fixtures/intelligence-labels.ts` contains **120 explicitly authored title/description/expected-label triples**, including all 11 requested scenarios, professions across categories, missing descriptions, seniority/levels, ambiguous titles, industrial-vs-digital design and shared-skill negatives.

**120/120 agree with their expected labels (100% synthetic acceptance agreement).** These labels were authored by the implementing agent; this is not independently human-reviewed or held-out production accuracy. The overview deliberately reports coverage and does not advertise an accuracy percentage. Real-employer field accuracy is unmeasured.

The 120-job stored fixture snapshot has 116 classified active jobs, four review/unclassified jobs, zero failures and zero pending tasks: **96.67% fixture coverage**. This is distinct from expected-label agreement and from live coverage.

## Real supported-provider workflow

Actual public GETs, existing adapters, normalization, ingestion, PostgreSQL and the classification queue were exercised for three real companies. Stored data is isolated QA data; no application was submitted and no employer data was modified.

| Company / provider | Jobs retrieved and stored | Classification processed | Confidently classified |
|---|---:|---:|---:|
| [Greenhouse / Greenhouse](https://job-boards.greenhouse.io/greenhouse) | 18 | 18 | 12 |
| [Spotify / Lever](https://jobs.lever.co/spotify) | 110 | 110 | 67 |
| [Linear / Ashby](https://jobs.ashbyhq.com/linear) | 30 | 30 | 13 |
| Total | 158 | 158 | 92 |

**Live coverage: 92/158 = 58.23%.** The remaining **66** jobs are retained for review. Processing success is 158/158; it is not a claim that all jobs were classified or that every assigned label is correct. The starter aliases/skills need administrator expansion to improve this coverage.

## Performance

Single local runs with short synthetic descriptions, embedded PostgreSQL, Node 24 and existing services; wall time includes queue dispatch/SQL where specified. These are not hosted Worker CPU measurements or sustained-load guarantees.

| Operation | Jobs | Wall time |
|---|---:|---:|
| Classification with PostgreSQL persistence | 120 | 1,225 ms |
| Pure classification engine | 100 | 213 ms |
| Pure classification engine | 1,000 | 1,981 ms |
| Pure classification engine | 10,000 | 15,568 ms |
| Existing ingestion with classification outbox | 1,000 | 1,181 ms |
| PostgreSQL classification, two concurrent consumers | 1,000 | 6,447 ms / 10 cycles |

The 1,000 stored-job concurrent test finishes with all jobs processed and no failed tasks. It verifies uniqueness/idempotency rather than extrapolating a certified daily production capacity.

## Browser and regression checks

The initial focused Step 13 run passed all **14 desktop/mobile cases** after repairing refresh-state loss and a test-selector ambiguity. The tests cover all nine routes, responsive width, current-admin authorization, CSRF/input validation, the production tester without persistence, category creation, role tabs, CSV confirmation and protected review corrections. Screenshots are saved under `qa/step13-*-overview.png` and `qa/step13-*-tester.png`.

An exploratory full run found outdated navigation/dashboard/authentication assertions, a dropdown interaction timeout and a company-import timeout. It finished with 233 passed, 12 failed and nine intentionally skipped desktop-only cases. Navigation count, implemented-page expectations, exact sign-in selectors and current dashboard assertions were corrected. A second run reached 241 passed/four failures/nine skips. Focused investigation traced the remaining mobile import failure to absolutely positioned row labels escaping table overflow, expanding `innerWidth` from 412 to 679 pixels and offsetting pointer hit testing. Anchoring the horizontal table scroller fixed the real mobile flow; polling also retains its form state. The focused follow-up passed the corrected dashboard/dropdown/tester paths, and the final import retest passes with full-worker execution. Earlier failures remain in their original JSON reports for traceability.

The final complete run (`npx playwright test --reporter=line,json`) finished in **11.4 minutes: 245 passed, zero failed, nine skipped, zero flaky**. Evidence: [`qa/step13-regression-complete.json`](../../../../qa/step13-regression-complete.json). The skipped cases are the mobile executions of eight explicitly desktop-only administration checks and one explicitly desktop-only authentication design check. The applicable desktop executions pass. All 14 Step 13 desktop/mobile cases pass in this full run. Existing Steps 1–12 authentication, company/ATS, normalization, ingestion/deduplication, job management, scheduling, synchronization, monitoring and import regressions pass.

## Static and production-runtime checks

- Passed: TypeScript, unused-symbol checks, admin shadcn/design-token checks and Prettier/lint.
- Passed: production Vite build.
- Passed: emitted Cloudflare Worker smoke test covering authentication/roles, all existing provider paths, normalization/ingestion, idempotence, management/overrides, origin checks, secure cookies and revocation, plus protected Job Intelligence configuration and actual digital/industrial classification. It is a local Workers runtime, not a hosted deployment.

## Local application

The additive migration has also been applied to the existing local development database. Its **51,882 existing job records** were present after migration; the starter taxonomy has 374 roles and 332 skills. The application is available at `http://127.0.0.1:5173/admin/intelligence` and its existing independent local worker has been started. The local worker health command passes. Existing company-owned recurring schedules remain enabled as configured; the scheduler resumed its normal backlog. A later snapshot recorded **56,408 stored jobs and 3,144 processed classifications** as normal scheduled scraping continued; these are operational processing counts, not an accuracy measurement. Evidence: `qa/step13-local-status.json`. Existing jobs can be backfilled through the impact-previewed Overview operation; a full local database backfill was not implicitly launched.

## Failures, skips and remaining release work

**Failed: none in the final run. Skipped: nine non-applicable mobile copies of desktop-only checks. Blocked implementation tests: none.** Independently human-labelled real-job accuracy, hosted CPU/memory/latency, a sustained production workload, hosted-target migration/backfill and public deployment have not been executed. These are reported as unmeasured/not deployed, not as passes. The local migration and running worker are distinguished above from hosted release work.

The dictionary contains 332 original curated skills, below the suggested 1,000–2,000 target. This is a documented coverage limitation; no artificial records or purported O*NET/ESCO licensing claims were added. No customer frontend or paid AI fallback was built.
