import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

await mkdir("qa/step16", { recursive: true });
const started = new Date();
const child = spawn(
  process.execPath,
  [
    join(dirname(process.execPath), "node_modules/npm/bin/npm-cli.js"),
    "test",
    "--",
    "--reporter=line,json",
    ...process.argv.slice(2),
  ],
  {
    env: {
      ...process.env,
      DIRECTAPPLY_TEST_APP_PORT:
        process.env.DIRECTAPPLY_TEST_APP_PORT ?? "5196",
      DIRECTAPPLY_TEST_DB_PORT: process.env.DIRECTAPPLY_TEST_DB_PORT ?? "55456",
      DIRECTAPPLY_TEST_MAIL_PORT:
        process.env.DIRECTAPPLY_TEST_MAIL_PORT ?? "8048",
      PLAYWRIGHT_JSON_OUTPUT_FILE: "qa/step16/regression.json",
    },
    windowsHide: true,
    stdio: "inherit",
  },
);
const code = await new Promise((resolve, reject) => {
  child.once("error", reject);
  child.once("exit", resolve);
});
await writeFile(
  "qa/step16/regression-command.json",
  JSON.stringify(
    {
      command:
        "node scripts/step16-regression.mjs " + process.argv.slice(2).join(" "),
      started_at: started.toISOString(),
      completed_at: new Date().toISOString(),
      duration_ms: Date.now() - started.getTime(),
      exit_code: code,
      fixture_mode:
        "Isolated synthetic ATS failures/responses; not live provider verification",
    },
    null,
    2,
  ),
);
process.exitCode = code ?? 1;
