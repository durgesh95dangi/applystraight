import { readFile, writeFile, mkdir, readdir, access } from "node:fs/promises";
import { posix } from "node:path";
import { createHash } from "node:crypto";
import ts from "typescript";

const base = "PROJECT_KNOWLEDGE";
const inv = JSON.parse(await readFile(`${base}/DATABASE-REFERENCE/source-inventory.json`, "utf8"));
const schema = JSON.parse(await readFile(`${base}/DATABASE-REFERENCE/schema.json`, "utf8"));
const esc = (s) => String(s ?? "—").replaceAll("|", "\\|").replaceAll("\n", " ").replaceAll("<", "&lt;");
const link = (p, from = "") => `[${p}](${posix.relative(posix.join(base, from), p)})`;
const put = async (name, value) => { await mkdir(posix.dirname(`${base}/${name}`), { recursive: true }); await writeFile(`${base}/${name}`, value); };
const module = (file) => inv.modules.find((m) => m.file === file);
const features = [
  ["AUTH-001", "Registration, verification and password/session flows", "/signup; /login; /auth/callback", "src/App.tsx", "server/auth.ts", "createApi", "directapply_auth.user", "tests/auth.spec.ts"],
  ["AUTH-002", "Live administrator authorization and role protection", "/admin/login", "src/admin/AdminLogin.tsx", "server/authorization.ts", "createAuthorization", "directapply_auth.session", "tests/admin.spec.ts"],
  ["ADM-001", "Administrator navigation and dashboard", "/admin/dashboard", "src/admin/AdminApp.tsx", "server/companies.ts", "createCompanyServices", "public.companies", "tests/admin-foundation.spec.ts"],
  ["CMP-001", "Company creation, editing, filters and versioning", "/admin/companies", "src/admin/companies/CompanyList.tsx", "server/companies/repository.ts", "createCompanyRepository", "public.companies", "tests/companies.spec.ts"],
  ["ATS-001", "Provider detection, board setup and connection testing", "/admin/integrations", "src/admin/ats/BoardWorkspace.tsx", "server/ats/service.ts", "createBoardServices", "public.company_boards", "tests/ats.spec.ts"],
  ["ATS-002", "Greenhouse extraction", "/admin/integrations", "src/admin/ats/ExtractionDialog.tsx", "server/ats/extraction/engine.ts", "extractJobs", "public.company_boards", "tests/extraction.spec.ts"],
  ["ATS-003", "Lever Global/EU and Ashby adapters", "/admin/integrations", "src/admin/ats/ExtractionDialog.tsx", "server/ats/extraction/lever.ts", "lever", "public.company_boards", "tests/providers.spec.ts"],
  ["NRM-001", "Deterministic normalization and versioned rules", "/admin/normalization", "src/admin/normalization/NormalizationPage.tsx", "server/normalization/engine.ts", "Normalizer", "public.normalization_rules", "tests/normalization-integration.spec.ts"],
  ["JOB-001", "Transactional storage and stable-source deduplication", "/admin/jobs", "src/admin/jobs/StoredJobs.tsx", "server/jobs/repository.ts", "createJobRepository", "public.jobs", "tests/ingestion.spec.ts"],
  ["JOB-002", "Manual jobs, publication, overrides and closure", "/admin/jobs/:id", "src/admin/jobs/JobDetails.tsx", "server/jobs/management.ts", "createJobManagement", "public.job_overrides", "tests/job-management.spec.ts"],
  ["JOB-003", "Duplicate candidates and reversible suppression", "/admin/jobs/duplicates", "src/admin/jobs/DuplicateReview.tsx", "server/jobs/duplicate-management.ts", "createDuplicateManagement", "public.job_duplicate_candidates", "tests/job-management.spec.ts"],
  ["SYN-001", "Company daily schedules and Sync Now", "/admin/sync", "src/admin/SynchronizationPage.tsx", "server/sync/company-schedules.ts", "createCompanyScheduleRepository", "public.company_sync_schedules", "tests/synchronization.spec.ts"],
  ["SYN-002", "Durable queue, fenced attempts and worker recovery", "/admin/sync", "src/admin/SynchronizationPage.tsx", "server/sync/worker.ts", "createSyncWorker", "public.sync_runs", "scripts/verify-sync.mjs"],
  ["OPS-001", "CSV company import, mapping, confirmation and retries", "/admin/companies/import", "src/admin/imports/CompanyImportPage.tsx", "server/imports/repository.ts", "createImportRepository", "public.company_import_batches", "tests/admin-completion.spec.ts"],
  ["OPS-002", "Monitoring, in-app alerts, users and audit", "/admin/monitoring", "src/admin/AdministrationPages.tsx", "server/monitoring/repository.ts", "createMonitoringRepository", "public.operational_alerts", "tests/admin-completion.spec.ts"],
  ["INT-001", "Role taxonomy, skills, classification and protected corrections", "/admin/intelligence", "src/admin/intelligence/IntelligencePage.tsx", "server/intelligence/engine.ts", "classify", "public.job_classifications", "tests/intelligence.spec.ts"],
  ["CUS-001", "Customer onboarding, preferences and profile", "/onboarding; /profile", "src/customer/OnboardingPage.tsx", "server/customer/repository.ts", "createCustomerRepository", "public.customer_profiles", "tests/customer.spec.ts"],
  ["SRC-001", "Guest search, filters, suggestions and recent jobs", "/explore", "src/customer/ExplorePage.tsx", "server/customer/search.ts", "searchPublicJobs", "public.job_effective_values", "tests/customer-discovery.spec.ts"],
  ["MAT-001", "Deterministic personalized recommendations", "/home", "src/customer/CustomerHomePage.tsx", "server/customer/matching.ts", "getPersonalizedRecommendations", "public.customer_job_preferences", "tests/customer-discovery.spec.ts"],
  ["CUS-002", "Public job detail and employer application links", "/jobs/:slug", "src/customer/JobDetailPage.tsx", "server/customer/job-detail.ts", "getPublicJobDetail", "public.job_application_clicks", "tests/customer-completion.spec.ts"],
  ["CUS-003", "Company directory and company profiles", "/companies; /companies/:slug", "src/customer/CompaniesPages.tsx", "server/customer/companies-directory.ts", "listPublicCompanies", "public.companies", "tests/customer-completion.spec.ts"],
  ["CUS-004", "Customer reports and administrator review", "/admin/jobs/reports", "src/admin/jobs/JobReports.tsx", "server/jobs/management-reports.ts", "createJobReportsAdmin", "public.job_reports", "tests/customer-completion.spec.ts"],
  ["SEO-001", "Server-rendered job/company metadata, canonical URLs and sitemap", "/jobs/:slug; /sitemap.xml", "src/customer/JobDetailPage.tsx", "server/customer/seo.ts", "renderPublicSeoHtmlResponse", "public.jobs", "tests/customer-completion.spec.ts"],
  ["DS-001", "Shared theme and accessible locally owned UI", "/design-system", "src/DesignSystem.tsx", "scripts/check-design-tokens.mjs", "auditStylesheet", null, "tests/design-system.spec.ts"],
];
// The mapping is validated below. A symbol can be an exported object/class or factory.
for (const row of features) {
  for (const p of [row[3], row[4], row[7]]) await access(p);
  const source = await readFile(row[4], "utf8");
  if (!new RegExp(`\\b${row[5]}\\b`).test(source)) throw new Error(`Missing feature symbol ${row[4]}:${row[5]}`);
}
await put("DATABASE-REFERENCE/features.json", JSON.stringify(features.map(([id, description, route, ui, service, functionName, table, test]) => ({ id, description, route, ui, service, function: functionName, table, test, status: "Implemented; current verification is suite-specific, see QA results" })), null, 2));

const apis = [];
function add(methods, path, handler, purpose, body = "No request body", response = "Handler's Response.json result", options = {}) {
  for (const method of methods.split(",")) apis.push({ method, path, handler, purpose, body, response, authorization: path.startsWith("/api/admin") ? "Verified live administrator" : path.startsWith("/api/customer") && path !== "/api/customer/session" ? "Verified live authenticated user; repository enforces ownership" : "Public; endpoint-specific protections", ...options });
}
add("GET", "/api/admin/session", "server/auth.ts", "Inspect current administrator identity");
add("GET", "/api/profile", "server/auth.ts", "Legacy authenticated profile projection", "None", "{id,created_at} or 404", { authorization: "Verified live authenticated user" });
add("GET", "/api/admin/dashboard", "server/companies.ts", "Aggregate current database counts");
add("GET,POST", "/api/admin/companies", "server/companies.ts", "List/create companies", "POST: validateCompany input and optional sync_schedule", "GET paginated list; POST company (201)");
add("GET,PATCH", "/api/admin/companies/{id}", "server/companies.ts", "Inspect/update a company", "PATCH: validated fields with expected_version");
add("GET,PATCH,POST", "/api/admin/companies/{id}/sync", "server/sync/service.ts", "Company schedule/read/update or enqueue all eligible boards", "PATCH schedule; POST company Sync Now body");
add("GET,POST", "/api/admin/boards", "server/ats/service.ts", "List/create ATS boards", "POST: validated board config plus connection receipt where required");
add("GET,PATCH", "/api/admin/boards/{id}", "server/ats/service.ts", "Inspect/update board config", "PATCH validated fields/version");
add("POST", "/api/admin/ats/test", "server/ats/service.ts", "Preview candidate ATS connection", "Provider/identifier/region candidate input");
for (const action of ["test", "extract"]) add("POST", `/api/admin/boards/{id}/${action}`, "server/ats/service.ts", `Board ${action}`, "Current expected_version; extract accepts only that field");
add("GET", "/api/admin/boards/{id}/sync", "server/sync/service.ts", "Board sync summary; mutation must use company endpoint");
add("POST", "/api/admin/boards/{id}/import", "server/jobs/service.ts", "Fetch/normalize/store actual board jobs", "{expected_version:number}");
add("POST", "/api/admin/ingestion/previews/{id}", "server/jobs/service.ts", "Import private normalized preview", "{expected_normalization_version:number}");
add("GET", "/api/admin/ingestions", "server/jobs/service.ts", "List permanent ingestion runs");
add("GET", "/api/admin/ingestions/{id}", "server/jobs/service.ts", "Inspect ingestion run and outcomes");
add("GET,POST", "/api/admin/jobs", "server/jobs/management-service.ts", "List jobs/create manual record", "POST: company_id,input,selections,visibility_status,internal_notes; management-validation.ts");
add("GET,PATCH", "/api/admin/jobs/{id}", "server/jobs/management-service.ts", "Effective job detail/manual edit", "PATCH manual fields plus expected_version");
for (const child of ["source", "activity", "overrides"]) add("GET", `/api/admin/jobs/{id}/${child}`, "server/jobs/management-service.ts", `Inspect ${child}; source is administrator-private`);
for (const name of ["statistics", "duplicates", "reports"]) add("GET", `/api/admin/jobs/${name}`, "server/jobs/management-service.ts", `Job ${name}`);
for (const name of ["normalize", "bulk"]) add("POST", `/api/admin/jobs/${name}`, "server/jobs/management-service.ts", `Manual ${name}`, name === "bulk" ? "{jobs:[{id,expected_version}],action,reason}; 1–50 unique records" : "Manual normalization input");
add("POST", "/api/admin/jobs/{id}/actions", "server/jobs/management-service.ts", "Publish/unpublish/hide/restore/close/reopen/re-normalize", "{expected_version,action,reason}");
add("POST", "/api/admin/jobs/{id}/overrides", "server/jobs/management-service.ts", "Save typed effective overrides", "management-validation.ts override input");
add("POST", "/api/admin/jobs/{id}/overrides/{overrideId}", "server/jobs/management-service.ts", "Resolve/remove protected override", "Versioned decision and reason");
add("POST", "/api/admin/jobs/{id}/reviews/{issueId}", "server/jobs/management-service.ts", "Review job quality issue", "Versioned review decision");
add("POST", "/api/admin/jobs/duplicates/{id}", "server/jobs/management-service.ts", "Confirm/reject/restore duplicate decision", "duplicate-management.ts decision schema");
add("POST", "/api/admin/jobs/reports/{id}/actions", "server/jobs/management-service.ts", "Review customer report", "management-reports.ts action/reason/version schema");
add("GET", "/api/admin/normalization/configuration", "server/normalization/service.ts", "Get versioned taxonomy and normalization rules");
add("GET", "/api/admin/normalization/versions/{version}", "server/normalization/service.ts", "Get historical rule version");
for (const kind of ["categories", "roles", "rules"]) {
  add("POST", `/api/admin/normalization/${kind}`, "server/normalization/service.ts", `Create normalization ${kind}`, "Versioned rules.ts record validator");
  add("PATCH", `/api/admin/normalization/${kind}/{id}`, "server/normalization/service.ts", `Edit normalization ${kind}`, "Versioned record validator");
}
for (const child of ["rules/test", "playground", "extractions/{id}"]) add("POST", `/api/admin/normalization/${child}`, "server/normalization/service.ts", "Preview rule/playground/extraction normalization", "Validated test input; private preview ownership");
add("GET", "/api/admin/sync", "server/sync/service.ts", "Queue/history overview");
add("POST", "/api/admin/sync/providers/{provider}/run", "server/sync/service.ts", "Queue all enabled, connected boards for an ATS provider at active companies", "No body; provider is a supported ATS path value", "{boards,companies,events} (202); 409 when no eligible boards exist");
add("GET", "/api/admin/sync/{id}", "server/sync/service.ts", "Run detail and observations");
for (const action of ["cancel", "retry", "approve", "priority"]) add("POST", `/api/admin/sync/{id}/${action}`, "server/sync/service.ts", `Queue ${action}`, action === "priority" ? "{priority:number}" : "{reason:string}");
add("GET,POST", "/api/admin/company-imports", "server/admin/service.ts", "History/upload CSV", "POST: raw CSV bytes, Content-Type and URL-encoded X-Filename; configurable byte bound", "POST {id} (201); GET history");
add("GET", "/api/admin/company-imports/template", "server/admin/service.ts", "CSV template", "None", "CSV download");
add("GET", "/api/admin/company-imports/{id}", "server/admin/service.ts", "Batch rows and validation results");
add("GET", "/api/admin/company-imports/{id}/export", "server/admin/service.ts", "Export batch results", "None", "CSV download");
for (const action of ["validate", "confirm", "exclude", "cancel", "retry", "retry-connections"]) add("POST", `/api/admin/company-imports/{id}/${action}`, "server/admin/service.ts", `CSV batch ${action}`, action === "validate" ? "{mapping}" : action === "confirm" ? "{preferences,version}" : action === "exclude" ? "{row_ids,excluded}" : "{}");
add("POST", "/api/admin/companies/bulk", "server/admin/service.ts", "Bulk company action", "Validated batch operation");
for (const path of ["monitoring", "monitoring/alerts", "users", "audit-logs"]) add("GET", "/api/admin/" + path, "server/admin/service.ts", `Inspect ${path}`);
add("POST", "/api/admin/monitoring/refresh", "server/admin/service.ts", "Queue/refresh monitoring snapshot", "{}");
add("POST", "/api/admin/monitoring/alerts/{id}", "server/admin/service.ts", "Acknowledge/resolve in-app operational alert", "Action/reason; see recordInput");
add("GET", "/api/admin/users/{id}", "server/admin/service.ts", "Inspect authorized account detail");
add("POST", "/api/admin/users/{id}/actions", "server/admin/service.ts", "Versioned user management action", "Validated action/reason; protects final usable administrator");
add("GET,PATCH", "/api/admin/settings", "server/admin/service.ts", "Read/update administrator settings", "PATCH: src/shared/admin.ts adminInput; version required");
for (const kind of ["companies", "boards", "synchronization", "quality"]) add("GET", `/api/admin/exports/${kind}`, "server/admin/service.ts", `Export ${kind}`, "None", "Sanitized CSV");
const kinds = ["categories", "families", "roles", "aliases", "relationships", "skill_categories", "skills", "skill_aliases", "role_skills", "rules"];
for (const kind of kinds) {
  add("GET,POST", `/api/admin/intelligence/${kind}`, "server/intelligence/service.ts", `List/create ${kind}`, "POST intelligenceFields[kind] with expected_version");
  add("GET,PATCH,DELETE", `/api/admin/intelligence/${kind}/{id}`, "server/intelligence/service.ts", `Inspect/edit/remove ${kind}`, "PATCH/DELETE expected_version and allowed fields");
  for (const action of ["export", "template"]) add("GET", `/api/admin/intelligence/${action}/${kind}`, "server/intelligence/service.ts", `CSV ${action} ${kind}`, "None", "CSV download");
  add("POST", `/api/admin/intelligence/import/${kind}`, "server/intelligence/service.ts", `CSV preview/confirm ${kind}`, "{csv,preview:boolean,expected_version}");
}
for (const kind of ["roles", "skills"]) add("POST", `/api/admin/intelligence/${kind}/{id}/merge`, "server/intelligence/service.ts", "Merge stable identities and move associations", "{target_id,expected_version}");
for (const path of ["", "/overview", "/configuration", "/review", "/batches", "/activity", "/job/{id}", "/matching"]) add("GET", "/api/admin/intelligence" + path, "server/intelligence/service.ts", "Classification configuration, monitoring or review read");
for (const action of ["test", "matching-preview", "impact", "backfill", "reprocess", "override", "approve", "release-override"]) add("POST", `/api/admin/intelligence/${action}`, "server/intelligence/service.ts", `Classification ${action}`, "classificationInput/intelligenceFields or operation-specific validated body");
for (const action of ["settings", "matching"]) add("PATCH", `/api/admin/intelligence/${action}`, "server/intelligence/service.ts", "Versioned classification/matching configuration", "{configuration|weights,expected_version}");
for (const p of ["jobs", "jobs/recent", "jobs/suggestions", "jobs/filters", "jobs/{slug}", "companies", "companies/{slug}", "companies/{slug}/jobs"]) add("GET", "/api/" + p, "server/customer/public-service.ts", `Public ${p}`, "None", "Typed public projection; closed job detail can return 410");
add("POST", "/api/jobs/{id}/apply-click", "server/customer/public-service.ts", "Record outbound click, not a completed application", "Validated source context");
add("POST", "/api/jobs/{id}/report", "server/customer/public-service.ts", "Submit controlled listing report", "Validated reason/description; bounded guest/user reporting");
add("GET", "/api/customer/session", "server/customer/service.ts", "Guest-safe session state", "None", "{authenticated:false} for guests; safe state for valid accounts");
add("GET,PATCH", "/api/customer/profile", "server/customer/service.ts", "Own profile/full state", "PATCH validateProfileUpdate");
add("GET,PUT", "/api/customer/preferences", "server/customer/service.ts", "Own preference state", "PUT validatePreferencesUpdate");
add("GET,PATCH", "/api/customer/onboarding", "server/customer/service.ts", "Resume/save own onboarding", "PATCH validatePreferencesUpdate with progress");
add("POST", "/api/customer/onboarding/complete", "server/customer/service.ts", "Complete validated preferences", "Optional validated preferences body");
for (const p of ["jobs/recommended", "taxonomy/roles", "taxonomy/locations", "account"]) add("GET", "/api/customer/" + p, "server/customer/service.ts", `Own ${p}`);
// Better Auth's installed registry is generated separately; this list covers explicit first-party dispatch.
for (const api of apis) {
  const m = module(api.handler);
  api.success_statuses = [200];
  if (api.method === "POST") {
    if (["/api/admin/companies", "/api/admin/boards", "/api/admin/company-imports", "/api/jobs/{id}/report"].includes(api.path)) api.success_statuses = [201];
    if (api.path === "/api/admin/jobs") api.success_statuses = [200, 201];
    if (api.path === "/api/jobs/{id}/apply-click" || api.path === "/api/admin/companies/{id}/sync" || api.path === "/api/admin/sync/providers/{provider}/run" || /^\/api\/admin\/company-imports\/\{id\}\//.test(api.path)) api.success_statuses = [202];
  }
  if (api.path === "/api/jobs/{slug}") api.success_statuses = [200, 410];
  api.validation = m.validation_functions;
  api.query_parameters = m.query_parameters;
  api.database_references = m.tables;
  api.error_codes = m.error_codes;
  api.frontend_callers = inv.modules.filter((source) => source.file.startsWith("src/") && source.api_references.some((ref) => api.path.startsWith(ref) || ref.startsWith(api.path.split("{")[0]))).map((source) => source.file);
  api.tests = inv.modules.filter((source) => source.file.startsWith("tests/") && source.api_references.some((ref) => api.path.startsWith(ref) || ref.startsWith(api.path.split("{")[0]))).map((source) => source.file);
  api.cache = "No-store/Vary Cookie at shared API boundary; public discovery has bounded process-local caching";
  api.verification = "Source-inspected; fresh end-to-end coverage is not asserted per endpoint";
}
await put("API-EXAMPLES/endpoints.json", JSON.stringify(apis, null, 2));
const spec = { openapi: "3.1.0", info: { title: "DirectApply implemented REST catalog", version: "repository-snapshot", description: "Source-inspected operations. JSON body schemas intentionally point to executable TypeScript validators; no invented field-level validation. Better Auth registry is a separate installed-library catalog." }, servers: [{ url: "http://127.0.0.1:5173", description: "Development only; hosted origin unverified" }], paths: {}, components: { securitySchemes: { sessionCookie: { type: "apiKey", in: "cookie", name: "better-auth.session_token", description: "HTTPS uses Better Auth's secure-cookie prefix. Do not hardcode the development cookie name in clients." } } } };
for (const api of apis) {
  spec.paths[api.path] ??= {};
  spec.paths[api.path][api.method.toLowerCase()] = { summary: api.purpose, description: `${api.body}. Authorization: ${api.authorization}. See ${api.handler}; executable validators and return statements are authoritative.`, "x-source-file": api.handler, "x-source-validation": api.validation, parameters: [...api.path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({ name, in: "path", required: true, schema: { type: "string" } })), ...(api.path.includes("/admin/") || api.path.includes("/customer/") && api.path !== "/api/customer/session" ? { security: [{ sessionCookie: [] }] } : {}), responses: { "200": { description: api.response }, "400": { description: "Invalid input if handler rejects validation" }, "401": { description: "Authentication required where protected" }, "403": { description: "Role/origin/ownership denied" }, "404": { description: "Missing or inaccessible record" }, "409": { description: "Version/state conflict where applicable" }, "429": { description: "Configured rate limit where applicable" } } };
}
for (const api of apis) {
  const operation = spec.paths[api.path][api.method.toLowerCase()];
  delete operation.responses["200"];
  for (const status of api.success_statuses) operation.responses[String(status)] = { description: status === 410 ? "Closed job detail projection; unavailable for application" : api.response };
  operation.responses["405"] = { description: "Unsupported method where dispatch enforces it" };
  operation["x-source-contracts"] = "source-contracts.json";
}
await put("API-EXAMPLES/openapi.json", JSON.stringify(spec, null, 2));

let code = "# Actual codebase map\n\nGenerated from the repository source, excluding dependencies, built output, private environments, raw QA artifacts and the knowledge base itself. Static dependencies and SQL references are navigation aids, not complete runtime call graphs.\n\n## Where to modify a feature\n\n| ID | Feature | UI | Service / symbol | Database | Test |\n| --- | --- | --- | --- | --- | --- |\n";
for (const f of features) code += `| ${f[0]} | ${esc(f[1])} | ${link(f[3])} | ${link(f[4])} · ${f[5]} | ${f[6] ?? "None"} | ${link(f[7])} |\n`;
code += "\n## Repository tree\n\n```text\n" + inv.files.join("\n") + "\n```\n\n## Source module reference\n\nEach entry includes exact signatures, exports, direct imports, callers and literal database/API references. Arrow functions are included; SQL function bodies live in the database reference. For dynamic queries, follow the actual source rather than treating a literal inventory as exhaustive.\n\n";
for (const m of inv.modules) {
  const slug = m.file.replaceAll("/", "--") + ".md";
  code += `- [${m.file}](CODEBASE/${slug})\n`;
  const purpose = features.filter((f) => f[3] === m.file || f[4] === m.file).map((f) => f[1]).join("; ") || (m.file.startsWith("tests/") ? "Executable regression specification or fixture" : m.file.startsWith("scripts/") ? "Operator, development or verification entry point; read side effects before execution" : m.file.startsWith("src/components/ui/") ? "Locally owned shared UI primitive" : "Implementation module in " + posix.dirname(m.file));
  let text = `# ${m.file}\n\n${purpose}.\n\nSource: ${link(m.file, "CODEBASE")}. Snapshot SHA-256: \`${m.sha256}\`.\n\n## Exports\n\n${m.exports.map((name) => "- `" + name + "`").join("\n") || "No named exports; inspect default export/top-level entry point."}\n\n## Functions and contracts\n\nInputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.\n\n| Function | Line | Signature |\n| --- | --- | --- |\n`;
  for (const f of m.functions) text += `| ${esc(f.name)} | ${f.line} | \`${esc(f.signature).replaceAll("`", "'")}\` |\n`;
  text += "\n## Direct dependencies\n\n" + m.imports.map((d) => "- " + (d.target && inv.files.includes(d.target) ? link(d.target, "CODEBASE") : "`" + d.module + "`")).join("\n");
  text += "\n\n## Importing modules\n\n" + (m.called_by.map((p) => "- " + link(p, "CODEBASE")).join("\n") || "No static importer found; may be an entry point, test or dynamically loaded module.");
  text += "\n\n## Literal SQL and API references\n\n" + m.tables.map((p) => "- `" + p + "`").join("\n") + "\n\n" + m.api_references.map((p) => "- `" + p + "`").join("\n");
  text += "\n\n## Validation and errors\n\n" + m.validation_functions.map((p) => "`" + p + "`").join(", ") + "\n\nError identifiers: " + (m.error_codes.join(", ") || "See delegated service/error types; no literal codes discovered.") + "\n";
  await put("CODEBASE/" + slug, text);
}
await put("04-CODEBASE-MAP.md", code);

let db = `# Actual PostgreSQL schema\n\nIntrospected from PostgreSQL ${schema.version} after the actual migration runner created a disposable database on ${schema.generated_at}. No application rows, accounts, passwords or payload data were exported. This is the current migration result, not a hosted-production inspection.\n\n${schema.tables.filter((t) => ["r", "p"].includes(t.relkind)).length} tables/partitions and ${schema.tables.filter((t) => ["v", "m"].includes(t.relkind)).length} view; ${schema.foreign_keys.length} foreign keys. Queue partitions are generated and date-dependent. There are ${schema.migrations.length} recorded migration versions; compare the runner's list with recorded versions rather than assuming one history row per file.\n\n[Complete ER diagram](DIAGRAMS/10-DATABASE-ER-DIAGRAM.mmd) · [Machine-readable schema](DATABASE-REFERENCE/schema.json).\n\n## Data ownership\n\nSource inputs and raw payloads remain private. Normalized columns and location/salary relations describe source interpretation. Active typed overrides produce effective records and indexed public projections. Customer preferences and saved jobs are ownership-restricted. Better Auth tables are not a separate Supabase Auth identity system.\n\nA customer profile has a unique user relationship; it is not the illustrative one-user-to-many-profiles assumption. Saved jobs join users to stable jobs. Exact cardinalities follow unique/foreign-key constraints below.\n\n| Object | Kind | RLS | Columns | Reference |\n| --- | --- | --- | --- | --- |\n`;
const allSql = await Promise.all(inv.files.filter((f) => f.startsWith("database/migrations/") && f.endsWith(".sql")).map(async (file) => ({ file, text: await readFile(file, "utf8") })));
const erId = (t) => (t.schema + "_" + t.name).replace(/[^\w]/g, "_");
let er = "erDiagram\n";
for (const t of schema.tables) {
  const full = t.schema + "." + t.name, filename = full + ".md";
  db += `| ${full} | ${t.relkind === "v" ? "view" : t.relkind === "p" ? "partitioned table" : "table"} | ${t.row_security} | ${t.columns.length} | [Details](DATABASE-REFERENCE/${filename}) |\n`;
  const migrations = allSql.filter((sql) => sql.text.includes(t.name)).map((sql) => sql.file);
  const readers = inv.modules.filter((m) => m.tables.includes(full)).map((m) => m.file);
  let text = `# ${full}\n\n${t.comment ?? "Application " + (t.relkind === "v" ? "view" : "table") + " in the " + t.schema + " schema"}. Exact constraints and triggers below define integrity and deletion behavior.\n\nRLS: **${t.row_security}**. Source objects were obtained from an isolated migrated database. No rows are included.\n\n## Columns\n\n| Name | Type | Nullable | Default |\n| --- | --- | --- | --- |\n`;
  for (const c of t.columns) text += `| ${c.name} | ${esc(c.type)} | ${c.nullable} | ${esc(c.default_value)} |\n`;
  for (const [heading, values] of [["Constraints and deletion behavior", t.constraints], ["Indexes", t.indexes], ["Write guards / triggers", t.triggers]]) text += `\n## ${heading}\n\n` + (values.length ? values.map((v) => "```sql\n" + v.definition + ";\n```").join("\n\n") : "None on this object.") + "\n";
  text += "\n## Policies\n\n```json\n" + JSON.stringify(t.policies, null, 2) + "\n```\n";
  if (t.view_definition) text += "\n## View definition\n\n```sql\n" + t.view_definition + "\n```\n";
  text += "\n## Migration references\n\n" + (migrations.map((p) => "- " + link(p, "DATABASE-REFERENCE")).join("\n") || "pg-boss construction plans in scripts/migrate.mjs create queue internals.") + "\n\n## Referencing modules\n\n" + (readers.map((p) => "- " + link(p, "DATABASE-REFERENCE")).join("\n") || "Managed through database functions, Better Auth, pg-boss or generated SQL; inspect function definitions.") + "\n\n## Retention\n\nNo undocumented automatic deletion is assumed. Active jobs, user relationships and audit history are not disposable cache. Operational queue/preview cleanup follows [worker rules](../17-WORKERS-SYNCHRONIZATION.md); verify configured retention before running cleanup.\n";
  await put("DATABASE-REFERENCE/" + filename, text);
  if (t.relkind !== "v") {
    er += `  ${erId(t)} {\n`;
    for (const c of t.columns) {
      let key = t.constraints.some((k) => k.type === "p" && k.definition.includes('"' + c.name + '"') || k.type === "p" && new RegExp("\\b" + c.name + "\\b").test(k.definition)) ? " PK" : schema.foreign_keys.some((fk) => fk.source_schema === t.schema && fk.source_table === t.name && fk.source_columns.includes(c.name)) ? " FK" : "";
      er += `    ${c.type.replace(/[^\w]/g, "_")} ${c.name.replace(/[^\w]/g, "_")}${key}\n`;
    }
    er += "  }\n";
  }
}
for (const fk of schema.foreign_keys) {
  const source = schema.tables.find((t) => t.schema === fk.source_schema && t.name === fk.source_table);
  const unique = source.constraints.some((c) => ["p", "u"].includes(c.type) && fk.source_columns.every((col) => c.definition.includes(col)) && (c.definition.match(/,/g)?.length ?? 0) === fk.source_columns.length - 1);
  const optional = fk.source_columns.some((name) => source.columns.find((c) => c.name === name)?.nullable);
  er += `  ${erId({schema:fk.target_schema,name:fk.target_table})} ${optional ? "o|" : "||"}--${unique ? "o|" : "o{"} ${erId(source)} : "${fk.source_columns.join(", ")}"\n`;
}
await put("DIAGRAMS/10-DATABASE-ER-DIAGRAM.mmd", er);
db += "\n## Database functions\n\n[Executable definitions](DATABASE-REFERENCE/functions.sql) include trigger guards, queue helpers, eligibility and metrics. Do not edit the snapshot instead of migrations.\n\n## Migrations and roles\n\n```json\n" + JSON.stringify({ migrations: schema.migrations, extensions: schema.extensions, roles: schema.roles }, null, 2) + "\n```\n\nOwner credentials are for trusted migration operations. Production web and worker connections need dedicated logins granted their corresponding group; no role in the role list above is a public default credential.\n";
await put("07-DATABASE-SCHEMA.md", db);
await put("DATABASE-REFERENCE/functions.sql", "-- Sanitized executable function definitions from an isolated migrated database. No rows or secrets.\n\n" + schema.functions.map((f) => f.definition + ";").join("\n\n"));

let apiDoc = "# Internal API reference\n\nThere are no Next.js server actions. Request dispatch is explicit in server/auth.ts and domain service factories. This catalog expands the actual parameterized route families; it does not create extra routes. Better Auth's installed endpoints are indexed separately.\n\n[OpenAPI](API-EXAMPLES/openapi.json) · [Operation records](API-EXAMPLES/endpoints.json) · [Source condition inventory](DATABASE-REFERENCE/source-inventory.json).\n\n## Shared contract\n\nAdministrator APIs require a current verified administrator session; mutating calls require exact Origin. Private customer APIs require a current verified account and ownership-scoped repository operations. Guest session inspection is intentionally public. HTTPS cookie attributes and actual paths come from Better Auth. Send Content-Type application/json except the raw CSV upload. Responses vary by operation; do not treat the OpenAPI's descriptive schemas as a substitute for executable validators.\n\nValidation, query keys, error codes, frontend callers, tests and literal SQL references are included in each operation's JSON record. Keys collected at service scope can apply only to a subset of its endpoints. Version conflicts commonly return 409; authorization uses 401/403; unknown routes 404; bounds/rate failures use handler-specific codes. Pagination differs: company/admin tables use page/page_size; classification uses page/25; recommendations use opaque cursor/limit.\n\n## Operations\n\n| Method | Path | Purpose | Handler | Input / result |\n| --- | --- | --- | --- | --- |\n";
for (const a of apis) apiDoc += `| ${a.method} | \`${a.path}\` | ${a.purpose} | ${link(a.handler)} | ${esc(a.body)} → ${esc(a.response)} |\n`;
apiDoc += "\n## Auth library and unsupported calls\n\nBuilt-in Better Auth endpoints live under /api/auth. The installed Admin plugin registers endpoints, but both shared dispatch and the before hook deliberately block its administrator account operations. Registration cannot choose a role. Operator role assignment uses scripts/admin-role.mjs; application user administration uses /api/admin/users instead. A registered library endpoint can therefore be intentionally forbidden or unavailable without its required configuration.\n\nThe endpoint registry snapshot and limitations are in [auth registry](API-EXAMPLES/better-auth-registry.json). Server actions: **none**.\n";
await put("08-INTERNAL-API-REFERENCE.md", apiDoc);

let envDoc = "# Environment configuration\n\nOnly names and safe descriptions are recorded. Real values and local key files must remain private. Never expose DATABASE_URL, SYNC_DATABASE_URL, BETTER_AUTH_SECRET or RESEND_API_KEY through VITE variables.\n\nThe default development command creates a persistent private PostgreSQL cluster and local mailbox without reading hosted credentials. Migration/operator commands explicitly load .env via Node's --env-file-if-exists. Node production adapter configuration is partial/unverified; see project status. Sync concurrency, timeouts, retention and schedules are chiefly database configuration, not undocumented environment switches.\n\n| Name | Scope / sensitivity | Consumers |\n| --- | --- | --- |\n";
for (const e of inv.environment) envDoc += `| ${e.name} | ${/PASSWORD|SECRET|KEY|DATABASE_URL/.test(e.name) ? "Sensitive; private runtime/operator setting" : /TEST|QA|INBOX|SYNC_TEST/.test(e.name) ? "Development/QA/operator; never assume production" : ["ASSETS", "DEV"].includes(e.name) ? "Runtime/build binding, not a conventional dotenv secret" : "Runtime/build setting; inspect consumer defaults"} | ${e.consumers.map((p) => link(p)).join(", ")} |\n`;
envDoc += "\n## Required hosted web values\n\n- BETTER_AUTH_URL: canonical HTTPS origin, e.g. https://jobs.example.test.\n- BETTER_AUTH_SECRET: cryptographically random secret, at least 32 characters; no real value here.\n- DATABASE_URL: dedicated web login, PostgreSQL TLS configuration required across untrusted networks.\n- RESEND_API_KEY and EMAIL_FROM: private email key and verified sender.\n- ASSETS: Cloudflare binding configured by wrangler.jsonc; not a string API key.\n\nSYNC_DATABASE_URL is required for independent worker/scheduler and health commands. The existing Node runtime's environmentValue helper optionally reads NAME_FILE for its required secrets; these are conditional file-secret names, not Cloudflare bindings. Its default HOST is loopback, PORT 3000, WEB_DB_POOL_MAX 10, WEB_MAX_BODY_BYTES 8388608 and WEB_SHUTDOWN_SECONDS 30; TRUST_PROXY_HOST is optional and must name a private proxy. These new adapter values have not passed all runtime smoke checks.\n\n## Isolated QA\n\nDIRECTAPPLY_TEST_APP_PORT / DB_PORT / MAIL_PORT default to 5174 / 55434 / 8026; the Step 16 runner selects 5196 / 55456 / 8048. DIRECTAPPLY_QA_APP_PORT / DB_PORT / MAIL_PORT control live-QA ports. These dynamic names are validated by qaPort in scripts/dev.mjs; they must not point destructive tests at production.\n\n[Template](../.env.example) is operational and stays at the repository root. Changing an environment name requires updating its consumer, template where applicable, manifest and this document together.\n";
await put("20-ENVIRONMENT-CONFIGURATION.md", envDoc);
await put("DATABASE-REFERENCE/reference-summary.json", JSON.stringify({ generated_at: new Date().toISOString(), features: features.length, explicit_router_patterns: inv.routes.length, rest_method_path_operations: apis.length, tables: schema.tables.filter((t) => ["r", "p"].includes(t.relkind)).length, views: schema.tables.filter((t) => ["v", "m"].includes(t.relkind)).length }, null, 2));
console.log(JSON.stringify({ features: features.length, api_operations: apis.length, source_modules: inv.modules.length, schema_objects: schema.tables.length }));
