import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { testConnection } from "../server/ats/tester.ts";
import { extractJobs } from "../server/ats/extraction/engine.ts";
import { extractionPreview } from "../server/ats/extraction/preview.ts";
import { greenhouse } from "../server/ats/extraction/greenhouse.ts";
import { apiEndpoint, detectBoard } from "../src/shared/ats.ts";

// Opt-in public GETs only. Never reads credentials or connects to an application DB.
const live = process.argv.includes("--live");
const evidence = new URL("../.local-checks/phase-4-6/", import.meta.url);
await mkdir(evidence, { recursive: true });
const results = [];
if (live) {
  for (const [provider, identifier, region, url] of [
    [
      "greenhouse",
      "greenhouse",
      "global",
      "https://job-boards.greenhouse.io/greenhouse",
    ],
    [
      "greenhouse",
      "tailscale",
      "global",
      "https://job-boards.greenhouse.io/tailscale",
    ],
    ["lever", "leverdemo", "global", "https://jobs.lever.co/leverdemo"],
    ["lever", "leverdemo", "eu", "https://jobs.eu.lever.co/leverdemo"],
    ["ashby", "Ashby", "global", "https://jobs.ashbyhq.com/Ashby"],
  ]) {
    const board = {
      provider,
      board_identifier: identifier,
      api_region: region,
      id: "isolated-qa-board",
      company_id: "isolated-qa-company",
    };
    const detection = detectBoard(url);
    assert.equal(detection.status, "supported");
    assert.equal(detection.config.provider, provider);
    assert.equal(detection.config.api_region, region);
    let requests = 0;
    const fetcher = (endpoint, init) => {
      requests++;
      return fetch(endpoint, init);
    };
    const connection = await testConnection(board, fetcher);
    const row = {
      provider,
      identifier,
      region,
      endpoint: apiEndpoint(board),
      connection,
      requests,
    };
    if (connection.status === "connected" && provider === "greenhouse") {
      let source;
      const extraction = await extractJobs(board, async (endpoint, init) => {
        const response = await fetcher(endpoint, init);
        // Retain only in memory to compare every mapped record against this SAME response.
        if (response.ok) source = await response.clone().json();
        return response;
      });
      const checked = extraction.jobs.map((job, i) => {
        const raw = source.jobs[i];
        assert.equal(job.external_job_id, String(raw.id));
        assert.equal(job.title, raw.title);
        assert.equal(job.description_html, raw.content ?? null);
        assert.equal(job.location_raw, raw.location?.name ?? null);
        assert.deepEqual(job.source_departments, raw.departments ?? null);
        assert.deepEqual(job.source_offices, raw.offices ?? null);
        assert.deepEqual(job.source_metadata, raw.metadata ?? null);
        assert.equal(
          job.source_published_at,
          raw.first_published
            ? new Date(raw.first_published).toISOString()
            : null,
        );
        assert.equal(
          job.source_updated_at,
          raw.updated_at ? new Date(raw.updated_at).toISOString() : null,
        );
        assert.equal(job.source_job_url, raw.absolute_url ?? null);
        assert.equal(job.company_id, board.company_id);
        assert.equal(job.board_id, board.id);
        assert.equal(job.employment_type_raw, null);
        assert.equal(job.salary_raw, null);
        assert.equal(job.workplace_type_raw, null);
        return job;
      });
      assert.equal(extraction.status, "success");
      assert.equal(extraction.extracted, source.jobs.length);
      const preview = extractionPreview(extraction, identifier, "Public board");
      const { jobs, ...summary } = extraction;
      row.extraction = {
        ...summary,
        checked_records: checked.length,
        descriptions: jobs.filter((job) => job.description_text).length,
        published_dates: jobs.filter((job) => job.source_published_at).length,
        missing_internal_ids: jobs.filter(
          (job) => job.source_internal_job_id === null,
        ).length,
        preview_rows: preview.jobs.length,
        preview_bytes: Buffer.byteLength(JSON.stringify(preview)),
      };
      row.requests = requests;
      source = undefined;
    }
    results.push(row);
    console.log(JSON.stringify(row));
  }
} else {
  const board = {
    provider: "greenhouse",
    api_region: "global",
    board_identifier: "qa",
    id: "isolated-board",
    company_id: "isolated-company",
  };
  for (const count of [100, 500, 1000, 5000, 10001]) {
    global.gc?.();
    const records = Array.from({ length: count }, (_, i) => ({
      id: i + 1,
      title: "QA engineer " + i,
      location: { name: "Raw location" },
      content: "<p>" + "Readable content &amp; data. ".repeat(35) + "</p>",
    }));
    const data = { jobs: records, meta: { total: count } };
    const payload = JSON.stringify(data);
    const before = process.memoryUsage();
    const parseStart = performance.now();
    const parsed = JSON.parse(payload);
    const parseMs = performance.now() - parseStart;
    const mapStart = performance.now();
    for (const record of parsed.jobs)
      greenhouse.map(record, board, new Date().toISOString());
    const mappingMs = performance.now() - mapStart;
    let requests = 0;
    const start = performance.now();
    const extraction = await extractJobs(board, async () => {
      requests++;
      return new Response(payload, {
        headers: { "content-type": "application/json" },
      });
    });
    const elapsedMs = performance.now() - start;
    const preview = extractionPreview(
      extraction,
      "Synthetic company",
      "Synthetic board",
    );
    const after = process.memoryUsage();
    const row = {
      records: count,
      source_bytes: Buffer.byteLength(payload),
      parse_ms: parseMs,
      mapping_ms: mappingMs,
      elapsed_ms: elapsedMs,
      status: extraction.status,
      extracted: extraction.extracted,
      skipped: extraction.skipped,
      error_code: extraction.error?.code ?? null,
      snapshot_complete: extraction.snapshot_complete,
      preview_rows: preview.jobs.length,
      preview_bytes: Buffer.byteLength(JSON.stringify(preview)),
      heap_delta_bytes: after.heapUsed - before.heapUsed,
      rss_delta_bytes: after.rss - before.rss,
      requests,
    };
    assert.ok(row.preview_bytes < 520 * 1024);
    if (row.source_bytes > 8 * 1024 * 1024) {
      assert.equal(row.error_code, "RESPONSE_TOO_LARGE");
      assert.equal(row.snapshot_complete, false);
    } else {
      assert.equal(row.extracted, Math.min(count, 10000));
      assert.equal(row.status, count > 10000 ? "partial" : "success");
    }
    results.push(row);
    console.log(JSON.stringify(row));
  }
}
await writeFile(
  new URL(live ? "ats-live.json" : "performance.json", evidence),
  JSON.stringify(
    {
      timestamp: new Date().toISOString(),
      node: process.version,
      live,
      results,
    },
    null,
    2,
  ),
);
if (live && results.some((row) => row.connection.status !== "connected"))
  process.exitCode = 1;
