import { readFile, writeFile } from "node:fs/promises";
const base = "PROJECT_KNOWLEDGE";
const report = JSON.parse(await readFile(`${base}/QA-REPORTS/documentation-validation.json`, "utf8"));
const inv = JSON.parse(await readFile(`${base}/DATABASE-REFERENCE/source-inventory.json`, "utf8"));
const c = report.counts;
const text = `# Documentation validation and handover decision

**Decision: ${report.decision}.** The knowledge base supports independent code navigation, local setup and implementation-aware changes. Explicit information remains unverified: production hosting/recovery, absent commit history, full live provider-to-screen replay and fresh acceptance of every endpoint. **Production launch: NO GO** until the current Step 16 failures and operational gates are resolved. This is a documentation handover decision, not release approval.

Validated at ${report.generated_at}; user-facing project date 6 December 2026 (Asia/Calcutta). Inspected commit: **unavailable**; this checkout has no Git HEAD or configured remote. [Source inventory](DATABASE-REFERENCE/source-inventory.json) records SHA-256 per module. Source snapshot generated at ${inv.generated_at}.

## Deliverable totals

| Measure | Count / interpretation |
| --- | --- |
| Numbered chapters | ${c.numbered_chapters} |
| Markdown documents created inside PROJECT_KNOWLEDGE | ${c.markdown_documents_created}, including module/table references and labelled historical copies |
| Knowledge files/artifacts created | ${c.knowledge_files_created}, excluding the ${c.original_documents_preserved} exact-original .txt preservation copies; includes Markdown, JSON, SQL, tools, Mermaid, SVG and PNG |
| Existing root/docs documents updated to navigation entry points | ${c.original_document_entry_points_updated}; their original bytes are preserved |
| New root agent entry points | ${c.new_root_agent_entry_points}: AGENTS.md and CLAUDE.md |
| Inspected source modules indexed | ${c.source_module_references}; AST inventory plus targeted source inspection |
| Explicit browser route patterns | ${c.route_patterns}; excludes wildcard-only fallback, does not count each concrete ID/slug |
| First-party REST method/path operations | ${c.first_party_rest_operations} |
| Installed Better Auth endpoint registrations | ${c.auth_library_registrations}; configuration-dependent and separately indexed, some intentionally blocked |
| Database tables/partitions | ${c.tables_and_partitions} plus ${c.views} view; includes auth and pg-boss internals |
| Foreign-key relationships | ${c.foreign_keys} |
| Registered business rules | ${c.business_rules} |
| Major feature traces | ${c.major_features} |
| Editable diagrams and rendered SVG previews | ${c.diagrams} each |
| Actual application screenshots | ${c.screenshots}; synthetic isolated accounts and empty public fixture database |
| Historical documents preserved | ${c.original_documents_preserved}, SHA-256 verified before replacing original locations |

Totals reflect this report generation. Machine-readable counts and individual checks are in [documentation-validation.json](QA-REPORTS/documentation-validation.json). All substantive current/historical explanations are in this folder. Original source, migrations, configuration, licenses and operational raw test artifacts remain where tooling expects them.

## Executed documentation checks

| Check | Status | Items | Exact scope |
| --- | --- | --- | --- |
${report.results.map((r) => `| ${r.name} | ${r.status.toUpperCase()} | ${r.count} | ${r.scope} |`).join("\n")}

Current validation findings: **${report.findings.length}**. Historical missing local link targets: **${report.historical_broken_links.length}**. File existence checks do not certify external websites or all heading anchors. API reference checks certify source mappings and hashes, not a new behavior test of every catalog operation. Function validation covers feature/business-rule declarations; generated per-module references derive directly from AST declarations. Schema references come from actual migrations in a disposable PostgreSQL 17.12 cluster; no production rows were exported. ER notation includes nullable parent references, unique-child relationships, tables, columns and all foreign keys.

## Runtime and design system evidence

The isolated launcher, migrated database, synthetic verified administrator/customer sessions, eight Chromium captures and four anonymous API responses were exercised for this documentation task. Selected desktop Job Intelligence and mobile Explore screenshots were visually inspected. [Screen index](SCREENSHOTS/00-INDEX.md) and [API examples](API-EXAMPLES/00-INDEX.md) identify environment, role, time and response scope.

Separately requested design system check: **PASSED** for the enforced source rules. npm run ui:check reported 43 administrator components / 22 shared component families and 70 application components / 26 shared families, zero violations. node scripts/check-design-tokens.mjs reported no prohibited external palette/dimension/type literals, local literal definitions or undefined CSS tokens. See [design audit](QA-REPORTS/design-system-check.json) and [design system](19-DESIGN-SYSTEM.md). These checks do not assert complete accessibility or every responsive/interactive state.

All 57 Mermaid sources parsed and rendered using a temporary local Mermaid installation without changing application dependencies. [Render results](DIAGRAMS/validation.json) and [visual index](DIAGRAMS/00-INDEX.md) preserve editable source/preview mappings. Diagrams label absent Docker, CI and recovery infrastructure as NOT IMPLEMENTED/proposed; React/Vite replaces the illustrative attachment's incorrect Next.js labels.

## Failed, blocked and unexecuted application checks

- **FAILED:** recorded full Step 16 regression: 263 passed, two failed, nine skipped. Both failures concern anonymous company-detail 404 expectations versus the current public endpoint's 200 response. The appropriate contract needs review; no automatic privacy-leak conclusion is drawn.
- **FAILED:** partial Node production runtime smoke check passed six checks then encountered 401 where 200 was expected. No npm start or container readiness is certified.
- **BLOCKED / NOT EXECUTED:** production hostname/account/TLS/email/database access, real launch/beta, backup destination/retention and restore rehearsal, Docker/hosted CI, external operator alert delivery, capacity and RPO/RTO.
- **NOT EXECUTED:** every REST endpoint independently replayed, all OpenAPI bodies upgraded to exhaustive executable schemas, and complete fresh raw-provider → extraction → normalization → database → customer JSON → UI lineage for each provider.
- **BLOCKED:** commit-based historical rationale/version references because no HEAD/remote exists. Inferred decisions are labelled in chapter 24.

See [known issues](QA-REPORTS/KNOWN-ISSUES.md) for original evidence and safe next steps. Prior clean-install, packaging and dependency-audit results remain dated evidence rather than being rerun or invented here. Historical public-job reconciliation recorded 40 samples / 800 checks with zero failures; it is not a claim about today's live provider counts.

## Security and history verification

No real .env/.dev.vars files, passwords, private database URLs, keys, cookies, session tokens, production rows or real customer identities were intentionally copied. Automated credential-pattern scanning passed across text artifacts, including original-history copies, and schema extraction exported only definitions. Screenshots use synthetic example.test accounts and API examples deliberately omit cookie/token headers. This is provenance plus pattern checking, not a mathematical proof of every possible secret format.

All 72 old root/docs Markdown files were captured before replacement, exact originals retained and SHA-256 checked. Historical copies are labelled superseded/milestone-specific and links rebased; current chapters take precedence. Root README/AGENTS/CLAUDE are lightweight entry points. [History register](HISTORY/00-INDEX.md) explains preservation.

## Fresh developer handover

[All 34 requested questions](QA-REPORTS/FRESH-DEVELOPER-HANDOVER.md) have chapter-backed answers, including truthful unavailable answers for production recovery/hosting. This is a repository-based simulation, not a claim that a new human completed onboarding. Local startup and isolated browser operation were demonstrated; hosted migration/deploy/restore commands were deliberately not executed in this documentation-only task.

## Reproduce and maintain

From the repository root, use these tools in dependency order after an authorized source change:

1. node PROJECT_KNOWLEDGE/TOOLS/inspect-repository.mjs
2. If migrations changed: node PROJECT_KNOWLEDGE/TOOLS/inspect-schema.mjs (disposable database; never point at production).
3. node PROJECT_KNOWLEDGE/TOOLS/build-reference.mjs
4. node PROJECT_KNOWLEDGE/TOOLS/build-diagrams.mjs
5. node PROJECT_KNOWLEDGE/TOOLS/render-diagrams.mjs (requires the temporary Mermaid dependency described below).
6. If UI evidence changed: node PROJECT_KNOWLEDGE/TOOLS/capture-screens.mjs (isolated ports 5198/55461/8050; synthetic accounts).
7. node PROJECT_KNOWLEDGE/TOOLS/build-handbook.mjs
8. Review narrative generators against actual changed behavior; generators do not automatically infer new business requirements or endpoint catalogs.
9. node PROJECT_KNOWLEDGE/TOOLS/finalize-knowledge.mjs (idempotent historical preservation; refreshes manifest/evidence indexes).
10. node PROJECT_KNOWLEDGE/TOOLS/validate.mjs
11. node PROJECT_KNOWLEDGE/TOOLS/write-validation-report.mjs then rerun validation.

The Mermaid renderer imports from .local-checks/knowledge-tools/node_modules. If absent, install its documentation-only dependency with npm install --prefix .local-checks/knowledge-tools mermaid --no-save --ignore-scripts --no-fund --no-audit. This is outside application dependencies. Review changed source hashes, diagrams and contract examples; resolve current validation findings before handing off. Update affected chapters, PRD/status/changelog and manifest in the same functional change set.
`;
await writeFile(`${base}/29-DOCUMENTATION-VALIDATION.md`, text);
console.log(JSON.stringify({ report_written: true, decision: report.decision, findings: report.findings.length }));
