import { test, expect, type Page } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { Pool } from "pg";
const environment = JSON.parse(
  await readFile(".local-checks/final-admin/environment.json", "utf8"),
);
if (
  environment.base_url !== "http://127.0.0.1:5175" ||
  environment.database_port !== 55447
)
  throw Error("Dedicated live QA environment required");
const root = environment.root,
  origin = environment.base_url;
const keys = JSON.parse(await readFile(join(root, "local-keys.json"), "utf8"));
const db = new Pool({
  host: "127.0.0.1",
  port: 55447,
  user: "postgres",
  database: "postgres",
  password: keys.password,
  max: 4,
});
const evidence = "qa/evidence/final-admin";
const companies = [
  {
    name: "Cloudflare",
    website: "https://www.cloudflare.com",
    careers: "https://www.cloudflare.com/careers/jobs/",
    provider: "greenhouse",
    identifier: "cloudflare",
    region: "global",
    board: "https://job-boards.greenhouse.io/cloudflare",
  },
  {
    name: "Spotify",
    website: "https://www.spotify.com",
    careers: "https://www.lifeatspotify.com/jobs",
    provider: "lever",
    identifier: "spotify",
    region: "global",
    board: "https://jobs.lever.co/spotify",
  },
  {
    name: "Notion",
    website: "https://www.notion.com",
    careers: "https://www.notion.com/careers",
    provider: "ashby",
    identifier: "notion",
    region: "global",
    board: "https://jobs.ashbyhq.com/notion",
  },
  {
    name: "Prima",
    website: "https://www.helloprima.com",
    careers: "https://www.helloprima.com/careers/jobs",
    provider: "lever",
    identifier: "prima",
    region: "eu",
    board: "https://jobs.eu.lever.co/prima",
  },
];
const cases: any[] = [],
  network: any[] = [],
  errors: string[] = [],
  performanceRows: any[] = [],
  state: any = { companies: [] };
async function save() {
  await writeFile(
    evidence + "/journey-cases.json",
    JSON.stringify(cases, null, 2),
  );
  await writeFile(
    evidence + "/network-status.json",
    JSON.stringify(network, null, 2),
  );
  await writeFile(
    evidence + "/browser-console-errors.json",
    JSON.stringify(errors, null, 2),
  );
  await writeFile(
    evidence + "/page-performance.json",
    JSON.stringify(performanceRows, null, 2),
  );
  await writeFile(
    evidence + "/live/journey-state.json",
    JSON.stringify(state, null, 2),
  );
}
async function check(
  id: string,
  phase: string,
  title: string,
  steps: string[],
  expected: string,
  action: () => Promise<unknown>,
) {
  await test.step(id + " " + title, async () => {
    const started = new Date(),
      clock = performance.now();
    try {
      const actual = await action();
      cases.push({
        id,
        phase,
        prd_requirement: title,
        title,
        category: "Live browser / API / database",
        preconditions:
          "Isolated live environment, authenticated QA administrator, verified public company sources",
        data: companies.map((c) => c.name),
        steps,
        expected,
        actual,
        status: "Passed",
        started_at: started.toISOString(),
        duration_ms: Math.round(performance.now() - clock),
        evidence: evidence + "/" + id + ".png",
      });
    } catch (error) {
      cases.push({
        id,
        phase,
        prd_requirement: title,
        title,
        category: "Live browser / API / database",
        preconditions: "Dedicated live QA environment",
        data: companies.map((c) => c.name),
        steps,
        expected,
        actual: (error as Error).message,
        status: "Failed",
        severity: "Pending triage",
        started_at: started.toISOString(),
        duration_ms: Math.round(performance.now() - clock),
        evidence: evidence + "/" + id + ".png",
      });
      throw error;
    } finally {
      await save();
    }
  });
}
async function screen(page: Page, id: string) {
  await page.screenshot({ path: evidence + "/" + id + ".png", fullPage: true });
}
async function navigate(page: Page, path: string) {
  const started = performance.now();
  await page.goto(path);
  await expect(
    page.locator(".adm-page-header h1, .adm-page-heading h1, h1").first(),
  ).toBeVisible();
  performanceRows.push({
    path,
    load_ms: Math.round(performance.now() - started),
  });
}
async function confirm(
  page: Page,
  label: string,
  reason = "Final isolated administrator QA",
) {
  await page.getByRole("button", { name: label, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Reason", { exact: true }).fill(reason);
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}
test.afterAll(async () => {
  await db.end();
});
test("FQA-LIVE — complete real-company administrator journey", async ({
  page,
  context,
}) => {
  await mkdir(evidence + "/live", { recursive: true });
  const credentials = JSON.parse(
    await readFile(join(root, "qa-credentials.json"), "utf8"),
  );
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    const url = new URL(r.url());
    if (url.origin === origin && url.pathname.startsWith("/api/admin/"))
      network.push({
        at: new Date().toISOString(),
        path: url.pathname,
        method: r.request().method(),
        status: r.status(),
      });
  });
  await check(
    "FQA-LOGIN",
    "2",
    "Actual administrator login persists through refresh",
    [
      "Open admin login",
      "Fill generated QA credentials",
      "Submit",
      "Refresh protected dashboard",
    ],
    "Verified administrator dashboard and persistent session",
    async () => {
      await page.goto("/admin/login");
      await page
        .getByLabel("Email address", { exact: true })
        .fill(credentials.email);
      await page
        .getByLabel("Password", { exact: true })
        .fill(credentials.password);
      await page
        .getByRole("button", { name: "Sign in to admin", exact: true })
        .click();
      await expect(page).toHaveURL(/\/admin\/dashboard$/);
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Dashboard", level: 1, exact: true }),
      ).toBeVisible();
      await screen(page, "FQA-LOGIN");
      return {
        email: credentials.email,
        login_url: origin + "/admin/login",
        persistent: true,
      };
    },
  );
  await context.tracing.start({
    screenshots: false,
    snapshots: false,
    sources: false,
  });
  try {
    for (const c of companies) {
      let organization: any;
      await check(
        "FQA-COMPANY-" + c.identifier,
        "4",
        "Register " + c.name + " through company forms",
        [
          "Open Companies",
          "Add company",
          "Fill official website and career URL",
          "Save",
          "Read PostgreSQL",
        ],
        "One active company with correct domain and actual persistent identity",
        async () => {
          organization = (
            await db.query(
              "select * from public.companies where website_domain=$1",
              [new URL(c.website).hostname.replace(/^www\./, "")],
            )
          ).rows[0];
          if (!organization) {
            await navigate(page, "/admin/companies");
            await page
              .getByRole("link", { name: "Add Company", exact: true })
              .click();
            await page.getByLabel(/^Company name/).fill(c.name);
            await page.getByLabel("Official website URL").fill(c.website);
            await page.getByLabel("Official career page URL").fill(c.careers);
            await page
              .getByRole("button", { name: "Save Company", exact: true })
              .click();
            await expect(page.getByRole("status")).toContainText(
              "Company created successfully",
            );
            organization = (
              await db.query("select * from public.companies where id=$1", [
                page.url().split("/").at(-1),
              ])
            ).rows[0];
          }
          expect(organization.name).toBe(c.name);
          expect(organization.status).toBe("active");
          await screen(page, "FQA-COMPANY-" + c.identifier);
          return {
            id: organization.id,
            name: organization.name,
            domain: organization.website_domain,
          };
        },
      );
      let board: any;
      await check(
        "FQA-BOARD-" + c.identifier,
        "5",
        "Configure and verify " + c.name + " live ATS",
        [
          "Open ATS Configuration",
          "Add board",
          "Detect official provider",
          "Test connection against live API",
          "Save verified board",
        ],
        "Correct provider, region, identifier and connected persisted board",
        async () => {
          await navigate(
            page,
            "/admin/companies/" + organization.id + "?tab=ats",
          );
          board = (
            await db.query(
              "select * from public.company_boards where company_id=$1 and board_identifier=$2",
              [organization.id, c.identifier],
            )
          ).rows[0];
          if (!board) {
            await page
              .getByRole("button", { name: "Add ATS Board", exact: true })
              .click();
            const d = page.getByRole("dialog");
            await d
              .getByLabel("Board name", { exact: false })
              .fill(c.name + " careers");
            await d
              .getByLabel("Official ATS board URL", { exact: true })
              .fill(c.board);
            await d
              .getByRole("button", { name: "Detect provider", exact: true })
              .click();
            await expect(
              d.getByLabel("ATS provider", { exact: false }),
            ).toHaveAttribute("data-value", c.provider);
            let connection: any;
            for (let attempt = 0; attempt < 2; attempt++) {
              const response = page.waitForResponse(
                (r) =>
                  r.url().endsWith("/api/admin/ats/test") &&
                  r.request().method() === "POST",
              );
              await d
                .getByRole("button", { name: "Test Connection", exact: true })
                .click();
              connection = (await (await response).json()).result;
              if (connection?.status === "connected") break;
              if (
                !["NETWORK_ERROR", "TIMEOUT"].includes(connection?.error_code)
              )
                break;
              await page.waitForTimeout(3000);
            }
            expect(
              connection?.status,
              JSON.stringify({
                status: connection?.status,
                code: connection?.error_code,
              }),
            ).toBe("connected");
            await expect(
              d.getByText("Connection successful", { exact: true }),
            ).toBeVisible();
            await d
              .getByRole("button", { name: "Save ATS Board", exact: true })
              .click();
            await expect(page.getByRole("dialog")).toHaveCount(0);
            board = (
              await db.query(
                "select * from public.company_boards where company_id=$1 and board_identifier=$2",
                [organization.id, c.identifier],
              )
            ).rows[0];
          }
          expect(board.provider).toBe(c.provider);
          expect(board.api_region).toBe(c.region);
          expect(board.connection_status).toBe("connected");
          expect(board.last_test_job_count).toBeGreaterThan(0);
          await screen(page, "FQA-BOARD-" + c.identifier);
          return {
            id: board.id,
            provider: board.provider,
            region: board.api_region,
            last_tested_at: board.last_tested_at,
            jobs: board.last_test_job_count,
          };
        },
      );
      let extraction: any, normalized: any, ingestion: any;
      await check(
        "FQA-EXTRACT-" + c.identifier,
        c.provider === "greenhouse" ? "6" : "10",
        "Fetch and normalize " + c.name + " live jobs",
        [
          "Open board actions",
          "Fetch Jobs",
          "Inspect actual preview",
          "Normalize Jobs",
          "Inspect normalized preview",
        ],
        "Complete source snapshot, valid preview and normalized data without fabricated optional fields",
        async () => {
          await page
            .getByRole("button", {
              name: "Actions for " + board.board_name,
              exact: true,
            })
            .click();
          const reply = page.waitForResponse(
            (r) =>
              r.url().includes("/boards/" + board.id + "/extract") &&
              r.request().method() === "POST",
          );
          await page
            .getByRole("menuitem", { name: "Fetch Jobs", exact: true })
            .click();
          const response = await reply;
          expect(response.status()).toBe(200);
          extraction = await response.json();
          if (
            extraction.status === "failed" &&
            ["NETWORK_ERROR", "TIMEOUT"].includes(extraction.error?.code)
          ) {
            await page
              .getByRole("dialog")
              .getByRole("button", { name: "Close preview", exact: true })
              .click();
            await page.waitForTimeout(3000);
            await page
              .getByRole("button", {
                name: "Actions for " + board.board_name,
                exact: true,
              })
              .click();
            const retry = page.waitForResponse(
              (r) =>
                r.url().includes("/boards/" + board.id + "/extract") &&
                r.request().method() === "POST",
            );
            await page
              .getByRole("menuitem", { name: "Fetch Jobs", exact: true })
              .click();
            extraction = await (await retry).json();
          }
          expect(extraction.status).toBe("success");
          expect(extraction.snapshot_complete).toBe(true);
          expect(extraction.extracted).toBeGreaterThan(0);
          const d = page.getByRole("dialog");
          await expect(
            d.getByRole("heading", {
              name: "Extraction completed",
              exact: true,
            }),
          ).toBeVisible();
          expect(extraction.jobs.length).toBeGreaterThanOrEqual(10);
          await d
            .getByRole("button", {
              name: extraction.jobs[0].title,
              exact: true,
            })
            .first()
            .click();
          await expect(
            d.getByRole("link", { name: "Application URL ↗", exact: true }),
          ).toHaveAttribute("href", extraction.jobs[0].apply_url);
          const normalizedReply = page.waitForResponse(
            (r) =>
              r.url().includes("/normalization/extractions/") &&
              r.request().method() === "POST",
          );
          await d
            .getByRole("button", { name: "Normalize Jobs", exact: true })
            .click();
          const nr = await normalizedReply;
          expect(nr.status()).toBe(200);
          normalized = await nr.json();
          await expect(
            d.getByRole("region", { name: "Normalized jobs preview" }),
          ).toBeVisible();
          await screen(page, "FQA-EXTRACT-" + c.identifier);
          await writeFile(
            join(root, "preview-" + c.identifier + ".json"),
            JSON.stringify({ extraction, normalized }),
            { mode: 0o600 },
          );
          await d
            .getByRole("button", { name: "Close preview", exact: true })
            .click();
          return {
            status: extraction.status,
            received: extraction.received,
            extracted: extraction.extracted,
            preview_rows: extraction.jobs.length,
            normalized: normalized.count,
            normalization_version: normalized.version,
            complete: extraction.snapshot_complete,
          };
        },
      );
      await check(
        "FQA-IMPORT-" + c.identifier,
        "8",
        "Import " + c.name + " jobs through administrator UI",
        [
          "Board actions",
          "Import Jobs",
          "Confirm import",
          "Inspect permanent job identities and history",
        ],
        "Actual accepted source jobs permanently stored with correct company and board",
        async () => {
          const beforeStored = (
            await db.query(
              "select count(*)::int n from public.jobs where board_id=$1",
              [board.id],
            )
          ).rows[0].n;
          await page
            .getByRole("button", {
              name: "Actions for " + board.board_name,
              exact: true,
            })
            .click();
          await page
            .getByRole("menuitem", { name: "Import Jobs", exact: true })
            .click();
          const d = page.getByRole("dialog"),
            reply = page.waitForResponse(
              (r) =>
                r.url().includes("/boards/" + board.id + "/import") &&
                r.request().method() === "POST",
            );
          await d
            .getByRole("button", { name: "Import Jobs", exact: true })
            .click();
          const r = await reply;
          expect(r.status()).toBe(200);
          ingestion = await r.json();
          await expect(
            d.getByRole("heading", { name: "Import completed", exact: true }),
          ).toBeVisible();
          expect(ingestion.failed_jobs).toBe(0);
          expect(ingestion.snapshot_complete).toBe(true);
          const counts = (
            await db.query(
              "select count(*)::int total,count(distinct external_job_id)::int identities,count(*) filter(where company_id<>$2)::int wrong_company from public.jobs where board_id=$1",
              [board.id, organization.id],
            )
          ).rows[0];
          expect(counts.total).toBe(beforeStored + ingestion.new_jobs);
          expect(counts.total).toBe(counts.identities);
          expect(counts.wrong_company).toBe(0);
          await screen(page, "FQA-IMPORT-" + c.identifier);
          await d
            .getByRole("button", { name: "Close import", exact: true })
            .click();
          return { ingestion, counts };
        },
      );
      state.companies.push({
        ...c,
        company_id: organization.id,
        board_id: board.id,
        extraction: {
          ...extraction,
          jobs: undefined,
          normalization_preview_id: undefined,
        },
        ingestion,
      });
      await save();
      // Respect the unchanged five-extractions/minute actor limit during real preview + import flows.
      await page.waitForTimeout(31000);
    }
    const company = state.companies[0];
    const candidate = (
      await db.query(
        "select j.id,j.title_original,e.data->>'title_normalized' title from public.jobs j join public.job_effective_values e on e.job_id=j.id where j.board_id=$1 and cardinality(e.publication_errors)=0 order by j.id limit 1",
        [company.board_id],
      )
    ).rows[0];
    expect(candidate).toBeTruthy();
    state.selected_job_id = candidate.id;
    await check(
      "FQA-PUBLISH",
      "9",
      "Publish hide and restore a real eligible job",
      [
        "Open actual stored job",
        "Publish with reason",
        "Check eligibility",
        "Hide",
        "Check ineligibility",
        "Restore draft",
      ],
      "Visibility and customer eligibility follow verified effective data",
      async () => {
        await navigate(page, "/admin/jobs/" + candidate.id);
        await confirm(page, "Publish Job");
        await expect(
          page.getByText("Customer eligible", { exact: true }),
        ).toBeVisible();
        expect(
          (
            await db.query(
              "select is_customer_eligible from public.jobs where id=$1",
              [candidate.id],
            )
          ).rows[0].is_customer_eligible,
        ).toBe(true);
        await confirm(page, "Hide Job");
        expect(
          (
            await db.query(
              "select is_customer_eligible from public.jobs where id=$1",
              [candidate.id],
            )
          ).rows[0].is_customer_eligible,
        ).toBe(false);
        await confirm(page, "Restore to Draft");
        await screen(page, "FQA-PUBLISH");
        return { id: candidate.id, published_then_hidden_then_draft: true };
      },
    );
    await check(
      "FQA-OVERRIDE",
      "9",
      "Correct effective title while preserving original source",
      [
        "Edit real stored job",
        "Save correction reason",
        "Compare source and effective title",
      ],
      "Source original unchanged and effective title corrected",
      async () => {
        await page.getByRole("link", { name: "Edit Job", exact: true }).click();
        await page
          .getByLabel("Effective job title", { exact: true })
          .fill("QA reviewed " + candidate.title);
        await page
          .getByLabel("Correction reason", { exact: true })
          .fill("Final QA isolated correction, source remains unchanged");
        await page
          .getByRole("button", { name: "Save corrections", exact: true })
          .click();
        await expect(
          page.getByRole("heading", {
            level: 1,
            name: "QA reviewed " + candidate.title,
            exact: true,
          }),
        ).toBeVisible();
        const row = (
          await db.query(
            "select j.title_original,e.data->>'title_normalized' title from public.jobs j join public.job_effective_values e on e.job_id=j.id where j.id=$1",
            [candidate.id],
          )
        ).rows[0];
        expect(row.title_original).toBe(candidate.title_original);
        expect(row.title).toBe("QA reviewed " + candidate.title);
        await screen(page, "FQA-OVERRIDE");
        return row;
      },
    );
    const manualTitle = "Fictional Final QA Software Engineer " + Date.now();
    await check(
      "FQA-MANUAL",
      "9",
      "Create publish close and reopen a fictional manual QA job",
      [
        "Create manual job",
        "Normalize",
        "Save draft",
        "Publish",
        "Close",
        "Reopen",
      ],
      "Manual source identity remains distinct and lifecycle works",
      async () => {
        await navigate(
          page,
          "/admin/jobs/new?company_id=" + company.company_id,
        );
        await page
          .getByLabel("Original job title", { exact: true })
          .fill(manualTitle);
        await page
          .getByLabel("Original locations", { exact: true })
          .fill("London, UK; Berlin, Germany");
        await page
          .getByLabel("Original job description", { exact: true })
          .fill(
            "<p>This is a clearly fictional QA vacancy for isolated testing only.</p>",
          );
        await page
          .getByLabel("Official application URL", { exact: true })
          .fill("https://qa.example.test/manual-" + Date.now());
        await page
          .getByRole("button", { name: "Run normalization", exact: true })
          .click();
        await expect(
          page.getByRole("heading", {
            name: "Normalized suggestions and selections",
          }),
        ).toBeVisible();
        await page
          .getByRole("button", { name: "Save as Draft", exact: true })
          .click();
        await expect(
          page.getByRole("heading", {
            level: 1,
            name: manualTitle,
            exact: true,
          }),
        ).toBeVisible();
        state.manual_job_id = page.url().split("/").at(-1);
        await confirm(page, "Publish Job");
        await confirm(page, "Close Manual Job");
        await confirm(page, "Reopen Manual Job");
        await screen(page, "FQA-MANUAL");
        return { id: state.manual_job_id, source: "manual", reopened: true };
      },
    );
    const stable = (
      await db.query(
        "select id,external_job_id,board_id,first_seen_at from public.jobs where source_provider<>'manual' order by id",
      )
    ).rows;
    for (const c of state.companies) {
      await check(
        "FQA-SYNC-" + c.identifier,
        "11",
        "Live Sync Now for " + c.name,
        [
          "Open actual board schedule",
          "Click Sync Now",
          "Leave page",
          "Observe independent worker",
          "Return to run history",
        ],
        "Persistent task completes with no duplicate identities and corrections retained",
        async () => {
          await navigate(page, "/admin/sync?board=" + c.board_id);
          await page
            .getByRole("button", { name: "Sync Now", exact: true })
            .click();
          await expect(page.getByRole("status")).toContainText(
            "Queued synchronization",
          );
          await navigate(page, "/admin/dashboard");
          await expect
            .poll(
              async () =>
                Number(
                  (
                    await db.query(
                      "select count(*) n from public.sync_runs where board_id=$1 and status in ('pending','running','retry')",
                      [c.board_id],
                    )
                  ).rows[0].n,
                ),
              { timeout: 180000 },
            )
            .toBe(0);
          const run = (
            await db.query(
              "select id,status,new_jobs,updated_jobs,unchanged_jobs,failed_jobs,snapshot_complete,worker_id,started_at,completed_at from public.sync_runs where board_id=$1 order by scheduled_at desc limit 1",
              [c.board_id],
            )
          ).rows[0];
          expect(run.status).toBe("completed");
          expect(run.snapshot_complete).toBe(true);
          expect(run.failed_jobs).toBe(0);
          c.synchronization = run;
          await navigate(
            page,
            "/admin/sync?tab=History&board_id=" + c.board_id,
          );
          await expect(
            page
              .getByRole("row")
              .filter({ hasText: c.name + " careers" })
              .first(),
          ).toContainText("completed");
          await screen(page, "FQA-SYNC-" + c.identifier);
          return run;
        },
      );
    }
    await check(
      "FQA-STABILITY",
      "8,9,11",
      "Live synchronization preserves source identity discovery dates overrides and manual jobs",
      [
        "Compare pre/post job identity rows",
        "Read effective override",
        "Read manual source state",
      ],
      "No duplicate identity or discovery-date change; correction/manual state preserved",
      async () => {
        const after = (
          await db.query(
            "select id,external_job_id,board_id,first_seen_at from public.jobs where source_provider<>'manual' order by id",
          )
        ).rows;
        const map = new Map(after.map((x: any) => [x.id, x]));
        for (const row of stable) {
          const value: any = map.get(row.id);
          expect(value).toBeTruthy();
          expect(value.first_seen_at).toEqual(row.first_seen_at);
        }
        const title = (
          await db.query(
            "select data->>'title_normalized' title from public.job_effective_values where job_id=$1",
            [candidate.id],
          )
        ).rows[0].title;
        expect(title).toBe("QA reviewed " + candidate.title);
        expect(
          (
            await db.query(
              "select source_status from public.jobs where id=$1",
              [state.manual_job_id],
            )
          ).rows[0].source_status,
        ).toBe("active");
        expect(
          (
            await db.query(
              "select count(*)::int n from(select board_id,external_job_id from public.jobs where board_id is not null group by board_id,external_job_id having count(*)>1) d",
            )
          ).rows[0].n,
        ).toBe(0);
        return {
          before: stable.length,
          after: after.length,
          override_preserved: true,
          manual_preserved: true,
        };
      },
    );
    await check(
      "FQA-CSV-REPEAT",
      "12",
      "Upload real-company CSV and reuse companies boards and stored jobs",
      [
        "Open import UI",
        "Download template",
        "Upload real-company fixture",
        "Map and validate",
        "Confirm preserving defaults",
        "Observe worker history",
      ],
      "No duplicate companies boards or jobs; accurate reused counts",
      async () => {
        await navigate(page, "/admin/companies/import");
        const template = await context.request.get(
          "/api/admin/company-imports/template",
        );
        expect(template.status()).toBe(200);
        await page
          .getByLabel("CSV file", { exact: true })
          .setInputFiles("qa/fixtures/real-companies.csv");
        await page
          .getByRole("button", { name: "Upload CSV", exact: true })
          .click();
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
        await navigate(page, "/admin/dashboard");
        await expect
          .poll(
            async () =>
              (
                await db.query(
                  "select status from public.company_import_batches where id=$1",
                  [id],
                )
              ).rows[0].status,
            { timeout: 120000 },
          )
          .toBe("completed");
        const batch = (
          await db.query(
            "select id,status,companies_created,companies_reused,boards_created,boards_reused,failed_rows from public.company_import_batches where id=$1",
            [id],
          )
        ).rows[0];
        expect(batch.companies_created).toBe(0);
        expect(batch.boards_created).toBe(0);
        expect(batch.companies_reused).toBe(3);
        expect(batch.boards_reused).toBe(3);
        await navigate(page, "/admin/companies/import/" + id);
        await screen(page, "FQA-CSV-REPEAT");
        return batch;
      },
    );
    await check(
      "FQA-MODULES",
      "3,12",
      "Explore every administrator module and verify actual statistics",
      [
        "Open all ten modules",
        "Compare monitoring and dashboard counts to PostgreSQL",
        "Exercise viewport sizes",
      ],
      "Functional protected pages, consistent real counts, no obsolete placeholders or horizontal viewport overflow",
      async () => {
        for (const [path, title] of [
          ["dashboard", "Dashboard"],
          ["companies", "Companies"],
          ["jobs", "Jobs"],
          ["integrations", "ATS Integrations"],
          ["sync", "Synchronization"],
          ["normalization", "Normalization"],
          ["monitoring", "Monitoring"],
          ["users", "Users"],
          ["audit-logs", "Audit Logs"],
          ["settings", "Settings"],
        ]) {
          await navigate(page, "/admin/" + path);
          await expect(
            page.getByRole("heading", { name: title, level: 1, exact: true }),
          ).toBeVisible();
          await expect(
            page.getByText("Planned module", { exact: true }),
          ).toHaveCount(0);
        }
        const stats = await (
            await context.request.get("/api/admin/dashboard")
          ).json(),
          count = (await db.query("select count(*)::int n from public.jobs"))
            .rows[0].n;
        expect(stats.jobs.total).toBe(count);
        for (const tab of [
          "Overview",
          "Providers",
          "Queue",
          "Workers",
          "Freshness",
          "Quality",
          "Imports",
          "Alerts",
        ]) {
          await navigate(page, "/admin/monitoring?tab=" + tab);
          await expect(
            page.getByRole("heading", {
              name: "Monitoring",
              level: 1,
              exact: true,
            }),
          ).toBeVisible();
        }
        for (const width of [1920, 1440, 1280, 1024, 768, 390]) {
          await page.setViewportSize({ width, height: 900 });
          await navigate(page, "/admin/companies");
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true);
          await screen(page, "FQA-VIEW-" + width);
        }
        await page.setViewportSize({ width: 1440, height: 900 });
        await screen(page, "FQA-MODULES");
        return {
          actual_jobs: count,
          displayed_jobs: stats.jobs.total,
          viewports: [1920, 1440, 1280, 1024, 768, 390],
          modules: 10,
        };
      },
    );
    await check(
      "FQA-LOGOUT",
      "2",
      "Logout revokes the browser session",
      ["Open account menu", "Sign out", "Attempt protected API"],
      "Session no longer authorizes administrator APIs",
      async () => {
        await page
          .getByRole("button", { name: "Open account menu", exact: true })
          .click();
        await page.getByRole("menuitem", { name: /Sign out|Log out/ }).click();
        await expect(page).toHaveURL(/\/admin\/login/);
        await expect
          .poll(async () =>
            (await context.request.get("/api/admin/dashboard")).status(),
          )
          .toBe(401);
        return { unauthenticated_status: 401 };
      },
    );
  } finally {
    await context.tracing
      .stop({ path: join(root, "journey-private-trace.zip") })
      .catch(async (error) => {
        await writeFile(
          evidence + "/trace-collection-error.json",
          JSON.stringify({ error: error.message }),
        );
      });
    await save();
  }
});
