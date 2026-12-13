// Controlled child-process fixture, only loaded by the isolated QA harness.
import { Pool } from "pg";
import { createSyncWorker } from "../server/sync/worker.ts";
import { ashbyPosting } from "../tests/fixtures/providers.ts";
const config = JSON.parse(process.env.SYNC_TEST_CONFIG || "null");
if (!config || config.port !== 55444 || config.host !== "127.0.0.1")
  throw new Error("Disposable QA database required.");
const pool = new Pool({ ...config, options: "-c role=directapply_worker" });
const worker = createSyncWorker(
  pool,
  async () =>
    Response.json({
      jobs: [
        ashbyPosting(21, "process-crash"),
        ashbyPosting(22, "process-crash"),
        ashbyPosting(23, "process-crash"),
      ],
    }),
  {
    checkpoint: async (name) => {
      if (name === "after_ingestion") {
        console.log("CHECKPOINT_READY");
        await new Promise(() => {});
      }
    },
  },
);
await worker.start();
await worker.tick();
await worker.stop();
await pool.end();
