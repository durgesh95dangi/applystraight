import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { Normalizer, publicBatch } from "../server/normalization/engine.ts";
import { initialSnapshot } from "../server/normalization/seeds.ts";

// Offline benchmark: no database, ATS call, AI, network or stored job records.
const snapshot = initialSnapshot(),
  start = performance.now(),
  normalizer = new Normalizer(snapshot);
const compileMs = performance.now() - start,
  results = [];
const originalFetch = globalThis.fetch;
let networkCalls = 0;
globalThis.fetch = async () => {
  networkCalls++;
  throw new Error("Network is forbidden in normalization benchmarks");
};
try {
  for (const count of [100, 1000, 10000]) {
    global.gc?.();
    const inputs = Array.from({ length: count }, (_, i) => ({
      company_id: "benchmark-company",
      board_id: "benchmark-board",
      source_provider: "greenhouse",
      external_job_id: String(i + 1),
      title:
        i % 3 === 0
          ? "Sr. UX Designer"
          : i % 3 === 1
            ? "Software Engineer"
            : "Registered Nurse",
      location_raw: i % 2 ? "Remote — India only" : "London, UK",
      employment_type_raw: "Full-time fixed-term",
      description_html:
        "<h2>Responsibilities</h2><p>Build reliable products and support customers.</p><ul><li>Collaborate across teams.</li></ul>",
      source_departments: [{ name: "Eng" }],
      apply_url: "https://example.com/apply?id=" + (i + 1),
      source_published_at: "2026-11-01T00:00:00Z",
      source_updated_at: "2026-11-20T00:00:00Z",
      extracted_at: "2026-11-30T00:00:00Z",
    }));
    const before = process.memoryUsage(),
      clock = performance.now();
    const result = normalizer.normalizeJobs(inputs, {
      now: "2026-11-30T01:00:00Z",
    });
    const elapsed = performance.now() - clock,
      after = process.memoryUsage(),
      projection = publicBatch(result);
    assert.equal(result.count, count);
    assert.equal(result.invalid, 0);
    assert.equal(networkCalls, 0);
    assert.equal(
      new Set(result.jobs.map((job) => job.normalization_version)).size,
      1,
    );
    assert.ok(Buffer.byteLength(JSON.stringify(projection)) < 800 * 1024);
    const row = {
      jobs: count,
      rule_count: snapshot.rules.length,
      compile_ms: compileMs,
      normalize_ms: elapsed,
      jobs_per_second: (count / elapsed) * 1000,
      heap_delta_bytes: after.heapUsed - before.heapUsed,
      rss_delta_bytes: after.rss - before.rss,
      preview_rows: projection.jobs.length,
      preview_bytes: Buffer.byteLength(JSON.stringify(projection)),
      version: result.version,
      invalid: result.invalid,
      network_calls: networkCalls,
    };
    results.push(row);
    console.log(JSON.stringify(row));
  }
} finally {
  globalThis.fetch = originalFetch;
}
await mkdir(".local-checks/step7", { recursive: true });
await writeFile(
  ".local-checks/step7/benchmarks.json",
  JSON.stringify(
    {
      timestamp: new Date().toISOString(),
      runtime: process.version,
      methodology:
        "One cold/single run per size; process deltas, not peak memory or Worker CPU. Rules compiled once and reused. Bounded preview after full batch.",
      results,
    },
    null,
    2,
  ),
);
