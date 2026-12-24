// Shows every homepage text that a change removed or added, against a git
// version (HEAD unless another is given). A redesign must list nothing here that
// Durga did not ask for: node scripts/check-homepage-text.mjs [version]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
const version = process.argv[2] ?? "HEAD";
const repo = new URL("..", import.meta.url);
const old = execFileSync(
  "git",
  ["show", `${version}:marketing-site/index.html`],
  { cwd: repo, encoding: "utf8" },
);
const now = fs.readFileSync(new URL("marketing-site/index.html", repo), "utf8");
const blocks = (html) => {
  html = html
    .slice(html.indexOf("<body"))
    .replace(
      /<script[\s\S]*?<\/script>|<svg[\s\S]*?<\/svg>|<!--[\s\S]*?-->/g,
      "",
    );
  html = html
    .replace(/<br \/>/g, " ")
    .replace(/<\/?(span class="serif"|wbr|span class="sr")[^>]*>/g, "");
  return html
    .replace(/<[^>]+>/g, "\n")
    .split("\n")
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean);
};
const joined = (html) => blocks(html).join(" ").replace(/\s+/g, " ");
const a = blocks(old),
  b = blocks(now),
  A = joined(old),
  B = joined(now);
console.log(
  "ON THE OLD PAGE, NOT ON THE NEW ONE\n" +
    [...new Set(a.filter((t) => !B.includes(t)))].join("\n"),
);
console.log(
  "\nON THE NEW PAGE, NOT ON THE OLD ONE\n" +
    [...new Set(b.filter((t) => !A.includes(t)))].join("\n"),
);
