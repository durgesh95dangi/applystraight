import assert from "node:assert/strict";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { Pool } from "pg";
import { yauzl } from "playwright-core/lib/utilsBundle";
const base = "qa/evidence/final-admin",
  secrets = new Set();
for (const file of [
  ".local-checks/final-admin/environment.json",
  ".local-checks/final-admin/clean-environment.json",
]) {
  const env = JSON.parse(await readFile(file, "utf8"));
  for (const name of [
    "local-keys.json",
    "worker-keys.json",
    "qa-credentials.json",
  ]) {
    const values = JSON.parse(await readFile(join(env.root, name), "utf8"));
    for (const [key, value] of Object.entries(values))
      if (
        /password|secret|token/i.test(key) &&
        typeof value === "string" &&
        value.length >= 12
      )
        secrets.add(value);
  }
  const keys = JSON.parse(
    await readFile(join(env.root, "local-keys.json"), "utf8"),
  );
  const db = new Pool({
    host: "127.0.0.1",
    port: 55447,
    user: "postgres",
    password: keys.password,
    database: env.database_name ?? "postgres",
  });
  try {
    for (const row of (
      await db.query("select token from directapply_auth.session")
    ).rows)
      secrets.add(row.token);
  } finally {
    await db.end();
  }
}
const files = [];
async function list(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, e.name);
    if (e.isDirectory()) await list(path);
    else files.push(path);
  }
}
await list(base);
await list("docs");
let expanded = 0;
const findings = [];
function scan(bytes, path) {
  const text = bytes.toString("utf8");
  for (const value of secrets)
    if (text.includes(value) || text.includes(encodeURIComponent(value))) {
      findings.push({
        path,
        reason: "private credential/session value detected",
      });
      break;
    }
}
for (const file of files) {
  const body = await readFile(file);
  scan(body, file);
  if (file.endsWith(".zip")) {
    const archive = await new Promise((yes, no) =>
      yauzl.open(file, { lazyEntries: true }, (e, z) => (e ? no(e) : yes(z))),
    );
    await new Promise((yes, no) => {
      archive.on("error", no);
      archive.on("end", yes);
      archive.on("entry", (entry) => {
        if (entry.fileName.endsWith("/")) return archive.readEntry();
        archive.openReadStream(entry, (error, stream) => {
          if (error) return no(error);
          const chunks = [];
          stream.on("error", no);
          stream.on("data", (x) => chunks.push(x));
          stream.on("end", () => {
            scan(Buffer.concat(chunks), file + "!" + entry.fileName);
            expanded++;
            archive.readEntry();
          });
        });
      });
      archive.readEntry();
    });
  }
}
assert.equal(
  findings.length,
  0,
  "Private credential/session values found; do not share artifacts",
);
await writeFile(
  join(base, "evidence-security-scan.json"),
  JSON.stringify(
    {
      status: "Passed",
      checked_at: new Date().toISOString(),
      files_checked: files.length,
      expanded_zip_entries: expanded,
      private_values_checked: secrets.size,
      findings,
      scope:
        "Current private QA password/database/worker/secret values and active session tokens; no secret values printed",
    },
    null,
    2,
  ),
);
const manifest = [];
for (const path of [...new Set(files)].filter(
  (p) => !p.endsWith("artifact-manifest.json"),
)) {
  const body = await readFile(path);
  manifest.push({
    path: path.replaceAll("\\", "/"),
    bytes: body.length,
    sha256: createHash("sha256").update(body).digest("hex"),
  });
}
await writeFile(
  join(base, "artifact-manifest.json"),
  JSON.stringify(
    { generated_at: new Date().toISOString(), files: manifest },
    null,
    2,
  ),
);
console.log(
  JSON.stringify({
    status: "Passed",
    files_checked: files.length,
    zip_entries: expanded,
    findings: 0,
  }),
);
