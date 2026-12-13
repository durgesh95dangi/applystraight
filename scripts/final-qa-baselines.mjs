import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { extractJobs } from "../server/ats/extraction/engine.ts";
import { liveQaFetch } from "./qa-live-fetch.mjs";
const { root } = JSON.parse(
  await readFile(".local-checks/final-admin/environment.json", "utf8"),
);
const retrieve = liveQaFetch(root, "baseline");
const companies = [
  {
    name: "Cloudflare",
    website: "https://www.cloudflare.com",
    careers: "https://www.cloudflare.com/careers/jobs/",
    provider: "greenhouse",
    board_identifier: "cloudflare",
    api_region: "global",
    board_url: "https://job-boards.greenhouse.io/cloudflare",
  },
  {
    name: "Spotify",
    website: "https://www.spotify.com",
    careers: "https://www.lifeatspotify.com/jobs",
    provider: "lever",
    board_identifier: "spotify",
    api_region: "global",
    board_url: "https://jobs.lever.co/spotify",
  },
  {
    name: "Notion",
    website: "https://www.notion.com",
    careers: "https://www.notion.com/careers",
    provider: "ashby",
    board_identifier: "notion",
    api_region: "global",
    board_url: "https://jobs.ashbyhq.com/notion",
  },
  {
    name: "Prima",
    website: "https://www.helloprima.com",
    careers: "https://www.helloprima.com/careers/jobs",
    provider: "lever",
    board_identifier: "prima",
    api_region: "eu",
    board_url: "https://jobs.eu.lever.co/prima",
  },
];
const report = { started_at: new Date().toISOString(), companies: [] };
for (const c of companies) {
  const start = performance.now();
  let career;
  try {
    const response = await fetch(c.careers, {
      signal: AbortSignal.timeout(20000),
    });
    const text = await response.text();
    career = {
      status: response.status,
      final_url: response.url,
      bytes: Buffer.byteLength(text),
      provider_reference:
        text.includes(c.board_identifier) ||
        text.includes("greenhouse") ||
        text.includes("lever") ||
        text.includes("ashby"),
    };
  } catch (e) {
    career = { error: e.name };
  }
  const result = await extractJobs(
    { ...c, id: randomUUID(), company_id: randomUUID() },
    retrieve,
  );
  await writeFile(
    join(root, "baseline-" + c.name.toLowerCase() + ".json"),
    JSON.stringify(result),
    { mode: 0o600 },
  );
  const { jobs, observed_ids, ...summary } = result;
  report.companies.push({
    ...c,
    career,
    extraction: summary,
    unique_identities: new Set(observed_ids).size,
    total_duration_ms: Math.round(performance.now() - start),
  });
  console.log(
    JSON.stringify({
      company: c.name,
      status: result.status,
      received: result.received,
      extracted: result.extracted,
      skipped: result.skipped,
      excluded: result.excluded_records,
      complete: result.snapshot_complete,
      requests: result.request_count,
    }),
  );
}
report.completed_at = new Date().toISOString();
await mkdir("qa/evidence/final-admin/live", { recursive: true });
await writeFile(
  "qa/evidence/final-admin/live/baselines.json",
  JSON.stringify(report, null, 2),
);
if (
  report.companies.some(
    (c) => c.extraction.status !== "success" || !c.extraction.extracted,
  )
)
  process.exitCode = 1;
