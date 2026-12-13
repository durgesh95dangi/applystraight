import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { extractJobs } from "../server/ats/extraction/engine.ts";
import { createNormalizationRepository } from "../server/normalization/repository.ts";
import { Normalizer } from "../server/normalization/engine.ts";
const { root } = JSON.parse(
    await readFile(".local-checks/final-admin/environment.json", "utf8"),
  ),
  keys = JSON.parse(await readFile(join(root, "local-keys.json"), "utf8"));
const db = new Pool({
  host: "127.0.0.1",
  port: 55447,
  user: "postgres",
  database: "postgres",
  password: keys.password,
});
const normalizer = new Normalizer(
  (await createNormalizationRepository(db).configuration()).snapshot,
);
const sourceDir = join(root, "source-captures"),
  captures = await Promise.all(
    (await readdir(sourceDir))
      .filter((f) => f.endsWith(".json"))
      .map(async (f) => JSON.parse(await readFile(join(sourceDir, f), "utf8"))),
  );
const results = [];
try {
  for (const c of [
    {
      name: "Cloudflare",
      provider: "greenhouse",
      identifier: "cloudflare",
      region: "global",
    },
    {
      name: "Spotify",
      provider: "lever",
      identifier: "spotify",
      region: "global",
    },
    {
      name: "Notion",
      provider: "ashby",
      identifier: "notion",
      region: "global",
    },
    { name: "Prima", provider: "lever", identifier: "prima", region: "eu" },
  ]) {
    const responses = captures.filter((x) =>
      new URL(x.endpoint).pathname.includes("/" + c.identifier),
    );
    const result = await extractJobs(
      {
        id: randomUUID(),
        company_id: randomUUID(),
        provider: c.provider,
        board_identifier: c.identifier,
        api_region: c.region,
      },
      async (url) => {
        const capture = responses.find((x) => x.endpoint === url);
        if (!capture) throw Error("Missing captured page");
        return new Response(
          await readFile(join(sourceDir, capture.id + ".body")),
          { headers: { "Content-Type": "application/json" } },
        );
      },
    );
    const samples = [];
    const selected = [],
      seen = new Set();
    for (const job of result.jobs) {
      const k = [
        job.title.split(/\s+/).slice(0, 2).join(" "),
        job.location_raw,
        job.workplace_type_raw,
      ].join("|");
      if (!seen.has(k)) {
        seen.add(k);
        selected.push(job);
      }
      if (selected.length >= 10) break;
    }
    for (const job of selected) {
      const normalized = normalizer.normalizeJob(job),
        raw = job.raw_source_data;
      const expectedTitle = raw.title ?? raw.text;
      const expectedApply = raw.applyUrl ?? raw.absolute_url;
      const fields = [
        {
          field: "title_original",
          source: expectedTitle,
          extracted: job.title,
          normalized: normalized.title_original,
          pass:
            expectedTitle === job.title &&
            normalized.title_original === job.title,
        },
        {
          field: "application_url",
          source: expectedApply,
          extracted: job.apply_url,
          normalized: normalized.apply_url,
          pass:
            expectedApply === job.apply_url &&
            normalized.apply_url === job.apply_url,
        },
        {
          field: "source_published_at",
          source: raw.publishedAt ?? raw.first_published ?? null,
          extracted: job.source_published_at,
          normalized: normalized.source_published_at,
          pass: job.source_published_at === normalized.source_published_at,
        },
        {
          field: "source_updated_at",
          source: raw.updated_at ?? null,
          extracted: job.source_updated_at,
          normalized: normalized.source_updated_at,
          pass: job.source_updated_at === normalized.source_updated_at,
        },
        {
          field: "missing_salary",
          source: job.salary_ranges_raw ?? null,
          normalized: normalized.salary_ranges,
          pass: !normalized.invalid_fields.includes("salary"),
        },
        {
          field: "safe_html",
          normalized_length: normalized.description_html_sanitized?.length ?? 0,
          pass: !/<script\b|onerror\s*=|javascript:/i.test(
            normalized.description_html_sanitized ?? "",
          ),
        },
      ];
      samples.push({
        external_id: job.external_job_id,
        title: job.title,
        location: job.location_raw,
        normalized: {
          title: normalized.title_normalized,
          role: normalized.normalized_role,
          category: normalized.job_category,
          seniority: normalized.seniority_level,
          locations: normalized.locations,
          workplace: normalized.workplace_type,
          remote: normalized.remote_eligibility,
          employment: normalized.employment_type,
          contract: normalized.contract_type,
          hours: normalized.working_hours_type,
          salary: normalized.salary_ranges,
          status: normalized.normalization_status,
          version: normalized.normalization_version,
          warnings: normalized.normalization_warnings,
          provenance: normalized.field_provenance,
        },
        fields,
      });
    }
    results.push({
      company: c.name,
      status: result.status,
      complete: result.snapshot_complete,
      received: result.received,
      extracted: result.extracted,
      samples,
      sample_count: samples.length,
      checks_passed: samples.flatMap((s) => s.fields).filter((f) => f.pass)
        .length,
      checks_failed: samples.flatMap((s) => s.fields).filter((f) => !f.pass)
        .length,
    });
  }
  await writeFile(
    "qa/evidence/final-admin/live/source-normalization-samples.json",
    JSON.stringify(results, null, 2),
  );
  console.log(JSON.stringify(results.map(({ samples, ...r }) => r)));
  if (results.some((r) => r.checks_failed || r.sample_count < 10))
    process.exitCode = 1;
} finally {
  await db.end();
}
