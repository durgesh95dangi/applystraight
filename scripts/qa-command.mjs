import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
const [label, program, ...args] = process.argv.slice(2);
if (!label || !["node", "npm"].includes(program) || !/^[a-z0-9-]+$/.test(label))
  throw Error("Usage: label node|npm arguments");
await mkdir("qa/evidence/final-admin/commands", { recursive: true });
const file = join("qa/evidence/final-admin/commands", label + ".log"),
  output = createWriteStream(file);
const started = new Date(),
  clock = performance.now();
const commandArgs =
  program === "npm"
    ? [
        join(dirname(process.execPath), "node_modules/npm/bin/npm-cli.js"),
        ...args,
      ]
    : args;
const child = spawn(process.execPath, commandArgs, {
  env: {
    ...process.env,
    DIRECTAPPLY_FINAL_QA_RUN_ID: label + "-" + Date.now(),
  },
  windowsHide: true,
  stdio: ["ignore", "pipe", "pipe"],
});
for (const stream of [child.stdout, child.stderr])
  stream.on("data", (data) => output.write(data));
const code = await new Promise((resolve, reject) => {
  child.once("error", reject);
  child.once("exit", resolve);
});
await new Promise((resolve) => output.end(resolve));
const log = await readFile(file, "utf8");
const numbers = (key) =>
  Number(
    log.match(new RegExp("(\\d+) " + key + "(?: \\(|\\r|\\n|$)"))?.[1] ?? 0,
  );
const report = {
  command: [program, ...args].join(" "),
  started_at: started.toISOString(),
  completed_at: new Date().toISOString(),
  duration_ms: Math.round(performance.now() - clock),
  exit_code: code,
  passed: numbers("passed"),
  failed: numbers("failed"),
  skipped: numbers("skipped"),
};
await writeFile(
  join("qa/evidence/final-admin/commands", label + ".json"),
  JSON.stringify(report, null, 2),
);
console.log(JSON.stringify(report));
process.exitCode = code ?? 1;
