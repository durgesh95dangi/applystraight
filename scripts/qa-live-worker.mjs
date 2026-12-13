import { Pool } from "pg";
import { readFile, appendFile } from "node:fs/promises";
import { join } from "node:path";
import { createSyncWorker } from "../server/sync/worker.ts";
import { liveQaFetch } from "./qa-live-fetch.mjs";
const root = process.env.DIRECTAPPLY_FINAL_QA_ROOT;
if (!root) throw new Error("Dedicated QA environment required");
const keys = JSON.parse(await readFile(join(root, "worker-keys.json"), "utf8"));
const pool = new Pool({
  host: "127.0.0.1",
  port: 55447,
  database:
    process.env.DIRECTAPPLY_FINAL_QA_CLEAN === "1"
      ? "final_admin_clean"
      : "postgres",
  user: "final_admin_qa_worker",
  password: keys.password,
  options: "-c role=directapply_worker",
  max: 24,
});
pool.on("error", () => {});
const worker = createSyncWorker(pool, liveQaFetch(root, "worker"));
let stop = false;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => (stop = true));
await worker.start();
await appendFile(
  join(root, "worker-events.jsonl"),
  JSON.stringify({
    event: "started",
    worker_id: worker.workerId,
    at: new Date().toISOString(),
  }) + "\n",
);
const timer = setInterval(() => worker.heartbeat().catch(() => {}), 15000);
try {
  while (!stop) {
    const start = performance.now();
    try {
      const config = (await worker.repository.settings()).configuration;
      const scheduled = await worker.repository.schedule();
      await worker.dispatch();
      await worker.operations.dispatch();
      await pool.query(
        "update public.sync_workers set scheduler_last_at=clock_timestamp(),scheduler_duration_ms=$2,scheduler_next_at=clock_timestamp()+interval '3 seconds',configured_concurrency=$3 where id=$1",
        [
          worker.workerId,
          Math.round(performance.now() - start),
          config.concurrency,
        ],
      );
      await worker.tick();
      await worker.retain();
      if (scheduled)
        await appendFile(
          join(root, "worker-events.jsonl"),
          JSON.stringify({
            event: "scheduled",
            count: scheduled,
            at: new Date().toISOString(),
          }) + "\n",
        );
    } catch {
      await appendFile(
        join(root, "worker-events.jsonl"),
        JSON.stringify({
          event: "cycle_failed",
          at: new Date().toISOString(),
        }) + "\n",
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
} finally {
  clearInterval(timer);
  await worker.stop();
  await pool.end();
}
