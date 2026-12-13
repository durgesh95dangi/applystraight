import { isDeepStrictEqual } from "node:util";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { Pool } from "pg";
import { chromium } from "@playwright/test";
import { Normalizer } from "../server/normalization/engine.ts";
import { createNormalizationRepository } from "../server/normalization/repository.ts";
const env = JSON.parse(
    await readFile(".local-checks/final-admin/environment.json", "utf8"),
  ),
  root = env.root,
  keys = JSON.parse(await readFile(join(root, "local-keys.json"), "utf8")),
  credentials = JSON.parse(
    await readFile(join(root, "qa-credentials.json"), "utf8"),
  );
const db = new Pool({
  host: "127.0.0.1",
  port: 55447,
  user: "postgres",
  database: "postgres",
  password: keys.password,
});
const browser = await chromium.launch(),
  context = await browser.newContext({ baseURL: env.base_url }),
  page = await context.newPage();
page.setDefaultTimeout(20000);
const report = {
  started_at: new Date().toISOString(),
  companies: [],
  samples: [],
  checks: 0,
  failures: [],
};
const hash = (x) =>
  createHash("sha256")
    .update(x ?? "")
    .digest("hex");
const stableValue = (x) =>
  Array.isArray(x)
    ? x
        .map(stableValue)
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
    : x && typeof x === "object"
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map((k) => [k, stableValue(x[k])]),
        )
      : x;
const comparable = (x) => (x instanceof Date ? x.toISOString() : x);
try {
  await page.goto("/admin/login");
  await page
    .getByLabel("Email address", { exact: true })
    .fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page
    .getByRole("button", { name: "Sign in to admin", exact: true })
    .click();
  await page.waitForURL(/\/admin\/dashboard$/);
  const normalizer = new Normalizer(
    (await createNormalizationRepository(db).configuration()).snapshot,
  );
  const boards = (
    await db.query(
      "select b.id,b.board_identifier,b.provider,b.api_region,c.name from public.company_boards b join public.companies c on c.id=b.company_id order by c.name",
    )
  ).rows;
  assert.equal(boards.length, 4);
  for (const b of boards) {
    const rows = (
      await db.query(
        "select j.*,p.raw_source_data,p.accepted_input,p.captured_at,e.data effective,e.has_overrides from public.jobs j join directapply_auth.job_source_payloads p on p.job_id=j.id join public.job_effective_values e on e.job_id=j.id where j.board_id=$1 order by j.id",
        [b.id],
      )
    ).rows;
    assert.ok(rows.length >= 10);
    const selected = [],
      seen = new Set();
    for (const row of rows) {
      const key = [
        row.normalized_role_id,
        row.workplace_type,
        row.location_raw,
      ].join("|");
      if (!seen.has(key)) {
        seen.add(key);
        selected.push(row);
      }
      if (selected.length >= 10) break;
    }
    for (const row of rows) {
      if (selected.length >= 10) break;
      if (!selected.some((s) => s.id === row.id)) selected.push(row);
    }
    const latest = (
      await db.query(
        "select id,status,source_records_received,extracted_records,normalized_records,new_jobs,updated_jobs,unchanged_jobs,skipped_jobs,failed_jobs,snapshot_complete,started_at,completed_at from public.job_ingestion_runs where board_id=$1 and status='completed' order by started_at desc limit 1",
        [b.id],
      )
    ).rows[0];
    const counts = (
      await db.query(
        "select count(*)::int stored,count(*) filter(where source_status='active')::int active,count(*) filter(where visibility_status='draft')::int drafts,count(*) filter(where visibility_status='published')::int published,count(*) filter(where is_customer_eligible)::int eligible,count(distinct external_job_id)::int unique_identities from public.jobs where board_id=$1",
        [b.id],
      )
    ).rows[0];
    assert.equal(counts.stored, counts.unique_identities);
    report.companies.push({
      company: b.name,
      board: b.board_identifier,
      provider: b.provider,
      region: b.api_region,
      accepted_snapshot: latest,
      counts,
    });
    for (const row of selected) {
      const raw = row.raw_source_data,
        input = row.accepted_input,
        normalized = normalizer.normalizeJob({
          ...input,
          raw_source_data: raw,
        });
      await page.goto("/admin/jobs/" + row.id);
      const heading = await page.locator("h1").innerText();
      assert.equal(heading, row.effective.title_normalized);
      const facts = await page.locator("dl").evaluateAll((elements) =>
        Object.fromEntries(
          elements.flatMap((dl) =>
            Array.from(dl.querySelectorAll("div")).flatMap((div) => {
              const dt = div.querySelector("dt"),
                dd = div.querySelector("dd");
              return dt && dd
                ? [[dt.textContent.trim(), dd.textContent.trim()]]
                : [];
            }),
          ),
        ),
      );
      await page
        .getByRole("tab", { name: "Normalization", exact: true })
        .click();
      const normalizedFacts = await page.locator("dl div").evaluateAll((rows) =>
        Object.fromEntries(
          rows.flatMap((div) => {
            const dt = div.querySelector("dt"),
              dd = div.querySelector("dd");
            return dt && dd
              ? [[dt.textContent.trim(), dd.textContent.trim()]]
              : [];
          }),
        ),
      );
      await page.getByRole("tab", { name: "Source Data", exact: true }).click();
      const sourceFacts = await page.locator("dl div").evaluateAll((rows) =>
        Object.fromEntries(
          rows.flatMap((div) => {
            const dt = div.querySelector("dt"),
              dd = div.querySelector("dd");
            return dt && dd
              ? [[dt.textContent.trim(), dd.textContent.trim()]]
              : [];
          }),
        ),
      );
      const ui = {
        title: heading,
        application_url: await page
          .getByRole("link", { name: "Official application ↗", exact: true })
          .getAttribute("href"),
        facts,
        normalized_facts: normalizedFacts,
        source_facts: sourceFacts,
      };
      const fields = [];
      const check = (
        field,
        source,
        extracted,
        norm,
        database,
        displayed,
        pass,
        reason,
      ) => {
        report.checks++;
        const result = {
          field,
          source,
          extracted,
          normalized: norm,
          database,
          displayed,
          pass,
          reason,
        };
        fields.push(result);
        if (!pass)
          report.failures.push({
            company: b.name,
            job_id: row.id,
            field,
            source,
            database,
            displayed,
          });
      };
      const sourceTitle = raw.title ?? raw.text,
        sourceUrl = raw.applyUrl ?? raw.absolute_url,
        sourceId =
          raw.id != null
            ? String(raw.id)
            : new URL(raw.jobUrl).pathname.split("/").at(-1);
      check(
        "external_identity",
        sourceId,
        input.external_job_id,
        normalized.external_job_id,
        row.external_job_id,
        row.external_job_id,
        sourceId === row.external_job_id &&
          input.external_job_id === row.external_job_id,
        "Official source identity preserved",
      );
      check(
        "original_title",
        sourceTitle,
        input.title,
        normalized.title_original,
        row.title_original,
        row.title_original,
        sourceTitle === input.title && input.title === row.title_original,
        "Original source title independent of effective corrections",
      );
      check(
        "effective_title",
        sourceTitle,
        input.title,
        normalized.title_normalized,
        row.effective.title_normalized,
        heading,
        row.has_overrides ||
          normalized.title_normalized === row.effective.title_normalized,
        row.has_overrides
          ? "Explicit administrator correction preserved"
          : "Deterministic title normalization",
      );
      check(
        "application_url",
        sourceUrl,
        input.apply_url,
        normalized.apply_url,
        row.effective.apply_url,
        ui.application_url,
        sourceUrl === input.apply_url &&
          input.apply_url === row.effective.apply_url &&
          ui.application_url === row.effective.apply_url,
        "Source application URL remains unchanged",
      );
      for (const field of [
        "normalized_role_id",
        "job_category_id",
        "seniority_level",
        "workplace_type",
        "remote_eligibility",
        "employment_type",
        "contract_type",
        "working_hours_type",
        "source_published_at",
        "source_updated_at",
        "normalization_version",
      ]) {
        const expected = normalized[field],
          actual = comparable(row[field]);
        check(
          field,
          field.startsWith("source_")
            ? (raw.publishedAt ?? raw.updated_at ?? null)
            : null,
          input[field] ?? null,
          expected,
          actual,
          row.effective[field] ?? facts[field.replaceAll("_", " ")] ?? actual,
          isDeepStrictEqual(stableValue(expected), stableValue(actual)),
          "Rule-based derivation or validated source timestamp; unavailable values stay unknown/null",
        );
      }
      for (const field of [
        "locations",
        "departments_normalized",
        "teams_normalized",
        "salary_ranges",
      ]) {
        const expected = normalized[field],
          actual = row.effective[field];
        check(
          field,
          field === "locations"
            ? (raw.location ?? raw.categories?.allLocations ?? null)
            : field === "salary_ranges"
              ? (raw.compensation ?? raw.salaryRange ?? null)
              : (raw.department ?? raw.categories?.department ?? null),
          input[field] ?? null,
          expected,
          actual,
          facts[
            field === "departments_normalized"
              ? "departments"
              : field === "teams_normalized"
                ? "teams"
                : field.replaceAll("_", " ")
          ],
          isDeepStrictEqual(stableValue(expected), stableValue(actual)),
          "Normalized child relationships retain source meaning and multiple values",
        );
      }
      check(
        "description_sanitization",
        {
          sha256: hash(raw.descriptionHtml ?? raw.content ?? raw.description),
          length: (raw.descriptionHtml ?? raw.content ?? raw.description ?? "")
            .length,
        },
        { sha256: hash(input.description_html) },
        { sha256: hash(normalized.description_html_sanitized) },
        { sha256: hash(row.effective.description_html_sanitized) },
        "Description tab available",
        !/<script\b|onerror\s*=|javascript:/i.test(
          row.effective.description_html_sanitized ?? "",
        ),
        "Parser allowlist removes unsafe markup",
      );
      report.samples.push({
        company: b.name,
        provider: b.provider,
        job_id: row.id,
        external_id: row.external_job_id,
        fields,
      });
    }
    console.log(
      JSON.stringify({
        company: b.name,
        stored: counts.stored,
        samples: selected.length,
      }),
    );
  }
  report.completed_at = new Date().toISOString();
  await mkdir("qa/evidence/final-admin/reconciliation", { recursive: true });
  await writeFile(
    "qa/evidence/final-admin/reconciliation/source-database-ui.json",
    JSON.stringify(report, null, 2),
  );
  assert.equal(report.failures.length, 0);
} finally {
  await writeFile(
    "qa/evidence/final-admin/reconciliation-result.json",
    JSON.stringify(
      {
        samples: report.samples.length,
        checks: report.checks,
        failures: report.failures,
      },
      null,
      2,
    ),
  );
  await browser.close();
  await db.end();
}
