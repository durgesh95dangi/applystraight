import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
// Base UI provides this value at runtime for portaled tooltip positioning.
const runtimeTokens = new Set(["--available-width"]);
const fixedDimension =
  /(?:^|[^\w-])[-+]?(?:\d*\.)?\d+(?:px|rem|em|ex|ch|vw|vh|svh|dvh|vmin|vmax|ms|s|deg)\b/i;

function withoutVariables(value) {
  let result = "";
  for (let i = 0; i < value.length; i++) {
    if (!value.startsWith("var(", i)) {
      result += value[i];
      continue;
    }
    let depth = 1;
    for (i += 4; i < value.length && depth; i++) {
      if (value[i] === "(") depth++;
      if (value[i] === ")") depth--;
    }
    i--;
  }
  return result;
}

export function auditStylesheet(source, file, declaredTokens) {
  const violations = [];
  const root = postcss.parse(source, { from: file });
  root.walkDecls((decl) => {
    const location = `${file}:${decl.source.start.line}`;
    if (/#[\da-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\(/i.test(decl.value))
      violations.push(location + ": literal color outside theme.css");
    if (decl.prop.startsWith("--") && !decl.value.includes("var("))
      violations.push(location + ": local literal token " + decl.prop);
    const literal = withoutVariables(decl.value).trim();
    if (
      fixedDimension.test(literal) ||
      (["line-height", "font-weight", "z-index"].includes(decl.prop) &&
        /^[-.\d]+$/.test(literal) &&
        literal !== "0")
    )
      violations.push(location + ": use a theme token for " + decl.prop);
    if (declaredTokens)
      for (const [, name] of decl.value.matchAll(/var\(\s*(--[\w-]+)/g))
        if (!declaredTokens.has(name) && !runtimeTokens.has(name))
          violations.push(location + ": undefined theme token " + name);
  });
  return violations;
}

async function main() {
  const files = [];
  async function visit(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) await visit(file);
      else if (file.endsWith(".css"))
        files.push({ file, source: await readFile(file, "utf8") });
    }
  }
  await visit("src");
  const declared = new Set();
  for (const { source } of files)
    postcss.parse(source).walkDecls((decl) => {
      if (decl.prop.startsWith("--")) declared.add(decl.prop);
    });
  const violations = files.flatMap(({ file, source }) =>
    file.replaceAll("\\", "/") === "src/theme.css"
      ? []
      : auditStylesheet(source, file, declared),
  );
  if (violations.length) {
    console.error(violations.join("\n"));
    process.exitCode = 1;
  } else
    console.log(
      "Design tokens: no external palette/dimension/type literals, local literal definitions or undefined CSS tokens.",
    );
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await main();
