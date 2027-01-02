/**
 * The only place that says which icon means what. Every icon is Phosphor
 * (MIT, phosphoricons.com), outline, "regular" line weight.
 *
 *   node scripts/make-icons.mjs          writes src/shared/icon-paths.ts and
 *                                        the icons in marketing-site/styles.css
 *   node scripts/make-icons.mjs --check  fails when they are out of date, or
 *                                        when a page uses another icon set
 *
 * One meaning has one icon, and one icon has one meaning. To add an icon, add
 * a line here, run the script, and export it in src/components/ui/icons.tsx.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { format, resolveConfig } from "prettier";

const ICONS = {
  // Moving around
  back: "arrow-left",
  previous: "caret-left",
  next: "caret-right",
  expand: "caret-down",
  collapse: "caret-up",
  external: "arrow-square-out",
  fullPage: "arrows-out-simple",
  menu: "list",
  sidebar: "sidebar-simple",
  close: "x",
  // Actions
  add: "plus",
  edit: "pencil-simple",
  remove: "trash",
  view: "eye",
  hide: "eye-slash",
  save: "bookmark-simple",
  search: "magnifying-glass",
  filter: "sliders-horizontal",
  more: "dots-three",
  drag: "dots-six-vertical",
  run: "play",
  sync: "arrows-clockwise",
  undo: "arrow-counter-clockwise",
  download: "download-simple",
  upload: "upload-simple",
  sheet: "file-xls",
  share: "share-network",
  report: "flag",
  notRelevant: "thumbs-down",
  signOut: "sign-out",
  sortUp: "arrow-up",
  sortDown: "arrow-down",
  // State
  check: "check",
  success: "check-circle",
  problem: "x-circle",
  warning: "warning",
  error: "warning-circle",
  neutral: "circle-dashed",
  info: "info",
  loading: "circle-notch",
  trendUp: "trend-up",
  trendDown: "trend-down",
  trendFlat: "minus",
  // Jobs
  job: "briefcase",
  company: "buildings",
  location: "map-pin",
  time: "clock",
  remote: "house",
  hybrid: "arrows-left-right",
  office: "building-office",
  // Account and plan
  user: "user",
  mail: "envelope-simple",
  password: "key",
  settings: "gear-six",
  premium: "crown-simple",
  locked: "lock-simple",
  secure: "shield-check",
  noAccess: "shield-warning",
  card: "credit-card",
  cancelAnytime: "clock-counter-clockwise",
  star: "star",
  quote: "quotes",
  // Admin sections
  dashboard: "squares-four",
  insights: "chart-bar",
  fetchMethods: "plugs",
  normalization: "list-checks",
  intelligence: "brain",
  users: "users",
  monitoring: "pulse",
  auditLog: "scroll",
};

/** Filled shape, only for a star that counts in a rating. */
const FILLED = { starFilled: "star" };

/** Icons the homepage and the server's pages draw from CSS. */
const CSS_ICONS = ["next", "expand", "menu", "close"];

const assets = "node_modules/@phosphor-icons/core/assets";
function pathOf(weight, name) {
  const file = weight === "regular" ? name : `${name}-${weight}`;
  const svg = readFileSync(`${assets}/${weight}/${file}.svg`, "utf8");
  const paths = [...svg.matchAll(/<path d="([^"]+)"\/>/g)];
  if (paths.length !== 1) throw new Error(`${name}: expected one path`);
  return paths[0][1];
}

const names = Object.values(ICONS);
const twice = names.filter((name, index) => names.indexOf(name) !== index);
if (twice.length)
  throw new Error(`One icon, one meaning. Used twice: ${twice.join(", ")}`);

const entries = [
  ...Object.entries(ICONS).map(([key, name]) => [key, "regular", name]),
  ...Object.entries(FILLED).map(([key, name]) => [key, "fill", name]),
].map(([key, weight, name]) => [key, pathOf(weight, name), name]);

const target = "src/shared/icon-paths.ts";
const source = await format(
  `/**
 * Made by scripts/make-icons.mjs. Do not edit: change the list there.
 * Phosphor Icons, MIT License, Copyright (c) 2020 Phosphor Icons.
 */
${entries.map(([key, d, name]) => `/** ${name} */\nexport const ${key} = "${d}";`).join("\n")}
`,
  { ...(await resolveConfig(target)), parser: "typescript" },
);

const cssFile = "marketing-site/styles.css";
const css = readFileSync(cssFile, "utf8");
const marker = /\/\* icons:start[\s\S]*?icons:end \*\//;
if (!marker.test(css)) throw new Error(`${cssFile} has no icons:start block`);
const cssBlock = `/* icons:start (made by scripts/make-icons.mjs; used as masks) */
:root{${CSS_ICONS.map((key) => {
  const d = entries.find(([name]) => name === key)[1];
  return `--i-${key}: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256'%3E%3Cpath d='${d}'/%3E%3C/svg%3E")`;
}).join("; ")}}
/* icons:end */`;
const nextCss = css.replace(marker, () => cssBlock);

if (process.argv.includes("--check")) {
  const problems = [];
  const same = (a, b) => a.replace(/\r\n/g, "\n") === b.replace(/\r\n/g, "\n");
  if (!same(readFileSync(target, "utf8"), source) || !same(css, nextCss))
    problems.push("Icons are out of date: run node scripts/make-icons.mjs");
  // Drawings that are not icons: the logo, charts and the progress circle.
  const drawings = new Set([
    "src/components/ui/icons.tsx",
    "src/components/ui/brand-mark.tsx",
    "src/admin/insights/charts.tsx",
    "src/components/customer/OnboardingControls.tsx",
  ]);
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name).replaceAll("\\", "/");
      if (entry.isDirectory()) visit(file);
      else if (/\.tsx?$/.test(file)) {
        const text = readFileSync(file, "utf8");
        if (
          /from "(?:lucide-react|react-icons|@tabler|@heroicons|@radix-ui\/react-icons|@phosphor-icons)/.test(
            text,
          )
        )
          problems.push(`${file}: import icons from @/components/ui/icons`);
        if (/<svg[\s>]/.test(text) && !drawings.has(file))
          problems.push(`${file}: use @/components/ui/icons, not a drawn svg`);
      }
    }
  };
  visit("src");
  // Every 256-unit svg on the homepage must be a Phosphor icon from the list.
  const known = new Set(entries.map(([, d]) => d));
  const home = readFileSync("marketing-site/index.html", "utf8");
  for (const [, body] of home.matchAll(
    /<svg viewBox="0 0 256 256"[^>]*>([\s\S]*?)<\/svg>/g,
  )) {
    const first = body.match(/<path d="([^"]+)"/)?.[1];
    if (!known.has(first))
      problems.push("marketing-site/index.html: an icon is not from the list");
  }
  if (/<svg viewBox="0 0 24 24"/.test(home))
    problems.push("marketing-site/index.html: an icon from another set");
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exitCode = 1;
  } else console.log(`Icons: ${names.length} meanings, one Phosphor set.`);
} else {
  writeFileSync(target, source);
  writeFileSync(cssFile, nextCss);
  console.log(`${target}: ${entries.length} icons`);
}
