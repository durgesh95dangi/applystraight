import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

async function filesIn(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await filesIn(file)));
    else files.push(file);
  }
  return files;
}

const pkg = JSON.parse(await readFile("package.json", "utf8"));
const lock = JSON.parse(await readFile("package-lock.json", "utf8"));
assert(
  !Object.keys(lock.packages).some((name) =>
    name.includes("node_modules/@supabase/"),
  ),
  "Unexpected transitive provider SDK dependency",
);
for (const dependency of Object.keys({
  ...pkg.dependencies,
  ...pkg.devDependencies,
}))
  assert(
    !dependency.startsWith("@supabase/"),
    "Unexpected provider SDK dependency",
  );

const files = (
  await Promise.all(["src", "server", "scripts", "tests"].map(filesIn))
)
  .flat()
  .filter((file) => /\.(?:mjs|tsx?|css)$/.test(file));
const forbidden = [
  /(?:from\s*|import\s*\(|require\s*\()\s*["']@supabase\//,
  /VITE_SUPABASE_[A-Z_]+/,
  /https?:\/\/[^\s"'`]+\.supabase\.(?:co|in)\b/,
  /(?:\.\.\/|\.\/|["'])supabase\/migrations\//,
];
for (const file of files) {
  if (file === join("scripts", "check-postgres-independence.mjs")) continue;
  const source = await readFile(file, "utf8");
  for (const pattern of forbidden)
    assert(!pattern.test(source), `Provider dependency in ${file}`);
}

// Optional checks for legacy roles/tables are cutover safeguards, not service
// dependencies. Executed SQL must not call hosted auth, storage or networking.
const sqlFiles = (await filesIn("database/migrations")).filter((file) =>
  file.endsWith(".sql"),
);
for (const file of sqlFiles) {
  const source = (await readFile(file, "utf8")).replace(/--[^\n]*/g, "");
  assert(
    !/\b(?:auth\.(?:uid|jwt|role)\s*\(|(?:storage|realtime|net|cron|vault|supabase_functions)\.|(?:pg_net|pgjwt)\b)/i.test(
      source,
    ),
    `Hosted database service dependency in ${file}`,
  );
}

// Inspect names only; never print a local configuration value.
let environmentFiles = 0;
for (const file of (await readdir(".")).filter((name) =>
  /^\.env(?:\.|$)/.test(name),
)) {
  const source = await readFile(file, "utf8");
  const names = [...source.matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*=/gm)].map(
    (match) => match[1],
  );
  assert(
    names.every((name) => !/^(?:VITE_)?SUPABASE_/.test(name)),
    `Obsolete provider configuration in ${file}`,
  );
  environmentFiles++;
}

const relocation = JSON.parse(
  await readFile(
    "PROJECT_KNOWLEDGE/DATABASE-REFERENCE/migration-relocation.json",
    "utf8",
  ),
);
for (const migration of relocation.migrations) {
  const digest = createHash("sha256")
    .update(await readFile(migration.current))
    .digest("hex");
  assert.equal(
    digest,
    migration.sha256,
    `Relocated SQL changed: ${migration.current}`,
  );
}
let obsoleteDirectoryExists = true;
try {
  await access("supabase");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  obsoleteDirectoryExists = false;
}
assert(!obsoleteDirectoryExists, "Obsolete provider directory remains");
console.log(
  JSON.stringify({
    status: "passed",
    source_files_checked: files.length,
    environment_files_checked: environmentFiles,
    relocated_sql_files_verified: relocation.migrations.length,
    active_sql_files_checked: sqlFiles.length,
    runtime_provider_dependencies: 0,
    database: "PostgreSQL; existing local persistent cluster",
    scope:
      "Dependency/configuration and SQL-preservation checks; runtime behavior is covered by the application regression suites.",
  }),
);
