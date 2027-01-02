// Lists companies whose careers or website link is a supported ATS board but
// that have no board yet. Dry run by default; --apply adds and tests them.
// --waiting lists instead the boards that would wait for a click: Verified
// boards that never fetched (--apply queues their first fetch) and Not
// verified boards with no retest planned (--apply plans a retest due now,
// which the sync worker runs).
// Usage: node --experimental-strip-types scripts/backfill-ats-boards.ts [--local] [--waiting] [--apply] [--actor <admin id>]
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { Pool } from "pg";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";
import { autoConnectBoard, missingBoards } from "../server/ats/auto-board.ts";
import {
  backfillWaitingBoards,
  waitingBoards,
} from "../server/ats/board-retest.ts";
import { createSyncRepository } from "../server/sync/repository.ts";

const args = process.argv.slice(2),
  apply = args.includes("--apply"),
  local = args.includes("--local"),
  waiting = args.includes("--waiting"),
  actorAt = args.indexOf("--actor");
let config;
if (local) {
  const workspace = createHash("sha256")
    .update(process.cwd())
    .digest("hex")
    .slice(0, 12);
  const root = join(
    process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
    "DirectApply",
    workspace,
  );
  const keys = JSON.parse(
    await readFile(join(root, "local-keys.json"), "utf8"),
  );
  config = {
    host: "127.0.0.1",
    port: 55433,
    database: "postgres",
    user: "postgres",
    password: keys.password,
  };
} else
  config = {
    connectionString: postgresUrlConfiguration(
      process.env,
      "DATABASE_URL",
      "a private .env file, or pass --local while npm run dev is running",
    ),
  };
const pool = new Pool(config);
try {
  if (waiting) {
    const rows = await waitingBoards(pool);
    console.log(
      `${rows.length} boards wait for a click${apply ? "" : " (dry run, nothing changed)"}:`,
    );
    for (const row of rows)
      console.log(
        `- ${row.company}: ${row.provider} ${row.board_identifier} [${row.status}] -> ${row.action === "first_fetch" ? "queue first fetch" : "retest" + (row.error_code ? ` (last: ${row.error_code})` : "")}`,
      );
    if (apply) {
      const done = await backfillWaitingBoards(
        pool,
        createSyncRepository(pool).enqueue,
        null,
      );
      console.log(
        `queued ${done.filter((d) => d.action === "first_fetch" && d.ok).length} first fetches, planned ${done.filter((d) => d.action === "retest").length} retests, ${done.filter((d) => !d.ok).length} not eligible`,
      );
    }
    process.exit(0);
  }
  const rows = await missingBoards(pool);
  console.log(
    `${rows.length} companies have a supported ATS link but no board${apply ? "" : " (dry run, nothing changed)"}:`,
  );
  for (const row of rows)
    console.log(
      `- ${row.company.name}: ${row.provider} ${row.board_identifier} (${row.api_region})` +
        (row.action === "conflict"
          ? " SKIP: board belongs to another company"
          : ""),
    );
  if (apply) {
    const actor =
      actorAt >= 0
        ? args[actorAt + 1]
        : (
            await pool.query(
              `select id from directapply_auth."user" where role='admin' limit 1`,
            )
          ).rows[0]?.id;
    if (!actor) throw new Error("No administrator found; pass --actor <id>.");
    for (const row of rows.filter((r) => r.action === "create")) {
      const result = await autoConnectBoard(pool, actor, row.company);
      console.log(
        `  ${row.company.name}: ${"message" in result ? result.message : result.status}`,
      );
    }
  }
} finally {
  await pool.end();
}
