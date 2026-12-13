import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
const root = await mkdtemp(join(tmpdir(), "directapply-final-admin-qa-"));
await mkdir("qa/evidence/final-admin", { recursive: true });
await mkdir(".local-checks/final-admin", { recursive: true });
const child = spawn(
  process.execPath,
  ["--experimental-strip-types", "scripts/dev.mjs", "--qa-live"],
  {
    cwd: process.cwd(),
    env: { ...process.env, DIRECTAPPLY_FINAL_QA_ROOT: root },
    windowsHide: true,
    detached: true,
    stdio: ["ignore", "ignore", "ignore"],
  },
);
child.unref();
await writeFile(
  ".local-checks/final-admin/environment.json",
  JSON.stringify(
    {
      root,
      app_pid: child.pid,
      base_url: "http://127.0.0.1:5175",
      database_port: 55447,
      mailbox: "http://127.0.0.1:8027",
      created_at: new Date().toISOString(),
    },
    null,
    2,
  ),
);
console.log(
  JSON.stringify({
    isolated: true,
    app_pid: child.pid,
    base_url: "http://127.0.0.1:5175",
    database_port: 55447,
    environment_metadata: resolve(".local-checks/final-admin/environment.json"),
  }),
);
