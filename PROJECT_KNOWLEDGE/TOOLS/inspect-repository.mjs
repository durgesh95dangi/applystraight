import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, join, posix } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import ts from "typescript";

const root = process.cwd();
const output = resolve(root, "PROJECT_KNOWLEDGE/DATABASE-REFERENCE");
await mkdir(output, { recursive: true });
const excluded = new Set(["node_modules", ".git", "dist", ".wrangler", ".local-checks", ".firecrawl", "test-results", "playwright-report", "PROJECT_KNOWLEDGE", "qa"]);
const files = [];
async function walk(dir = "") {
  for (const item of await readdir(resolve(root, dir), { withFileTypes: true })) {
    if (excluded.has(item.name) || item.name.startsWith(".env") || item.name.startsWith(".dev.vars")) continue;
    const file = (dir ? dir + "/" : "") + item.name;
    if (item.isDirectory()) await walk(file);
    else files.push(file);
  }
}
await walk();
const modules = [], routes = [], environment = new Map(), dependencies = [];
function line(tree, node) { return tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1; }
for (const file of files.filter((name) => /\.(?:tsx?|mjs)$/.test(name))) {
  const source = await readFile(file, "utf8");
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith("tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const record = { file, sha256: createHash("sha256").update(source).digest("hex"), imports: [], called_by: [], exports: [], functions: [], tables: [], api_references: [], route_conditions: [], validation_functions: [], error_codes: [], query_parameters: [] };
  const tables = new Set(), apis = new Set(), queries = new Set(), errors = new Set();
  function visit(node) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const imported = node.moduleSpecifier.text;
      let target = imported.startsWith("@/") ? "src/" + imported.slice(2) : imported.startsWith(".") ? posix.normalize(posix.join(posix.dirname(file), imported)) : null;
      if (target) target = [target, target + ".ts", target + ".tsx", target + ".mjs", target + "/index.ts"].find((candidate) => files.includes(candidate)) ?? target;
      record.imports.push({ module: imported, target, line: line(tree, node) });
      if (!target) dependencies.push(imported);
    }
    if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) && node.name) {
      const name = node.name.getText(tree), exported = node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false;
      const signature = source.slice(node.getStart(tree), node.body?.getStart(tree) ?? node.end).trim().replace(/\s+/g, " ");
      record.functions.push({ name, line: line(tree, node), exported, signature });
      if (exported) record.exports.push(name);
      if (/valid|parse|guard|require|sanitize|eligib/i.test(name)) record.validation_functions.push(name);
    }
    if ((ts.isVariableStatement(node) || ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
      if (ts.isVariableStatement(node)) for (const d of node.declarationList.declarations) record.exports.push(d.name.getText(tree));
      else if (node.name) record.exports.push(node.name.text);
    }
    if (ts.isVariableDeclaration(node) && node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer)))
      record.functions.push({ name: node.name.getText(tree), line: line(tree, node), exported: false, signature: node.initializer.parameters.map((p) => p.getText(tree)).join(", ") });
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      if (node.tagName.getText(tree) === "Route") {
        const attrs = node.attributes.properties;
        const path = attrs.find((a) => ts.isJsxAttribute(a) && a.name.getText(tree) === "path");
        const element = attrs.find((a) => ts.isJsxAttribute(a) && a.name.getText(tree) === "element");
        if (path?.initializer && ts.isStringLiteral(path.initializer)) routes.push({ path: path.initializer.text, source: file, line: line(tree, node), element: element?.initializer?.getText(tree) ?? "", kind: "explicit React Router route" });
      }
    }
    if (ts.isIfStatement(node) && /(?:path|route|method)/i.test(node.expression.getText(tree)))
      record.route_conditions.push({ line: line(tree, node), condition: node.expression.getText(tree).replace(/\s+/g, " "), block: node.thenStatement.getText(tree).slice(0, 2200) });
    if (ts.isRegularExpressionLiteral(node) && /\\\/api|\\\/boards|\\\/jobs/.test(node.text)) record.route_conditions.push({ line: line(tree, node), regex: node.text });
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node)) {
      const text = ts.isTemplateExpression(node) ? node.getText(tree) : node.text;
      for (const m of text.matchAll(/\b(public|directapply_auth|directapply_queue)\."?([a-zA-Z_][\w]*)"?/g)) tables.add(m[1] + "." + m[2]);
      if (/^\/api\//.test(text)) apis.add(text);
    }
    if (ts.isCallExpression(node) && /(?:searchParams|params)\.(?:get|getAll|has)$/.test(node.expression.getText(tree))) {
      const arg = node.arguments[0]; if (arg && ts.isStringLiteral(arg)) queries.add(arg.text);
    }
    if (ts.isStringLiteral(node) && /^[A-Z][A-Z_]{3,}$/.test(node.text) && /ERROR|INVALID|DENIED|FAIL|LIMIT|NOT_|REQUIRED|STALE|CONFLICT/.test(node.text)) errors.add(node.text);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  record.tables = [...tables].sort(); record.api_references = [...apis].sort(); record.query_parameters = [...queries].sort(); record.error_codes = [...errors].sort();
  modules.push(record);
  for (const m of source.matchAll(/(?:process\.env|import\.meta\.env|\benv)\.([A-Z][A-Z\d_]+)/g)) {
    if (!environment.has(m[1])) environment.set(m[1], []);
    environment.get(m[1]).push(file);
  }
  for (const m of source.matchAll(/(?:environmentValue|boundedInteger|qaPort|\bport)\([^,]+,\s*["']([A-Z][A-Z\d_]+)["']/g)) {
    if (!environment.has(m[1])) environment.set(m[1], []);
    environment.get(m[1]).push(file);
  }
  for (const m of source.matchAll(/qaPort\(["']([A-Z][A-Z\d_]+)["']/g)) {
    if (!environment.has(m[1])) environment.set(m[1], []);
    environment.get(m[1]).push(file);
  }
}
for (const module of modules) for (const imp of module.imports) modules.find((m) => m.file === imp.target)?.called_by.push(module.file);
const pkg = JSON.parse(await readFile("package.json", "utf8"));
const lock = JSON.parse(await readFile("package-lock.json", "utf8"));
let commit = null; try { commit = execFileSync("git", ["rev-parse", "--verify", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch {}
const inventory = { generated_at: new Date().toISOString(), commit, files: files.sort(), dependencies: Object.fromEntries(Object.entries({ ...pkg.dependencies, ...pkg.devDependencies }).map(([name, declared]) => [name, { declared, locked: lock.packages?.["node_modules/" + name]?.version ?? null }])), scripts: pkg.scripts, modules, routes, environment: [...environment].map(([name, consumers]) => ({ name, consumers: [...new Set(consumers)].sort() })) };
await writeFile(join(output, "source-inventory.json"), JSON.stringify(inventory, null, 2));
console.log(JSON.stringify({ files: files.length, modules: modules.length, routes: routes.length, environment: inventory.environment.length, commit }));
