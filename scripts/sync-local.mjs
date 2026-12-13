// Local-only convenience: private credentials stay beside the dev database keys.
import { createHash, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Pool } from "pg";
const root = join(
  process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
  "DirectApply",
  createHash("sha256").update(process.cwd()).digest("hex").slice(0, 12),
);
const health = process.argv.includes("--health"),
  workerFile = join(root, "synchronization-keys.json");
let workerKeys;
try {
  workerKeys = JSON.parse(await readFile(workerFile, "utf8"));
} catch (error) {
  if (health || error.code !== "ENOENT")
    throw new Error(
      "Start the local dev app, then run npm run sync:local to initialize its private worker login.",
    );
  workerKeys = { password: randomBytes(32).toString("hex") };
  await writeFile(workerFile, JSON.stringify(workerKeys), {
    mode: 0o600,
    flag: "wx",
  });
}
if (!/^[0-9a-f]{64}$/.test(workerKeys.password))
  throw new Error("The private local worker key is invalid.");
if (!health) {
  const keys = JSON.parse(
      await readFile(join(root, "local-keys.json"), "utf8"),
    ),
    pool = new Pool({
      host: "127.0.0.1",
      port: 55433,
      database: "postgres",
      user: "postgres",
      password: keys.password,
      connectionTimeoutMillis: 5000,
    });
  try {
    if (
      !(await pool.query("select to_regclass('public.sync_runs') installed"))
        .rows[0].installed
    )
      throw new Error(
        "Restart npm run dev to apply the synchronization migrations.",
      );
    if (
      !(
        await pool.query(
          "select 1 from pg_roles where rolname='directapply_local_worker'",
        )
      ).rowCount
    )
      await pool.query(
        "create role directapply_local_worker login nosuperuser nocreatedb nocreaterole password '" +
          workerKeys.password +
          "'",
      );
    await pool.query("grant directapply_worker to directapply_local_worker");
  } finally {
    await pool.end();
  }
}
const url = new URL("postgresql://127.0.0.1:55433/postgres");
url.username = "directapply_local_worker";
url.password = workerKeys.password;
process.env.SYNC_DATABASE_URL = url.href;
await import(health ? "./sync-health.mjs" : "./sync-worker.mjs");
