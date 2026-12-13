import { readFile, writeFile, mkdir, readdir, access } from "node:fs/promises";
import { posix, resolve } from "node:path";
import { createHash } from "node:crypto";
import ts from "typescript";
const base = "PROJECT_KNOWLEDGE";
const read = async (p) => JSON.parse(await readFile(p, "utf8"));
const put = async (p, text) => { await mkdir(posix.dirname(`${base}/${p}`), { recursive: true }); await writeFile(`${base}/${p}`, typeof text === "string" ? text : JSON.stringify(text, null, 2) + "\n"); };
const exists = async (p) => { try { await access(p); return true; } catch { return false; } };
const hash = (text) => createHash("sha256").update(text).digest("hex");
async function walk(dir) { const files = []; for (const e of await readdir(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) files.push(...await walk(p)); else files.push(p); } return files; }
const inv = await read(`${base}/DATABASE-REFERENCE/source-inventory.json`), schema = await read(`${base}/DATABASE-REFERENCE/schema.json`);
const features = await read(`${base}/DATABASE-REFERENCE/features.json`), endpoints = await read(`${base}/API-EXAMPLES/endpoints.json`);
const chapterNames = await read(`${base}/DATABASE-REFERENCE/chapter-index.json`);

// Preserve the original bytes before replacing any old entry point. This is idempotent.
const archiveFile = `${base}/HISTORY/archive-manifest.json`;
let archives = await exists(archiveFile) ? await read(archiveFile) : [];
if (!archives.length) {
  const originals = [...(await readdir(".")).filter((p) => p.endsWith(".md")), ...(await walk("docs")).filter((p) => p.endsWith(".md"))];
  for (const original of originals) {
    const contents = await readFile(original);
    const qa = /QA|BUG|TEST_REPORT|READINESS|PERFORMANCE|VERIFICATION|RECONCILIATION/i.test(original);
    const archived = `${qa ? "QA-REPORTS/HISTORICAL" : "HISTORY"}/${original.startsWith("docs/") ? original : "root/" + original}`;
    await put(archived + ".original.txt", contents.toString("utf8"));
    archives.push({ original, archived, preserved: archived + ".original.txt", sha256: hash(contents), original_bytes: contents.length });
  }
  const mapping = new Map(archives.map((a) => [a.original, `${base}/${a.archived}`]));
  for (const item of archives) {
    let contents = await readFile(`${base}/${item.preserved}`, "utf8");
    contents = contents.replace(/(!?\[[^\]\n]*\])\(([^)\n]+)\)/g, (whole, label, href) => {
      if (/^(?:https?:|mailto:|data:|#)/.test(href)) return whole;
      const target = href.replace(/^<|>$/g, "").split("#")[0];
      const originalTarget = posix.normalize(posix.join(posix.dirname(item.original), target));
      const mapped = mapping.get(originalTarget) ?? originalTarget;
      return `${label}(${posix.relative(posix.dirname(`${base}/${item.archived}`), mapped)}${href.includes("#") ? "#" + href.split("#").slice(1).join("#") : ""})`;
    });
    const index = posix.relative(posix.dirname(`${base}/${item.archived}`), `${base}/00-START-HERE.md`);
    await put(item.archived, `# Historical document: ${item.original}\n\n> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](${index}) takes precedence. Exact original text is preserved in [the byte-verified copy](${posix.basename(item.preserved)}).\n\n---\n\n${contents}`);
  }
  await put("HISTORY/archive-manifest.json", archives);
}
for (const item of archives) {
  if (hash(await readFile(`${base}/${item.preserved}`)) !== item.sha256) throw new Error(`Preservation mismatch: ${item.original}`);
  if (["README.md", "AGENTS.md", "CLAUDE.md"].includes(item.original)) continue;
  const target = posix.relative(posix.dirname(item.original), `${base}/${item.archived}`);
  const start = posix.relative(posix.dirname(item.original), `${base}/00-START-HERE.md`);
  await writeFile(item.original, `# Documentation moved\n\nUse [PROJECT_KNOWLEDGE](${start}) for the current implementation and handover.\n\n[Preserved historical ${posix.basename(item.original)}](${target}) contains the previous milestone document. Its claims may be superseded.\n`);
}
await writeFile("README.md", `# DirectApply\n\nEmployer-sourced job discovery with administrator review and customer matching.\n\nStart with [PROJECT_KNOWLEDGE](PROJECT_KNOWLEDGE/00-START-HERE.md). Read [current status](PROJECT_KNOWLEDGE/23-PROJECT-STATUS.md), [developer setup](PROJECT_KNOWLEDGE/26-DEVELOPER-HANDBOOK.md), and [AI instructions](PROJECT_KNOWLEDGE/27-AI-AGENT-INSTRUCTIONS.md).\n\nAll substantive project documentation is maintained there. Operational source, migrations and configuration remain in their original locations.\n`);
for (const file of ["AGENTS.md", "CLAUDE.md"]) await writeFile(file, `# DirectApply agent entry point\n\nRead [Start Here](PROJECT_KNOWLEDGE/00-START-HERE.md) and [AI agent instructions](PROJECT_KNOWLEDGE/27-AI-AGENT-INSTRUCTIONS.md) before making changes. All substantive project knowledge belongs in PROJECT_KNOWLEDGE; update affected documentation in the same change set.\n`);
await put("HISTORY/00-INDEX.md", "# Preserved project history\n\nOriginal root/docs documentation was preserved before centralization. These records describe their own milestone and can include superseded architecture, completion claims or proposals. Current chapters take precedence. Exact original bytes are retained as .original.txt with SHA-256 in [the manifest](archive-manifest.json). Historical links are rebased when possible; obsolete targets remain historical evidence, not current instructions.\n\n| Previous location | Preserved document | Exact original |\n| --- | --- | --- |\n" + archives.map((a) => `| ${a.original} | [Historical copy](${posix.relative("HISTORY", a.archived)}) | [Original](${posix.relative("HISTORY", a.preserved)}) |`).join("\n") + "\n");

const issues = [
  ["QA-001", "Failed", "Step 16 regression: 263 passed, 2 failed, 9 skipped", "qa/step16/regression.json", "Two projects assert anonymous company detail is 404; current public detail returns 200. Review the intended public projection/contract before changing code. This alone does not establish a private-data leak."],
  ["QA-002", "Failed", "Partial Node production runtime smoke check", "qa/step16/production-runtime.json", "Six checks passed before an expected 200 received 401. Adapter is not a verified production entry point and no npm start is wired."],
  ["OPS-001", "Not executed", "Public production launch", "wrangler.jsonc", "Cloudflare build/dry-run exists; account deployment, DNS, TLS, hosted database, verified mail and real beta acceptance are not established."],
  ["OPS-002", "Blocked", "Automated backups and restore drill", "PROJECT_KNOWLEDGE/21-DEPLOYMENT-INFRASTRUCTURE.md", "No checked-in backup/restore automation or verified hosted backup. PostgreSQL tools being downloaded does not establish recovery. Owner must identify the authorized host, retention, encryption and restore target before a drill."],
  ["OPS-003", "Not executed", "Docker and hosted CI", "package.json", "No Dockerfile/compose/CI workflow exists. Proposal diagrams label these as not implemented."],
  ["OPS-004", "Not executed", "External operator alerts", "src/shared/admin.ts", "In-app administrator notifications exist. Email/Slack operator delivery is not configured; inspect actual module before extending."],
  ["ARCH-001", "Passed", "Cache topology documented", "server/customer/cache.ts", "Public discovery invalidation is process-local with bounded TTL. No distributed cache invalidation or push-to-all-browsers guarantee."],
  ["HIST-001", "Blocked", "Commit history and original design rationale", "PROJECT_KNOWLEDGE/24-TECHNICAL-DECISIONS.md", "No Git HEAD or remote exists in this checkout. Hashes record inspected sources; decision rationale is labelled inferred where no contemporary evidence exists."],
  ["DOC-001", "Not executed", "All endpoint workflows independently exercised", "PROJECT_KNOWLEDGE/08-INTERNAL-API-REFERENCE.md", "209 operations are source indexed. Four anonymous fixture responses are freshly recorded; the library registry is configuration-dependent. Descriptive OpenAPI is not an exhaustive executable schema/acceptance suite."],
  ["DOC-002", "Not executed", "Production and complete provider-to-screen lineage", "PROJECT_KNOWLEDGE/10-COMPLETE-DATA-FLOW.md", "Historical public-source normalization and 40-sample/800-check reconciliation are preserved. Original raw payload, every intermediate projection and fresh live UI for each provider were not all recaptured in this documentation-only task."],
];
// Locate the actual in-app notification module rather than retaining an illustrative path.
const notificationModule = inv.modules.find((m) => /notification/.test(m.file) && m.file.startsWith("server/"));
if (notificationModule) issues.find((i) => i[0] === "OPS-004")[3] = notificationModule.file;
await put("QA-REPORTS/KNOWN-ISSUES.md", "# Open issues and verification boundaries\n\nStatus labels describe the recorded check, not a claim that a missing infrastructure feature is implemented. No functional fix was made in this documentation task.\n\n| ID | Verification | Finding | Evidence | Next step / boundary |\n| --- | --- | --- | --- | --- |\n" + issues.map(([id, status, title, file, detail]) => `| ${id} | ${status} | ${title} | [Evidence](${posix.relative(`${base}/QA-REPORTS`, file)}) | ${detail} |`).join("\n") + "\n");
await put("QA-REPORTS/design-system-check.json", { checked_on: "2026-12-06", commands: ["npm run ui:check", "node scripts/check-design-tokens.mjs"], result: "passed", admin_components_checked: 43, application_components_checked: 70, violations: 0, token_audit: "No external palette/dimension/type literals, local literal definitions or undefined CSS tokens", limitations: "Source enforcement is not a complete visual/accessibility certification; eight actual browser captures provide selected viewport evidence." });

const reconciliation = await read("qa/evidence/final-admin/reconciliation/source-database-ui.json");
const recResult = await read("qa/evidence/final-admin/reconciliation-result.json");
await put("QA-REPORTS/historical-reconciliation-summary.json", { scope: "Historical controlled public-job reconciliation; not today's provider counts", started_at: reconciliation.started_at, companies: reconciliation.companies.map((c) => ({ company: c.company, board: c.board, provider: c.provider, region: c.region, accepted_snapshot: c.accepted_snapshot, counts: c.counts })), ...recResult });
const samples = await read("qa/evidence/final-admin/live/source-normalization-samples.json");
await put("API-EXAMPLES/historical-provider-samples.json", { scope: "Historical public job samples from December 2–3 evidence; not fresh live requests, no private accounts or credentials", source: "qa/evidence/final-admin/live/source-normalization-samples.json", samples: samples.map((c) => ({ company: c.company, received: c.received, extracted: c.extracted, complete: c.complete, sample: c.samples[0] })) });
const baseline = await read("qa/evidence/final-admin/live/baselines.json");
await put("API-EXAMPLES/historical-company-verification.json", { scope: "Historical public-company verification; source API responses and private accounts are not copied", started_at: baseline.started_at, completed_at: baseline.completed_at, companies: baseline.companies.map(({ name, website, careers, provider, board_identifier, api_region, board_url, career, extraction }) => ({ name, website, careers, provider, board_identifier, api_region, board_url, career, extraction: { started_at: extraction.started_at, completed_at: extraction.completed_at, http_status: extraction.http_status, status: extraction.status, snapshot_complete: extraction.snapshot_complete, received: extraction.received, extracted: extraction.extracted, skipped: extraction.skipped, warnings: extraction.warnings } })) });
await put("API-EXAMPLES/historical-provider-traces.json", { scope: "Historical public job field-level comparisons; not a new live replay. Raw original provider bodies were not copied. Original QA controlled overrides can intentionally differ from source values.", started_at: reconciliation.started_at, completed_at: reconciliation.completed_at, samples: reconciliation.companies.map((c) => reconciliation.samples.find((s) => s.company === c.company)).filter(Boolean).map(({ company, provider, external_id, fields }) => ({ company, provider, external_id, fields })) });
await put("API-EXAMPLES/00-INDEX.md", "# API evidence and examples\n\n- [209 REST operations](endpoints.json): method/path, authorization, handler, service-level query/validation/error/table/caller/test evidence.\n- [Descriptive OpenAPI](openapi.json): browse/import aid; executable validators and dispatch conditions are authoritative for exact fields, conditional statuses and bounds.\n- [Source contract branches](source-contracts.json): exact dispatcher conditions and source locations for operations, including statuses/validation calls; these are source excerpts, not test results.\n- [Better Auth installed registry](better-auth-registry.json): configuration-dependent registrations; blocked Admin plugin routes are not usable product APIs. Social sign-in is not configured merely because the library registers a handler.\n- [Fresh anonymous fixture responses](isolated-responses.json): real status/body, empty public database and denied private API; cookie/token headers deliberately omitted.\n- [Historical public ATS samples](historical-provider-samples.json): public source-to-normalization examples, not new live verification.\n\nNo documentation response includes an authentication cookie, session token or production/customer record. Dynamic IDs are route parameters. Never run mutating examples against production.\n");
const contracts = [];
for (const file of [...new Set(endpoints.map((e) => e.handler))]) {
  const text = await readFile(file, "utf8"), tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const branches = [];
  function visit(node) {
    if (ts.isIfStatement(node) && /(?:path|route|method)/i.test(node.expression.getText(tree))) {
      const start = tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1;
      branches.push({ line: start, condition: node.expression.getText(tree), implementation: node.thenStatement.getText(tree) });
    }
    ts.forEachChild(node, visit);
  }
  visit(tree); contracts.push({ handler: file, sha256: hash(text), operations: endpoints.filter((e) => e.handler === file).map(({ method, path }) => ({ method, path })), branches });
}
await put("API-EXAMPLES/source-contracts.json", { scope: "Exact source dispatch excerpts; may overlap by nested condition. No request was executed by extraction. See executable validators for shared types/defaults.", handlers: contracts });

const questions = [
  ["What does DirectApply do?", "01-PROJECT-OVERVIEW.md", "Imports official employer jobs, normalizes/reviews them, supports discovery and matching, and links to employer applications."],
  ["How is the project organized?", "04-CODEBASE-MAP.md", "React UI in src; shared API/domain code in server; migrations and launchers in scripts; tests in tests."],
  ["How do I run it?", "26-DEVELOPER-HANDBOOK.md", "Use the package engine, npm ci, npm run dev; private persistent local PostgreSQL and mailbox are created by the launcher."],
  ["Where is the administrator application?", "13-ADMIN-APPLICATION.md", "src/admin/AdminApp.tsx at /admin/*, protected by live role/session guards."],
  ["Where is the customer application?", "14-CUSTOMER-APPLICATION.md", "src/customer/CustomerApp.tsx; /home, /explore, /companies, /saved and /profile."],
  ["How are they connected?", "15-ADMIN-CUSTOMER-CONNECTION.md", "Same createApi and PostgreSQL; publication/overrides affect eligible public projections."],
  ["How does authentication work?", "16-AUTHENTICATION-SECURITY.md", "Better Auth email/password, verification/reset and cookies; current role/verification/ban status checked for private APIs."],
  ["How do I create an administrator?", "26-DEVELOPER-HANDBOOK.md", "Register/verify a dedicated account; use operator admin:role with actual user ID and matching confirmation email. No default password."],
  ["Where are the API routes?", "08-INTERNAL-API-REFERENCE.md", "server/auth.ts dispatches domain factories. endpoints.json indexes 209 method/path operations; auth registry separate."],
  ["Which external APIs are used?", "09-EXTERNAL-API-INTEGRATIONS.md", "Greenhouse, Lever global/EU, Ashby and Resend email; font loading is an external dependency."],
  ["How are external APIs connected?", "09-EXTERNAL-API-INTEGRATIONS.md", "Approved board config and HTTPS host validation, bounded request helper, provider adapters, extraction result and normalizer."],
  ["How are companies stored?", "07-DATABASE-SCHEMA.md", "public.companies with related ATS board and schedule/configuration records; exact FK/column catalog comes from migrated schema."],
  ["How are jobs extracted?", "10-COMPLETE-DATA-FLOW.md", "ATS extraction engine invokes provider-specific adapters and records snapshot completeness."],
  ["How are jobs normalized?", "12-NORMALIZATION-ENGINE.md", "Deterministic Normalizer with versioned rules, source evidence, unknown values and review warnings."],
  ["How are duplicates prevented?", "11-BUSINESS-RULES.md", "Stable provider/board/external identity and DB uniqueness plus explicit administrative duplicate review; similar titles alone are not identity."],
  ["How are jobs stored?", "07-DATABASE-SCHEMA.md", "Transactional idempotent ingestion, child locations/salaries and separate effective/override state; inspect actual per-table contracts."],
  ["How are jobs published?", "11-BUSINESS-RULES.md", "Validated admin publication and shared customer-eligibility policy; imported is not automatically public by default."],
  ["How are jobs closed?", "17-WORKERS-SYNCHRONIZATION.md", "Only accepted complete snapshots may reconcile missing jobs, subject to thresholds, grace and anomaly protection."],
  ["How are jobs reopened?", "17-WORKERS-SYNCHRONIZATION.md", "Returning source identity updates the same job; eligibility and publication restrictions still apply."],
  ["How do background workers operate?", "17-WORKERS-SYNCHRONIZATION.md", "Independent Node, pg-boss durable queues, leases/fencing and bounded retries; not an in-request browser timer."],
  ["How does the scheduler operate?", "17-WORKERS-SYNCHRONIZATION.md", "Creates due synchronization intents using company-local configured schedules and eligible boards."],
  ["How does search work?", "18-SEARCH-MATCHING.md", "Eligible effective job projection, normalized filters/facets and PostgreSQL search/ranking with deterministic pagination."],
  ["How does personalized matching work?", "18-SEARCH-MATCHING.md", "Versioned preferences and weighted applicable dimensions, related/family/category factors, explicit fallbacks and stable ties."],
  ["How are saved jobs stored?", "14-CUSTOMER-APPLICATION.md", "Owned user/job relationship with unique stable identity; closed/hidden opportunities show availability restrictions."],
  ["Where should I modify a job card?", "04-CODEBASE-MAP.md", "src/components/customer/JobCard.tsx and shared UI/theme contracts; trace callers in CODEBASE."],
  ["Where should I modify search filters?", "18-SEARCH-MATCHING.md", "Explore page and customer filter components, shared query types and server/customer/search.ts; retain URL/API parity."],
  ["How do I add a new ATS provider?", "26-DEVELOPER-HANDBOOK.md", "Extend registry/config, allowed host/request policy, extraction adapter/contracts, tests, and external integration/data-flow docs together."],
  ["How do I debug synchronization?", "25-TROUBLESHOOTING.md", "Inspect local health, task intent/queue/lease/history, provider result completeness and eligibility; never bypass lifecycle protections."],
  ["How do I run tests?", "22-TESTING-QA.md", "Use listed npm scripts and isolated QA ports; distinguish historical evidence from a new successful run."],
  ["How do I deploy the application?", "21-DEPLOYMENT-INFRASTRUCTURE.md", "Cloudflare packaging path is present; production prerequisites and authorization are still required. Partial Node adapter is not release-certified."],
  ["How do I restore the database?", "21-DEPLOYMENT-INFRASTRUCTURE.md", "No verified recovery exists yet. Identify the host/authorized backup and isolated target, use compatible pg_restore, rehearse/validate before any production switch. Do not invent a restore script."],
  ["What features are incomplete?", "23-PROJECT-STATUS.md", "Step 16 regression failures, Node smoke, production infrastructure, backup/restore, CI/Docker, external alerts and real launch/beta checks."],
  ["What technical decisions must be preserved?", "24-TECHNICAL-DECISIONS.md", "Official application links, stable identity, source/override separation, snapshot safety, live authorization and shared eligibility; rationale evidence/inference labelled."],
  ["Which documents must change with code?", "27-AI-AGENT-INSTRUCTIONS.md", "Update the affected chapter, PRD/status/changelog, manifest and diagrams for routes/APIs/schema/provider/normalizer/matching/UI/env/worker/auth/infra changes."],
];
await put("QA-REPORTS/FRESH-DEVELOPER-HANDOVER.md", "# Fresh developer handover simulation\n\nPerformed against repository files and centralized documentation, without relying on earlier chat messages. This is an answer-location simulation, not a claim that an independent human completed onboarding. Isolated browser startup, migrated PostgreSQL and eight screenshots demonstrate local operation; clean-install evidence is linked from testing. Production deployment/recovery remain explicit unknowns.\n\n| # | Question | Accurate answer | Independent reference |\n| --- | --- | --- | --- |\n" + questions.map(([q, chapter, answer], i) => `| ${i + 1} | ${q} | ${answer} | [Read](../${chapter}) |`).join("\n") + "\n\nResult: all 34 questions have an accurate implementation or explicitly unavailable answer. A missing production recovery capability is an operational blocker, not a reason to fabricate instructions.\n");
await put("QA-REPORTS/00-INDEX.md", "# QA evidence index\n\n| Evidence | Scope and result |\n| --- | --- |\n| [Known issues](KNOWN-ISSUES.md) | Failed, blocked and unexecuted checks, with safe next steps |\n| [Design system audit](design-system-check.json) | Fresh source enforcement: 43 admin / 70 app components, zero violations, token check passed |\n| [Diagram validation](../DIAGRAMS/validation.json) | 57 Mermaid sources parsed and rendered |\n| [Actual screenshots](../SCREENSHOTS/00-INDEX.md) | Eight routes, synthetic isolated accounts |\n| [Fresh API responses](../API-EXAMPLES/isolated-responses.json) | Anonymous public/denied-private fixture responses |\n| [Step 16 regression](../../qa/step16/regression.json) | Recorded 263 passed / 2 failed / 9 skipped; not all green |\n| [Node smoke](../../qa/step16/production-runtime.json) | Six checks before 401/200 mismatch; failed |\n| [Clean install](../../qa/step16/clean-install-command.json) | Successful isolated npm ci; build-script warning preserved in original evidence |\n| [Production dependency audit](../../qa/step16/dependency-audit-production.json) | Recorded zero reported vulnerabilities; dated scan, not a permanent guarantee |\n| [Historical reconciliation](historical-reconciliation-summary.json) | 40 public-job samples / 800 checks / zero recorded failures, earlier milestone |\n| [Preserved reports](../HISTORY/00-INDEX.md) | All old root/docs Markdown preserved, labelled historical |\n| [Handover simulation](FRESH-DEVELOPER-HANDOVER.md) | 34 questions with chapter-backed answers |\n\nBinary/JSON test artifacts remain at their original operational evidence paths. Substantive explanatory reports are centralized here; historical raw artifacts are not newly asserted passes.\n");

// Machine-readable index contains names and relationships, never secret values.
const diagrams = await read(`${base}/DIAGRAMS/diagram-manifest.json`);
const routes = await read(`${base}/DATABASE-REFERENCE/routes.json`);
const packageData = await read("package.json");
const manifest = {
  project: "DirectApply", generated_at: new Date().toISOString(), inspected_commit: inv.commit,
  decision: "CONDITIONAL GO", decision_scope: "Independent codebase handover; production readiness remains NO GO",
  stack: { browser: "React + React Router + Vite + Tailwind", authentication: "Better Auth", database: "PostgreSQL", queue: "pg-boss", worker: "Node.js", hosted_web_target: "Cloudflare Worker with ASSETS", nextjs: false },
  dependencies: inv.dependencies, scripts: packageData.scripts,
  entry_points: { browser: "src/main.tsx", administrator: "src/admin/AdminApp.tsx", customer: "src/customer/CustomerApp.tsx", shared_api: "server/auth.ts", cloudflare: "server/worker.ts", local_dev: "scripts/dev.mjs", background: "scripts/sync-worker.mjs", partial_node_runtime: "server/web-runtime.mjs" },
  services: inv.modules.filter((m) => m.file.startsWith("server/")).map((m) => ({ file: m.file, exports: m.exports, imports: m.imports.map((i) => i.target).filter(Boolean), called_by: m.called_by, tables: m.tables })),
  routes, api_operations: endpoints.map(({ method, path, handler, authorization }) => ({ method, path, handler, authorization })),
  auth_registry: "API-EXAMPLES/better-auth-registry.json", source_contracts: "API-EXAMPLES/source-contracts.json",
  database: { version: schema.version, objects: schema.tables.map((t) => ({ schema: t.schema, name: t.name, kind: t.relkind, columns: t.columns.length })), foreign_keys: schema.foreign_keys.length, functions: schema.functions.length, reference: "DATABASE-REFERENCE/schema.json" },
  features, environment_variables: inv.environment,
  conditional_environment: { source: "server/runtime-config.mjs", suffix: "_FILE", description: "environmentValue reads file alternatives only for required Node-adapter values; not generic Cloudflare bindings" },
  workers: [{ name: "Synchronization", entry: "scripts/sync-worker.mjs", queue: "board-sync" }, { name: "Administrative operations", source: "server/imports/worker.ts", queue: "admin-operations" }, { name: "Classification", source: "server/intelligence/worker.ts", queue: "job-classification" }],
  ats_providers: ["greenhouse", "lever-global", "lever-eu", "ashby"], diagrams, chapters: chapterNames,
  screenshots: await read(`${base}/SCREENSHOTS/index.json`), historical_documents: archives.length,
  source_snapshot: inv.modules.map((m) => ({ file: m.file, sha256: m.sha256 })),
  known_issues: issues.map(([id, verification, title, evidence, boundary]) => ({ id, verification, title, evidence, boundary })),
  verification: { schema: "Disposable real migrations + catalog introspection", code: "AST and direct source inspection", screenshots: "Fresh isolated Chromium", endpoints: "Source-inspected plus selected fixture responses; not every endpoint freshly exercised", production: "Not deployed or verified", history: "No Git HEAD; original docs archived byte-for-byte" },
};
await put("project-manifest.json", manifest);
console.log(JSON.stringify({ preserved_documents: archives.length, compatibility_entry_points: archives.length + 2, api_operations: endpoints.length, routes: routes.length, diagrams: diagrams.length }));
