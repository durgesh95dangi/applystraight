import { Pool } from "pg";
import { createSyncWorker } from "../server/sync/worker.ts";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";
const url = postgresUrlConfiguration(
  process.env,
  "SYNC_DATABASE_URL",
  "a dedicated login granted directapply_worker",
);
process.env.SYNC_STRUCTURED_LOGS = "1";
const pool = new Pool({
  connectionString: url,
  options: "-c role=directapply_worker",
  // The priority worker runs a few scans at a time; keep its pool small.
  max: process.argv.includes("--priority") ? 8 : 24,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
});
pool.on("error", () =>
  console.error(
    JSON.stringify({
      event: "worker.database_error",
      code: "DATABASE_UNAVAILABLE",
    }),
  ),
);
// --priority runs the second worker (directapply-sync-priority): it schedules
// and scans only companies graded A/B/C. The default worker runs the daily
// lane for every company, admin tasks and maintenance.
const priority = process.argv.includes("--priority");
const worker = createSyncWorker(
  pool,
  fetch,
  {},
  {
    lane: priority ? "priority" : "daily",
  },
);
let stop = false,
  beating = false;
const schedulerOnly = process.argv.includes("--scheduler");
const kind = priority ? "priority" : schedulerOnly ? "scheduler" : "worker";
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    stop = true;
  });
try {
  await worker.start(kind);
  console.log(
    JSON.stringify({
      event: "worker.started",
      worker_id: worker.workerId,
      kind,
    }),
  );
  const timer = setInterval(async () => {
    if (beating) return;
    beating = true;
    try {
      await worker.heartbeat();
    } catch {
      console.error(
        JSON.stringify({
          event: "worker.heartbeat_failed",
          worker_id: worker.workerId,
        }),
      );
    } finally {
      beating = false;
    }
  }, 15000);
  let nextSchedule = 0;
  try {
    while (!stop) {
      try {
        const config = (await worker.repository.settings()).configuration;
        if (Date.now() >= nextSchedule) {
          const schedulerStarted = performance.now();
          const count = await worker.repository.schedule([
            priority ? "priority" : "daily",
          ]);
          await worker.dispatch();
          if (!priority) await worker.operations.dispatch();
          await pool.query(
            "update public.sync_workers set scheduler_last_at=clock_timestamp(),scheduler_duration_ms=$2,scheduler_next_at=clock_timestamp()+make_interval(secs=>$3),configured_concurrency=$4 where id=$1",
            [
              worker.workerId,
              Math.round(performance.now() - schedulerStarted),
              config.poll_seconds,
              priority ? config.priority_concurrency : config.concurrency,
            ],
          );
          if (!priority) await worker.retain();
          console.log(
            JSON.stringify({
              event: "scheduler.tick",
              worker_id: worker.workerId,
              enqueued: count,
            }),
          );
          nextSchedule = Date.now() + config.poll_seconds * 1000;
        }
        if (!schedulerOnly) await worker.tick();
        if (process.argv.includes("--once")) stop = true;
      } catch {
        if (process.argv.includes("--once")) {
          stop = true;
          process.exitCode = 1;
        }
        console.error(
          JSON.stringify({
            event: "worker.cycle_failed",
            worker_id: worker.workerId,
            code: "CYCLE_FAILED",
          }),
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  } finally {
    clearInterval(timer);
  }
} finally {
  await worker.stop().catch(() => {});
  await pool.end();
}
