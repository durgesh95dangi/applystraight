import { build } from "esbuild";
import { chromium } from "playwright";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
await mkdir(".local-checks/knowledge-tools", { recursive: true });
await build({ entryPoints: [resolve(".local-checks/knowledge-tools/node_modules/mermaid/dist/mermaid.esm.mjs")], outfile: resolve(".local-checks/knowledge-tools/mermaid-browser.js"), bundle: true, format: "iife", globalName: "KnowledgeMermaid", platform: "browser", logLevel: "silent", minify: true });
const browser = await chromium.launch();
const report = [];
try {
  const page = await browser.newPage();
  await page.setContent("<!doctype html><html><body></body></html>");
  await page.addScriptTag({ path: resolve(".local-checks/knowledge-tools/mermaid-browser.js") });
  await page.evaluate(() => globalThis.KnowledgeMermaid.default.initialize({ startOnLoad: false, securityLevel: "strict", theme: "default", maxTextSize: 500000, maxEdges: 2000 }));
  const manifest = JSON.parse(await readFile("PROJECT_KNOWLEDGE/DIAGRAMS/diagram-manifest.json", "utf8"));
  await mkdir("PROJECT_KNOWLEDGE/DIAGRAMS/PREVIEWS", { recursive: true });
  for (let i = 0; i < manifest.length; i++) {
    const name = manifest[i].name, text = await readFile(`PROJECT_KNOWLEDGE/DIAGRAMS/${name}.mmd`, "utf8");
    const result = await page.evaluate(async ({ text, id }) => {
      try { const mermaid = globalThis.KnowledgeMermaid.default; await mermaid.parse(text); const { svg } = await mermaid.render(id, text); return { svg }; }
      catch (error) { return { error: error.message }; }
    }, { text, id: "knowledgeDiagram" + i });
    if (result.error) report.push({ diagram: name, status: "failed", error: result.error });
    else { await writeFile(`PROJECT_KNOWLEDGE/DIAGRAMS/PREVIEWS/${name}.svg`, result.svg); report.push({ diagram: name, status: "passed", rendered: true, source_sha256: createHash("sha256").update(text).digest("hex") }); }
  }
} finally { await browser.close(); }
await writeFile("PROJECT_KNOWLEDGE/DIAGRAMS/validation.json", JSON.stringify({ checked_at: new Date().toISOString(), results: report }, null, 2));
console.log(JSON.stringify({ passed: report.filter((r) => r.status === "passed").length, failed: report.filter((r) => r.status === "failed") }));
if (report.some((r) => r.status === "failed")) process.exitCode = 1;
