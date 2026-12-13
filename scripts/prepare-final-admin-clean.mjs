import { readFile, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { Pool } from "pg";
const primary = JSON.parse(
  await readFile(".local-checks/final-admin/environment.json", "utf8"),
);
const keys = JSON.parse(
  await readFile(join(primary.root, "local-keys.json"), "utf8"),
);
const pool = new Pool({
  host: "127.0.0.1",
  port: 55447,
  user: "postgres",
  database: "postgres",
  password: keys.password,
});
try {
  if (
    !(
      await pool.query(
        "select 1 from pg_database where datname='final_admin_clean'",
      )
    ).rowCount
  )
    await pool.query("create database final_admin_clean");
} finally {
  await pool.end();
}
const root = await mkdtemp(join(tmpdir(), "directapply-final-admin-clean-"));
await writeFile(
  join(root, "local-keys.json"),
  JSON.stringify({
    password: keys.password,
    secret: randomBytes(32).toString("hex"),
  }),
  { mode: 0o600 },
);
const child = spawn(
  process.execPath,
  ["--experimental-strip-types", "scripts/dev.mjs", "--qa-live", "--qa-clean"],
  {
    env: { ...process.env, DIRECTAPPLY_FINAL_QA_ROOT: root },
    windowsHide: true,
    detached: true,
    stdio: "ignore",
  },
);
child.unref();
await writeFile(
  ".local-checks/final-admin/clean-environment.json",
  JSON.stringify(
    {
      root,
      app_pid: child.pid,
      base_url: "http://127.0.0.1:5176",
      database_port: 55447,
      database_name: "final_admin_clean",
      mailbox: "http://127.0.0.1:8028",
      created_at: new Date().toISOString(),
    },
    null,
    2,
  ),
);
console.log(
  JSON.stringify({
    clean_database: "final_admin_clean",
    app_pid: child.pid,
    base_url: "http://127.0.0.1:5176",
  }),
);
