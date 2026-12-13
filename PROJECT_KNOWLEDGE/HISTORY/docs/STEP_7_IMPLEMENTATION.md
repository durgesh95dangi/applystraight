# Historical document: docs/STEP_7_IMPLEMENTATION.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](STEP_7_IMPLEMENTATION.md.original.txt).

---

# Step 7 — Implementation and verification report

**Status: implementation and local Node/browser verification complete; production Worker runtime verification blocked. NO GO for Step 8 until that gate passes.**

Date: 30 November 2026, Asia/Kolkata. Scope is the existing React/Vite, React Router, Better Auth, PostgreSQL and Cloudflare Worker repository. No Next.js migration, permanent job table/storage, deduplication, lifecycle, background synchronization, extra provider extraction, customer feature or AI was implemented.

## Delivered functionality

- Provider-independent normalized job contract, original source values, private raw payload/metadata and an allowlisted public projection.
- Extensible hierarchy with **20 categories, 76 roles and 161 initial rules**. Stable category/role IDs survive label changes. Non-technology categories and representative roles are included.
- Additive configuration migration, conflict-safe/idempotent seed bootstrap, backend-only RLS/grants, current-admin write guards, immutable identities and immutable version snapshots. Configuration edits, version creation and audit events are transactional and protected against stale concurrent writers.
- Independent title, role, seniority, location, workplace, remote eligibility, employment/contract, department/team, HTML description, compensation, date/URL and quality modules, orchestrated by one normalization engine.
- Deterministic indexed exact and bounded phrase/word/RE2 matching, explicit priorities, disabled-rule behavior, conflict detection and conservative unclassified/unknown fallbacks. Regex input is never executed as JavaScript.
- Functional admin overview, category/role editors, location/employment mappings, rule search/filter/editor/test controls, configuration history, actual-engine playground and temporary review.
- Greenhouse Fetch Jobs → Normalize Jobs → original/normalized preview → unclassified review → rule update → rerun using a newer rule version without another provider request.
- Preview title/category/role/country/workplace/status filters, bounded pages, safe HTML details, source comparisons, matched rules, warnings, provenance, score and version. No raw provider payload is exposed.

Current documentation: [normalized schema](JOB_DATA_SCHEMA.md), [rule administration](NORMALIZATION_RULES.md), [dataset notices](THIRD_PARTY_NOTICES.md), [project plan](../root/PROJECT_PLAN.md), [canonical tracker](../root/TASKS.md).

## Architecture and storage boundary

`src/shared/normalization.ts` defines the public/private types. `server/normalization/engine.ts` constructs a Normalizer from one immutable configuration snapshot and compiles/indexes rules once. Modules have no provider API dependency, network call or per-job database query. `raw_source_data` is preserved privately and never inspected for provider-specific classification keys.

The existing PostgreSQL repositories/guards remain authoritative. New tables are `job_categories`, `job_roles`, `normalization_rules`, `normalization_rule_versions`. Migration `normalization_v1` is added to the existing transactional runner. `seed-db.ts` initializes the initial snapshot in that transaction and installs guarded write triggers after seeding; reruns preserve administrator changes. Use `npm run db:migrate`, rather than applying the SQL without its runner bootstrap. No hosted database migration was attempted during this task.

Every configuration edit requires the current global `expected_version`. A transaction-scoped advisory lock serializes publication; data changes, complete configuration snapshot and audit event commit together. Failed, stale or duplicate operations do not advance the version. Runtime has no UPDATE/DELETE privilege on historical versions, and no DELETE privilege on configuration rows; disable records instead. Historical normalization requires a compatible engine version. Version format is `engineVersion:configurationVersion`.

Step 6 previously discarded originals after the reply. Step 7 adds a private per-isolate memory cache of the bounded source sample: at most 100 rows / 1 MiB serialized data per entry, eight entries / 8 MiB serialized data per isolate, five-minute access expiry. Physical expired-entry removal occurs on subsequent cache operations or isolate disposal; there is no scheduled cleanup worker. Entries are actor- and application-scoped. They are not stored in PostgreSQL, disk, logs or browser storage. A cache miss/eviction/different instance returns 410 and asks for a new extraction; there is no automatic provider refetch.

The browser retains only the latest safe normalized projection for temporary review across SPA navigation. Expiry/full page exit clears it. A full page reload intentionally does not preserve review state. Source extraction status/completeness is carried through unchanged; a successful sampled normalization never claims that a partial source snapshot is complete.

## Configuration and dictionary details

Initial rules: role 87; title alias 7; seniority 15; department alias 5; employment 11; contract 4; workplace 6; remote eligibility 2; city alias 13; country alias 4; region alias 7. Team alias rules are supported but start empty rather than inventing assignments.

Geography uses local `i18n-iso-countries` 7.14.0 English names/codes/aliases, MIT, plus a curated DirectApply CC0 city/region dictionary v1. Its source contains 250 entries including a user-assigned XK extension, excluded from standardized resolution. Full license attribution is retained. No per-job geocoder, paid service or headquarters fallback is used. The dictionary is intentionally non-exhaustive and treats ambiguous locations conservatively.

Dependencies added: `sanitize-html` 2.18.2, `re2js` 2.10.0, `i18n-iso-countries` 7.14.0, `entities` and development typings for sanitize-html, with exact resolved versions in the lockfile. The current sanitize-html package belongs to the Apostrophe monorepo; the old standalone repository is archived. No background service or new infrastructure was introduced.

## Representative outcomes

| Original input              | Normalized outcome                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------- |
| `Sr. UX Designer`           | `Senior UX Designer`; UX Designer / Design and Creative; senior                       |
| `Jr. Software Engineer`     | `Junior Software Engineer`; Software Engineer; junior                                 |
| `UI / UX Designer`          | `UI/UX Designer`; explicit UI/UX role, not a conflicting UX-only assignment           |
| `Product Marketing Manager` | Product Marketing Manager; unknown seniority rather than automatically people-manager |
| `Sales Engineer`            | Sales Engineer in sales, not Software Engineer                                        |
| `Design Engineer`           | Unclassified with warning, rather than a guessed UX role                              |
| `Bangalore, IN`             | Bengaluru, Karnataka, India, IN                                                       |
| `Bangalore, US`             | Explicit US country retained; conflicting city unresolved                             |
| `San Francisco, CA`         | Full curated alias resolves San Francisco, California, US                             |
| `Remote — India only`       | Remote workplace; country_restricted; IN                                              |
| `Remote`                    | Remote workplace; unknown geographic eligibility, never worldwide by default          |
| `Permanent`                 | Permanent contract; unknown working hours                                             |
| `Full-time fixed-term`      | Full-time employment/hours and fixed-term contract                                    |
| `INR 15–20 LPA`             | 1,500,000–2,000,000 INR annual                                                        |
| `$100k`                     | Salary remains null/unknown; original ambiguous text preserved                        |

Publication, source update, extraction and normalization timestamps remain separate. Missing publication stays null. Quality scoring is documented component-by-component in JOB_DATA_SCHEMA: identity 20, title/application 15 each, description/location/role 10 each, employment/workplace 5 each, publication/update 5 each. Missing optional salary, seniority or employment does not invalidate a job. The score is completeness, not statistical classification confidence. Playground samples are explicitly needs_review/sample mode and cannot certify real source identity or create job records.

## Executed verification

The full suite passed **118/118 executions**: 59 desktop Chromium and 59 Pixel 7 emulation, **0 failed, 0 skipped, 0 flaky**, in **243.247 seconds**. This includes all 98 prior Steps 1–6 executions and 20 new normalization executions. Tests use disposable PostgreSQL on the existing test ports and generated identities. No real user/company/administrator record was modified.

| Group                                               | Executions | Result     |
| --------------------------------------------------- | ---------: | ---------- |
| Pure normalization / controlled extraction tests    |         12 | Passed     |
| New database/API/security/browser integration cases |          8 | Passed     |
| Existing Steps 1–6 regressions                      |         98 | Passed     |
| **Total**                                           |    **118** | **Passed** |

The ten new unique scenarios cover:

1. Titles, entity/Unicode handling, specific taxonomy matching, non-tech roles and explicit seniority without numerical-level assumptions.
2. Priorities, disabled/conflicting rules, immutable batch snapshots, literal regex title replacement, restricted regex rejection and deterministic repeated outputs.
3. Local geography, ambiguous/conflicting places, multiple/duplicate locations, country/region restrictions and remote-versus-worldwide separation.
4. Negative/contradictory workplace statements, structured employment aliases, independent contract/hours and department preservation.
5. Parser-based hostile HTML removal, readable safe structure, explicit salary ranges, multiple ranges, UTC/date validation, URLs, private projection and transparent quality statuses.
6. Extraction → normalization with a partial snapshot, private cache actor/application ownership, five-minute expiry and batch/input ceilings.
7. Configuration schema/RLS/grants, concurrent stale-version race, immutable historical snapshots, seed reruns preserving custom edits, invalid relationships and transactional audit attribution.
8. Rule creation/edit/disable, priority changes, duplicate/conflicting rule rejection and historical-version replay.
9. Anonymous/customer denial, canonical Origin enforcement, unsafe regex/output/extra fields, large inputs, no-store responses and hostile HTML/private-data controls.
10. Admin taxonomy creation/role disabling, actual playground, Greenhouse extraction once, normalization, review, rule test/save, newer-version rerun, all preview filters, no permanent jobs, XSS execution check and all six requested widths.

The browser flow was corrected to use application navigation for in-memory reviews and to wait for the new configuration version before filtering rerun results. These were new-test lifecycle/timing assumptions, not weakened security assertions. Unit verification also found/fixed the San Francisco/CA state-versus-country ambiguity and a timestamp test that incorrectly compared equivalent ISO formatting. Unsafe patterns/HTML were not accepted to make tests pass.

Screenshots at 1920, 1440, 1280, 1024, 768 and 390 are retained under `test-results/normalization-integration-*`; selected desktop/mobile screenshots were visually inspected. Page overflow, keyboard tabs, dialog/navigation regressions and browser script execution are covered. This is not a full assistive-technology or physical-device audit.

## Offline performance measurements

Command: `node --experimental-strip-types --expose-gc scripts/benchmark-normalization.mjs`, exit 0. Node v24.19.0; one measured run per size, 161 rules compiled once (1.066 ms), no database/network/AI calls, fixed test clock, one version per batch. Memory values are process deltas, not peak memory. Engine results are projected only after full normalization.

|   Jobs | Normalize ms | Jobs/sec | Heap delta bytes | RSS delta bytes | Preview rows / bytes | Network calls |
| -----: | -----------: | -------: | ---------------: | --------------: | -------------------- | ------------: |
|    100 |        36.34 |    2,752 |        4,598,144 |       4,292,608 | 100 / 460,506        |             0 |
|  1,000 |       165.54 |    6,041 |       23,391,112 |      44,019,712 | 100 / 460,519        |             0 |
| 10,000 |     1,729.07 |    5,783 |      108,167,552 |     194,592,768 | 100 / 460,512        |             0 |

These are local Node observations, not a Cloudflare performance certification. The 10,000-row process delta exceeds a Free-plan isolate memory budget; **this batch size is not exposed through the HTTP admin service**. Interactive requests are limited to the original cache sample of at most 100 rows. Hosted CPU/memory headroom still needs measurement; a bounded asynchronous execution strategy, if needed, remains a later decision and was not introduced here.

## Technical gates and evidence

Generated evidence is under `.local-checks/step7/`, ignored by Git. It is overwritten by later runs.

| Command/check                               | Actual result                                                                         | Evidence                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Targeted engine tests after initial fixes   | Exit 0; 6/6 passed                                                                    | `unit.json`, `unit.log`                                 |
| Targeted normalization desktop/mobile run   | Exit 0; 20/20 passed                                                                  | `targeted-final.json`, `targeted-final.log`             |
| Final `npx playwright test --reporter=json` | Exit 0; 118 passed, no failures/skips/flaky results; 243.247 s                        | `final-results.json`, `final-suite.log`, `summary.json` |
| `npm run typecheck`                         | Exit 0                                                                                | `typecheck.log`                                         |
| `npm run lint`                              | Exit 0; unused checks and Prettier                                                    | `lint.log`                                              |
| `npm run deploy:check`                      | Exit 0; production TypeScript/Vite build and Wrangler dry-run bundle; 578.95 KiB gzip | `deploy-check.log`                                      |
| Offline 100/1,000/10,000 benchmark          | Exit 0                                                                                | `benchmarks.json`, `benchmarks.log`                     |
| `npm audit --json`                          | Exit 0; zero known vulnerabilities                                                    | `audit.json`                                            |
| `npm run test:worker`                       | **Blocked; exit 1 at workerd launch, before assertions**                              | `worker.log`                                            |

After the full suite, the eight API/UI integration executions were rerun after table/keyboard refinement and passed in 18.854 seconds (`ui-final.json`, `ui-final.log`). This narrower follow-up is separate from the 118-case total.

The Worker failure is an environment execution restriction. Miniflare reports `spawn UNKNOWN`; directly invoking `node_modules/@cloudflare/workerd-windows-64/bin/workerd.exe --version` reports: **“An Application Control policy has blocked this file.”** The runtime check was not counted as a pass. No Windows security policy was changed, executable relocated to bypass policy, or unrequested remote deployment attempted.

`scripts/test-worker.mjs` now includes configuration, sanitizer/playground and temporary extraction-normalization assertions for the emitted Worker in addition to the previous authentication/ATS checks. Those added runtime assertions remain unexecuted until the policy allows the existing Cloudflare runtime. Once the environment is corrected, rerun `npm run test:worker`; a successful build/dry run alone does not replace that check.

## Change summary and remaining work

Created:

- `src/shared/normalization.ts`.
- `server/normalization/{classification,description,employment,engine,locations,quality,repository,rules,seed-db,seeds,service,temporary,values}.ts`.
- `src/admin/normalization/{NormalizationPage,NormalizedPreview}.tsx`, `review.ts`, `normalization.css`.
- `supabase/migrations/20261130020000_normalization.sql`.
- `tests/normalization.spec.ts`, `tests/normalization-integration.spec.ts`.
- `scripts/benchmark-normalization.mjs`.
- `docs/{JOB_DATA_SCHEMA,NORMALIZATION_RULES,STEP_7_IMPLEMENTATION,THIRD_PARTY_NOTICES}.md`, `PROJECT_PLAN.md`, `TASK_TRACKER.md`.

Modified: extraction service/projection types and factory, API dispatch/error handling, admin route/normalization integration/navigation description, migration runner, isolated dev fixtures, Worker check, foundation navigation assertion, package manifest/lockfile, README, architecture, Greenhouse retention documentation, changelog and canonical task tracker.

Remaining requirements/gates:

1. **Blocking Step 7 verification:** Windows Application Control must permit the existing `workerd.exe`, then the production-runtime smoke test must pass. This requires environment/operator action, not another normalization feature.
2. Existing production-release checks remain: hosted callbacks/real email, deployed restricted DB identity/TLS, hosted Worker CPU/memory measurements, broader browser/device/accessibility coverage. The new configuration migration must be installed through the runner before deployment; no hosted operation was performed.
3. Documented functionality limits: English starter taxonomy/dictionaries, conservative geography/salary interpretation, bounded per-isolate temporary source sample, no cross-instance cache guarantee and bounded displayed rows. Unknowns remain reviewable rather than fabricated.

**NO GO for Step 8 at this time.** The implementation, 118 local regressions, benchmark, type/lint and production-build gates pass, with no unresolved P0/P1 code failure observed in that scope. The new Worker runtime remains unverified because of the explicit OS execution block. Resolve that gate and rerun its check before certifying Step 7 complete or starting permanent storage/deduplication. Step 8 has not started.
