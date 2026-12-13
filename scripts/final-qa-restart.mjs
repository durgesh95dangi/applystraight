import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { Pool } from "pg";

const metadata = ".local-checks/final-admin/environment.json";
const env = JSON.parse(await readFile(metadata, "utf8"));
const cleanFile = ".local-checks/final-admin/clean-environment.json";
const clean = JSON.parse(await readFile(cleanFile, "utf8"));
const keys = JSON.parse(
  await readFile(join(env.root, "local-keys.json"), "utf8"),
);
const started = new Date().toISOString();
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function snapshot(database) {
  const db = new Pool({
    host: "127.0.0.1",
    port: 55447,
    user: "postgres",
    password: keys.password,
    database,
  });
  try {
    const data = {};
    for (const table of [
      "companies",
      "company_boards",
      "jobs",
      "job_locations",
      "job_departments",
      "job_salary_ranges",
      "job_effective_values",
      "job_overrides",
      "sync_settings",
      "admin_settings",
    ])
      data[table] = (
        await db.query(
          `select to_jsonb(t) row from public.${table} t order by to_jsonb(t)::text`,
        )
      ).rows;
    const json = JSON.stringify(data);
    return {
      counts: Object.fromEntries(
        Object.entries(data).map(([k, v]) => [k, v.length]),
      ),
      sha256: createHash("sha256").update(json).digest("hex"),
    };
  } finally {
    await db.end();
  }
}
function stop(pid, expected) {
  assert(Number.isSafeInteger(pid) && pid > 0);
  const info = JSON.parse(
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        `Get-CimInstance Win32_Process -Filter \"ProcessId = ${pid}\" | Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress`,
      ],
      { encoding: "utf8", windowsHide: true },
    ),
  );
  assert.match(
    info.CommandLine,
    expected,
    "Only the verified isolated QA process may be stopped",
  );
  process.kill(pid);
}
function start(file, args, root, extra = {}) {
  const child = spawn(
    process.execPath,
    ["--experimental-strip-types", file, ...args],
    {
      cwd: process.cwd(),
      env: { ...process.env, DIRECTAPPLY_FINAL_QA_ROOT: root, ...extra },
      windowsHide: true,
      detached: true,
      stdio: "ignore",
    },
  );
  child.unref();
  return child.pid;
}
async function healthy(url) {
  for (let n = 0; n < 90; n++) {
    try {
      if (
        (
          await fetch(url + "/api/auth/ok", {
            signal: AbortSignal.timeout(2000),
          })
        ).ok
      )
        return;
    } catch {}
    await wait(500);
  }
  throw Error("Restarted QA application did not become healthy");
}
async function boot() {
  env.app_pid = start("scripts/dev.mjs", ["--qa-live"], env.root);
  await healthy(env.base_url);
  clean.app_pid = start(
    "scripts/dev.mjs",
    ["--qa-live", "--qa-clean"],
    clean.root,
  );
  await healthy(clean.base_url);
  env.worker_pid = start("scripts/qa-live-worker.mjs", [], env.root);
  clean.worker_pid = start("scripts/qa-live-worker.mjs", [], clean.root, {
    DIRECTAPPLY_FINAL_QA_CLEAN: "1",
  });
  await writeFile(metadata, JSON.stringify(env, null, 2));
  await writeFile(cleanFile, JSON.stringify(clean, null, 2));
  await wait(2500);
}
if (process.argv.includes("--recover")) {
  await boot();
  console.log("Isolated QA processes recovered");
  process.exit(0);
}
const before = {
  main: await snapshot("postgres"),
  clean: await snapshot("final_admin_clean"),
};
stop(env.worker_pid, /scripts[\\/]qa-live-worker\.mjs/);
stop(clean.worker_pid, /scripts[\\/]qa-live-worker\.mjs/);
stop(clean.app_pid, /scripts[\\/]dev\.mjs --qa-live --qa-clean/);
stop(env.app_pid, /scripts[\\/]dev\.mjs --qa-live$/);
const pgCtl = resolve(
  "node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe",
);
try {
  execFileSync(
    pgCtl,
    ["stop", "-D", join(env.root, "pgdata"), "-m", "fast", "-w", "-t", "30"],
    { windowsHide: true, stdio: "pipe" },
  );
} catch (error) {
  // The embedded child can exit with its web parent on Windows.
  assert.match(
    String(error.stderr),
    /No such process|not running|does not exist/,
  );
  const probe = new Pool({
    host: "127.0.0.1",
    port: 55447,
    user: "postgres",
    password: keys.password,
    connectionTimeoutMillis: 1000,
  });
  try {
    await assert.rejects(probe.query("select 1"));
  } finally {
    await probe.end();
  }
}
await boot();
const after = {
  main: await snapshot("postgres"),
  clean: await snapshot("final_admin_clean"),
};
assert.deepEqual(
  after,
  before,
  "Permanent records and configuration must survive process and database restart",
);
const result = {
  status: "Passed",
  started_at: started,
  completed_at: new Date().toISOString(),
  restarted: [
    "main and clean web processes",
    "main and clean independent workers",
    "isolated PostgreSQL cluster",
  ],
  before,
  after,
  matched: true,
};
await writeFile(
  "qa/evidence/final-admin/restart-persistence.json",
  JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result));
