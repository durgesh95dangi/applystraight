import { test, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Pool } from "pg";
const env = JSON.parse(
  await readFile(".local-checks/final-admin/clean-environment.json", "utf8"),
);
const keys = JSON.parse(
  await readFile(join(env.root, "local-keys.json"), "utf8"),
);
const db = new Pool({
  host: "127.0.0.1",
  port: 55447,
  user: "postgres",
  database: "final_admin_clean",
  password: keys.password,
});
test.use({ baseURL: "http://127.0.0.1:5176" });
test.afterAll(async () => {
  await db.end();
});
test("FQA-CSV-CLEAN — real-company clean CSV import and idempotent repeat", async ({
  page,
}) => {
  const credentials = JSON.parse(
    await readFile(join(env.root, "qa-credentials.json"), "utf8"),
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
  const before = (
    await db.query("select count(*)::int n from public.companies")
  ).rows[0].n;
  const runs = [];
  for (let pass = 0; pass < 2; pass++) {
    await page.goto("/admin/companies/import");
    await page
      .getByLabel("CSV file", { exact: true })
      .setInputFiles("qa/fixtures/real-companies.csv");
    await page.getByRole("button", { name: "Upload CSV", exact: true }).click();
    await expect(page).toHaveURL(/\/import\/[a-f0-9-]+$/);
    const id = page.url().split("/").at(-1);
    await page
      .getByRole("button", { name: "Validate mapped records", exact: true })
      .click();
    await expect(
      page.getByRole("heading", {
        name: "Confirm import preferences",
        exact: true,
      }),
    ).toBeVisible({ timeout: 60000 });
    await page
      .getByRole("button", {
        name: "Confirm and start background import",
        exact: true,
      })
      .click();
    await page.goto("/admin/dashboard");
    await expect
      .poll(
        async () =>
          Number(
            (
              await db.query(
                "select (select count(*) from public.admin_tasks where batch_id=$1 and status in ('pending','running','retry'))+(select count(*) from public.sync_runs where import_batch_id=$1 and status in ('pending','running','retry')) n",
                [id],
              )
            ).rows[0].n,
          ),
        { timeout: 180000 },
      )
      .toBe(0);
    const batch = (
      await db.query(
        "select id,status,companies_created,boards_created,companies_reused,boards_reused,failed_rows from public.company_import_batches where id=$1",
        [id],
      )
    ).rows[0];
    expect(batch.status).toBe("completed");
    expect(batch.companies_created).toBe(pass === 0 && before === 0 ? 3 : 0);
    expect(batch.boards_created).toBe(pass === 0 && before === 0 ? 3 : 0);
    expect(batch.failed_rows).toBe(0);
    const sync = (
      await db.query(
        "select provider,status,new_jobs,updated_jobs,unchanged_jobs,snapshot_complete,worker_id from public.sync_runs where import_batch_id=$1 order by provider",
        [id],
      )
    ).rows;
    expect(sync).toHaveLength(3);
    expect(
      sync.every((r: any) => r.status === "completed" && r.snapshot_complete),
    ).toBe(true);
    runs.push({ pass: pass + 1, batch, sync });
    await page.goto("/admin/companies/import/" + id);
    await page.screenshot({
      path: "qa/evidence/final-admin/FQA-CSV-CLEAN-" + pass + ".png",
      fullPage: true,
    });
  }
  const counts = (
    await db.query(
      "select (select count(*)::int from public.companies) companies,(select count(*)::int from public.company_boards) boards,(select count(*)::int from public.jobs) jobs,(select count(*)::int from(select board_id,external_job_id from public.jobs group by board_id,external_job_id having count(*)>1)d) duplicate_identities",
    )
  ).rows[0];
  expect(counts.companies).toBe(3);
  expect(counts.boards).toBe(3);
  expect(counts.jobs).toBeGreaterThan(0);
  expect(counts.duplicate_identities).toBe(0);
  await writeFile(
    "qa/evidence/final-admin/clean-csv.json",
    JSON.stringify(
      { status: "Passed", initial_companies: before, runs, counts },
      null,
      2,
    ),
  );
});
