import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import ts from "typescript";

// Keep accessible behavior and styling in the shared shadcn library. Semantic
// layout/content elements (forms, fieldsets, links, headings, lists) stay native.
const primitives = new Set([
  "button",
  "input",
  "select",
  "option",
  "optgroup",
  "textarea",
  "label",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "caption",
  "details",
  "summary",
  "datalist",
]);
const violations = [],
  usage = {};
let files = 0;
const applicationScope = process.argv.includes("--all");
async function scan(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    const normalized = file.replaceAll("\\", "/");
    if (
      applicationScope &&
      (normalized === "src/components/ui" || normalized === "src/theme.css")
    )
      continue;
    if (entry.isDirectory()) {
      await scan(file);
      continue;
    }
    if (file.endsWith(".css")) {
      const css = await readFile(file, "utf8");
      for (const match of css.matchAll(/#[0-9a-fA-F]{3,8}\b|\brgba?\(/g))
        violations.push({
          file: relative(process.cwd(), file).replaceAll("\\", "/"),
          line: css.slice(0, match.index).split("\n").length,
          message:
            "Use a design token from src/theme.css instead of a literal component color.",
        });
      continue;
    }
    if (!file.endsWith(".tsx")) continue;
    files++;
    const source = await readFile(file, "utf8");
    const tree = ts.createSourceFile(
      file,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const flag = (node, message) =>
      violations.push({
        file: relative(process.cwd(), file).replaceAll("\\", "/"),
        line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1,
        message,
      });
    function visit(node) {
      if (
        ts.isImportDeclaration(node) &&
        ts.isStringLiteral(node.moduleSpecifier)
      ) {
        const name = node.moduleSpecifier.text;
        if (name === "radix-ui" || name.startsWith("@radix-ui/"))
          flag(
            node,
            "Import the shared shadcn component from @/components/ui instead of Radix directly.",
          );
        if (name.endsWith("/native-select"))
          flag(node, "Use shadcn Select/SelectField for every dropdown.");
        const component = name.match(/components\/ui\/(.+)$/)?.[1];
        if (component) usage[component] = (usage[component] ?? 0) + 1;
        // Every admin table is the shared DataTable (29 Dec 2026): fixed column
        // widths, one auto column with a minimum, resizing. Only DataTable
        // itself may use the raw table parts.
        const relativeFile = relative(process.cwd(), file).replaceAll(
          "\\",
          "/",
        );
        if (
          component === "table" &&
          relativeFile.startsWith("src/admin/") &&
          relativeFile !== "src/admin/components/DataTable.tsx"
        )
          flag(
            node,
            "Use DataTable (src/admin/components/DataTable.tsx) instead of the raw table parts.",
          );
      }
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const name = node.tagName.getText(tree);
        if (primitives.has(name))
          flag(node, `Use the shared shadcn component instead of <${name}>.`);
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }
}
await scan(applicationScope ? "src" : "src/admin");
for (const file of ["src/theme.css", "src/styles.css"]) {
  const source = await readFile(file, "utf8");
  for (const match of source.matchAll(
    /(?:font-family|--font-(?:sans|serif|mono))\s*:\s*([^;]+);/g,
  )) {
    const family = match[1].trim().replaceAll(/["']/g, "");
    const brand = ["Instrument Sans", "Familjen Grotesk", "Space Mono"];
    if (
      !family.startsWith("var(--font-") &&
      !brand.some((name) => family.startsWith(name))
    )
      violations.push({
        file,
        line: source.slice(0, match.index).split("\n").length,
        message:
          "Use the three brand fonts from src/theme.css: Instrument Sans, Familjen Grotesk (headings) and Space Mono (small labels).",
      });
  }
}
const report = {
  checked_at: new Date().toISOString(),
  scope: applicationScope
    ? "src excluding shared UI primitives and theme"
    : "src/admin",
  files,
  shared_components: Object.keys(usage).sort(),
  imports: usage,
  violations,
};
const reportPath = process.argv
  .slice(2)
  .find((argument) => argument !== "--all");
if (reportPath) {
  await mkdir(dirname(reportPath), { recursive: true });
  await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n");
}
for (const item of violations)
  console.error(`${item.file}:${item.line}: ${item.message}`);
console.log(
  `${applicationScope ? "Application" : "Admin"} UI: ${files} components checked, ${Object.keys(usage).length} shared shadcn component families, ${violations.length} violations.`,
);
process.exitCode = violations.length ? 1 : 0;
