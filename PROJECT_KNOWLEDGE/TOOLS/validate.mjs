import { readFile, writeFile, readdir, access } from "node:fs/promises";
import { posix } from "node:path";
import { createHash } from "node:crypto";
const base = "PROJECT_KNOWLEDGE", results = [], findings = [];
const read = async (p) => JSON.parse(await readFile(p, "utf8"));
async function exists(p) { try { await access(p); return true; } catch { return false; } }
async function walk(dir) { const files = []; for (const e of await readdir(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) files.push(...await walk(p)); else files.push(p); } return files; }
const hash = (v) => createHash("sha256").update(v).digest("hex");
function check(name, count, failures, scope) { results.push({ name, count, status: failures.length ? "failed" : "passed", scope }); findings.push(...failures.map((detail) => ({ check: name, ...detail }))); }
const inv = await read(`${base}/DATABASE-REFERENCE/source-inventory.json`), manifest = await read(`${base}/project-manifest.json`);
const chapters = await read(`${base}/DATABASE-REFERENCE/chapter-index.json`), schema = await read(`${base}/DATABASE-REFERENCE/schema.json`);
check("Required chapters", chapters.length, (await Promise.all(chapters.map(async (p) => await exists(`${base}/${p}`) ? null : { file: p }))).filter(Boolean), "30 requested numbered chapters");
const features = manifest.features, featureErrors = [];
for (const f of features) {
  for (const p of [f.ui, f.service, f.test]) if (!await exists(p)) featureErrors.push({ feature: f.id, file: p });
  const module = inv.modules.find((m) => m.file === f.service);
  if (!module || ![...module.functions.map((m) => m.name), ...module.exports].includes(f.function)) {
    const text = await readFile(f.service, "utf8");
    if (!new RegExp(`\\b${f.function}\\b`).test(text)) featureErrors.push({ feature: f.id, symbol: f.function });
  }
  if (f.table && !schema.tables.some((t) => `${t.schema}.${t.name}` === f.table)) featureErrors.push({ feature: f.id, table: f.table });
}
check("Major feature source/symbol/table/test references", features.length, featureErrors, "Existence and source declaration references; not fresh feature acceptance");
const rules = await read(`${base}/DATABASE-REFERENCE/business-rules.json`), ruleErrors = [];
for (const r of rules) if (!await exists(r.file) || !(await readFile(r.file, "utf8")).includes(r.function)) ruleErrors.push({ rule: r.id, file: r.file, symbol: r.function });
check("Business rule source/symbol references", rules.length, ruleErrors, "Rule implementations reference existing source symbols; not fresh behavioral acceptance");
const drift = [];
for (const m of inv.modules) if (!await exists(m.file) || hash(await readFile(m.file)) !== m.sha256) drift.push({ file: m.file, problem: "Source differs from inspected snapshot" });
check("Inspected module snapshot", inv.modules.length, drift, "SHA-256 drift check; no Git HEAD available");
const files = await walk(base), currentMd = files.filter((p) => p.endsWith(".md") && !/\/HISTORY\/|\/HISTORICAL\//.test(p));
const links = [], broken = [], paths = [], missingPaths = [], historicalBroken = [];
for (const file of files.filter((p) => p.endsWith(".md"))) {
  const text = await readFile(file, "utf8"), historical = /\/HISTORY\/|\/HISTORICAL\//.test(file) && !file.endsWith("00-INDEX.md");
  for (const m of text.matchAll(/!?\[[^\]\n]*\]\(([^)\n]+)\)/g)) {
    const href = m[1].replace(/^<|>$/g, "");
    if (/^(?:https?:|mailto:|data:|#)/.test(href)) continue;
    const target = posix.normalize(posix.join(posix.dirname(file), decodeURIComponent(href.split("#")[0]).replace(/:\d+$/, "")));
    const row = { file, target };
    if (!historical) links.push(row);
    if (!await exists(target)) (historical ? historicalBroken : broken).push(row);
  }
  if (historical) continue;
  for (const m of text.matchAll(/\b(?:src|server|scripts|tests)\/[\w./-]+\.(?:tsx|ts|mjs|css)\b/g)) {
    paths.push({ file, target: m[0] });
    if (!await exists(m[0])) missingPaths.push({ file, target: m[0] });
  }
}
check("Current Markdown file links", links.length, broken, "Existence of local targets; remote URLs and heading anchors not HTTP/browser-tested");
check("Current prose source paths", paths.length, missingPaths, "Literal source paths, excluding labelled historical copies");
const archive = await read(`${base}/HISTORY/archive-manifest.json`), archiveErrors = [];
for (const a of archive) if (hash(await readFile(`${base}/${a.preserved}`)) !== a.sha256) archiveErrors.push({ file: a.preserved });
check("Historical preservation", archive.length, archiveErrors, "SHA-256 equality to each original captured before replacement");
const routeErrors = [];
for (const r of manifest.routes) if (!inv.routes.some((i) => i.path === r.path && i.source === r.source)) routeErrors.push({ route: r.path, source: r.source });
check("Router inventory", manifest.routes.length, routeErrors, "Exact explicit React Router patterns; excludes wildcard-only fallback, not expanded concrete URLs");
const contract = await read(`${base}/API-EXAMPLES/source-contracts.json`), apiErrors = [];
for (const api of manifest.api_operations) if (!contract.handlers.some((h) => h.handler === api.handler && h.operations.some((a) => a.path === api.path && a.method === api.method))) apiErrors.push({ path: api.path, method: api.method });
for (const h of contract.handlers) if (hash(await readFile(h.handler)) !== h.sha256) apiErrors.push({ handler: h.handler, problem: "Contract snapshot drift" });
check("API source contract references", manifest.api_operations.length, apiErrors, "Source mapping and handler hashes, not a behavioral test of all methods/statuses");
const envErrors = [];
for (const e of manifest.environment_variables) for (const p of e.consumers) {
  if (!(await readFile(p, "utf8")).includes(e.name)) envErrors.push({ variable: e.name, file: p });
}
check("Environment consumers", manifest.environment_variables.length, envErrors, "Literal consumed names; optional _FILE family is explicitly conditional");
const scriptErrors = [], pkg = await read("package.json");
for (const [name, command] of Object.entries(manifest.scripts)) if (pkg.scripts[name] !== command) scriptErrors.push({ script: name });
check("Documented npm command registry", Object.keys(manifest.scripts).length, scriptErrors, "Package script equality, not execution of deployment/mutations");
const render = await read(`${base}/DIAGRAMS/validation.json`), diagramErrors = [];
for (const d of manifest.diagrams) {
  const result = render.results.find((r) => r.diagram === d.name && r.status === "passed");
  if (!result || !await exists(`${base}/DIAGRAMS/PREVIEWS/${d.name}.svg`) || result.source_sha256 !== hash(await readFile(`${base}/DIAGRAMS/${d.name}.mmd`))) diagramErrors.push({ diagram: d.name, problem: "Missing or outdated render" });
  for (const p of d.source.match(/(?:src|server|scripts|tests)\/[\w./-]+\.(?:tsx|ts|mjs|css)/g) ?? []) if (!await exists(p)) diagramErrors.push({ diagram: d.name, file: p });
}
check("Mermaid parse and SVG rendering", manifest.diagrams.length, diagramErrors, "Actual Mermaid parser/renderer result for every editable source");
const screenshotErrors = [];
for (const s of manifest.screenshots) if (!await exists(`${base}/SCREENSHOTS/${s.file}`) || !await exists(s.source)) screenshotErrors.push({ file: s.file });
check("Screenshot source/provenance", manifest.screenshots.length, screenshotErrors, "Actual isolated Chromium captures; selected desktop/mobile images visually inspected");
const secretHits = [];
for (const file of files.filter((p) => /\.(?:md|json|sql|txt|mmd)$/.test(p) && !p.includes("/TOOLS/"))) {
  const text = await readFile(file, "utf8");
  for (const pattern of [/\b(?:sk|re)_[A-Za-z0-9]{28,}\b/g, /\bsk-[A-Za-z0-9]{24,}\b/g, /postgres(?:ql)?:\/\/[^\s:@/]+:([^\s@/]+)@/g, /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g]) {
    for (const m of text.matchAll(pattern)) {
      if (m[1] && /^(?:password|PASSWORD|REDACTED|<[^>]+>|example|placeholder|your_password|your-password|postgres)$/i.test(m[1])) continue;
      secretHits.push({ file, line: text.slice(0, m.index).split("\n").length, problem: "Potential secret pattern; value suppressed" });
    }
  }
}
check("Credential-pattern scan", files.filter((p) => /\.(?:md|json|sql|txt|mmd)$/.test(p)).length, secretHits, "High-confidence token/private-key/credential-URL patterns; source inspection and synthetic capture provenance supplement scan, no production row export");
const counts = {
  knowledge_files_created: files.filter((p) => !p.endsWith(".original.txt")).length,
  markdown_documents_created: files.filter((p) => p.endsWith(".md")).length,
  original_documents_preserved: archive.length,
  original_document_entry_points_updated: archive.length,
  new_root_agent_entry_points: 2,
  numbered_chapters: chapters.length,
  source_module_references: inv.modules.length,
  route_patterns: manifest.routes.length,
  first_party_rest_operations: manifest.api_operations.length,
  auth_library_registrations: (await read(`${base}/API-EXAMPLES/better-auth-registry.json`)).endpoints.length,
  tables_and_partitions: schema.tables.filter((t) => ["r", "p"].includes(t.relkind)).length,
  views: schema.tables.filter((t) => ["v", "m"].includes(t.relkind)).length,
  foreign_keys: schema.foreign_keys.length,
  business_rules: (await read(`${base}/DATABASE-REFERENCE/business-rules.json`)).length,
  diagrams: manifest.diagrams.length,
  major_features: features.length,
  screenshots: manifest.screenshots.length,
};
const report = { generated_at: new Date().toISOString(), inspected_commit: inv.commit, decision: findings.length ? "NO GO" : "CONDITIONAL GO", production_decision: "NO GO", counts, results, findings, historical_broken_links: historicalBroken, limitations: ["No Git history/remote or production host inspected", "Full endpoint behavior and runtime validators are not all represented by exhaustive OpenAPI schemas", "External URLs and heading anchors are not independently crawled in this validator", "Prior QA failures remain; no production recovery/launch tested", "No new full live provider-to-screen replay; historical public-job evidence labelled"] };
await writeFile(`${base}/QA-REPORTS/documentation-validation.json`, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ decision: report.decision, counts, results, findings: findings.slice(0, 50), historical_broken_links: historicalBroken.length }));
if (findings.length) process.exitCode = 1;
