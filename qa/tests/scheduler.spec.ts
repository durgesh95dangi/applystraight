import { test, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Pool } from "pg";
const env = JSON.parse(
    await readFile(".local-checks/final-admin/environment.json", "utf8"),
  ),
  root = env.root,
  keys = JSON.parse(await readFile(join(root, "local-keys.json"), "utf8"));
const db = new Pool({
  host: "127.0.0.1",
  port: 55447,
  user: "postgres",
  database: "postgres",
  password: keys.password,
});
test.afterAll(async () => {
  await db.end();
});
test("FQA-SCHEDULER — actual automatic scheduling consumes due board and settings restore", async ({
  page,
}) => {
  const credentials = JSON.parse(
    await readFile(join(root, "qa-credentials.json"), "utf8"),
  );
  await page.goto("/admin/login");
  await page
    .getByLabel("Email address", { exact: true })
    .fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page
    .getByRole("button", { name: "Sign in to admin", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  const b = (
    await db.query(
      "select id from public.company_boards where provider='lever' and api_region='eu' limit 1",
    )
  ).rows[0];
  const old = (
      await db.query(
        "select * from public.sync_board_settings where board_id=$1",
        [b.id],
      )
    ).rows[0],
    global = (await db.query("select * from public.sync_settings where id"))
      .rows[0];
  try {
    await page.goto("/admin/sync?board=" + b.id);
    await page.getByLabel("Enable automatic synchronization").check();
    await page
      .getByRole("button", { name: "Save schedule", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText("Schedule saved");
    await page.goto("/admin/sync?tab=Settings");
    await page.locator('input[name="paused"]').uncheck();
    await page
      .getByRole("button", { name: "Save global settings", exact: true })
      .click();
    const start = new Date();
    await db.query(
      "update public.sync_board_settings set next_sync_at=clock_timestamp()-interval '1 minute' where board_id=$1",
      [b.id],
    );
    await expect
      .poll(
        async () =>
          Number(
            (
              await db.query(
                "select count(*) n from public.sync_runs where board_id=$1 and trigger_type='scheduled' and scheduled_at>=$2 and status='completed'",
                [b.id, start],
              )
            ).rows[0].n,
          ),
        { timeout: 180000 },
      )
      .toBeGreaterThan(0);
    const runs = (
      await db.query(
        "select id,status,new_jobs,updated_jobs,unchanged_jobs,snapshot_complete,worker_id,scheduled_at,completed_at from public.sync_runs where board_id=$1 and trigger_type='scheduled' and scheduled_at>=$2",
        [b.id, start],
      )
    ).rows;
    expect(runs).toHaveLength(1);
    expect(runs[0].snapshot_complete).toBe(true);
    await page.goto("/admin/sync?tab=History&board_id=" + b.id);
    await page.screenshot({
      path: "qa/evidence/final-admin/FQA-SCHEDULER.png",
      fullPage: true,
    });
    await writeFile(
      "qa/evidence/final-admin/automatic-scheduler.json",
      JSON.stringify(
        {
          status: "Passed",
          board_id: b.id,
          controlled_clock:
            "next_sync_at only; normal minimum interval retained",
          runs,
        },
        null,
        2,
      ),
    );
  } finally {
    await db.query(
      "update public.sync_board_settings set sync_enabled=$2,interval_minutes=$3,paused_reason=$4,next_sync_at=$5 where board_id=$1",
      [
        b.id,
        old.sync_enabled,
        old.interval_minutes,
        old.paused_reason,
        old.next_sync_at,
      ],
    );
    await db.query(
      "update public.sync_settings set configuration=$1,version=version+1 where id",
      [JSON.stringify(global.configuration)],
    );
  }
});
