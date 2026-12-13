import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { Pool } from "pg";
const root = join(
  process.env.LOCALAPPDATA,
  "DirectApply",
  createHash("sha256").update(process.cwd()).digest("hex").slice(0, 12),
);
const keys = JSON.parse(await readFile(join(root, "local-keys.json"), "utf8"));
const db = new Pool({
  host: "127.0.0.1",
  port: 55433,
  user: "postgres",
  password: keys.password,
  database: "postgres",
});
const state = {};
try {
  for (const table of [
    "public.companies",
    "public.company_boards",
    "public.jobs",
    "directapply_auth.user",
  ]) {
    const rows = (
      await db.query(
        "select to_jsonb(t) row from " +
          table +
          " t order by to_jsonb(t)::text",
      )
    ).rows;
    state[table] = {
      count: rows.length,
      sha256: createHash("sha256").update(JSON.stringify(rows)).digest("hex"),
    };
  }
  if (process.argv.includes("--before")) {
    await writeFile(
      ".local-checks/final-admin/development-before.json",
      JSON.stringify(state),
    );
    console.log("Development data baseline saved privately");
  } else {
    assert.deepEqual(
      state,
      JSON.parse(
        await readFile(
          ".local-checks/final-admin/development-before.json",
          "utf8",
        ),
      ),
    );
    const result = {
      status: "Passed",
      checked_at: new Date().toISOString(),
      existing_development_data_preserved: true,
      tables: state,
      app_status: (await fetch("http://127.0.0.1:5173/api/auth/ok")).status,
      login_status: (await fetch("http://127.0.0.1:5173/admin/login")).status,
    };
    await writeFile(
      "qa/evidence/final-admin/development-server.json",
      JSON.stringify(result, null, 2),
    );
    console.log(JSON.stringify(result));
  }
} finally {
  await db.end();
}
