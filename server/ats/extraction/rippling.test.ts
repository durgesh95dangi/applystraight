// Rippling boards: which address is called, one row per job, details.
// Run: npm run test:rippling
import assert from "node:assert/strict";
import { test } from "node:test";
import { detectBoard } from "../../../src/shared/ats.ts";
import { extractJobs } from "./engine.ts";
import { testConnection } from "../tester.ts";
import type { BoardSource } from "./types.ts";

const id = (n: number) =>
  `cf1364df-0c79-46fe-b942-${String(n).padStart(12, "0")}`;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
const board = (slug: string): BoardSource => ({
  id: crypto.randomUUID(),
  company_id: crypto.randomUUID(),
  provider: "rippling",
  board_identifier: slug,
  api_region: "global",
});

// Two list pages of one job each; `total` is what the board reports.
function api(total: number) {
  const calls: URL[] = [];
  const fetcher = async (href: string) => {
    const url = new URL(href);
    calls.push(url);
    const detail = /\/v1\/board\/[^/]+\/jobs\/([^/]+)$/.exec(url.pathname);
    if (detail)
      return json({
        uuid: detail[1],
        createdOn: "2026-12-16T06:09:05.821000-08:00",
        description: { company: "<p>About us</p>", role: "<p>Do it</p>" },
        employmentType: { label: "SALARIED_FT", id: "Salaried, full-time" },
        payRangeDetails: [],
      });
    const page = Number(url.searchParams.get("page"));
    return json({
      items: [
        {
          id: id(page),
          name: "Software Engineer",
          url: `https://ats.rippling.com/acme/jobs/${id(page)}`,
          department: { name: "Engineering" },
          language: "en-US",
          locations: [
            {
              name: "Austin, TX",
              city: "Austin",
              country: "United States",
              countryCode: "US",
              workplaceType: "ON_SITE",
            },
            {
              name: "Remote (Canada)",
              country: "Canada",
              countryCode: "CA",
              workplaceType: "REMOTE",
            },
          ],
        },
      ],
      page,
      pageSize: 100,
      totalItems: total,
      totalPages: 2,
    });
  };
  return { calls, fetcher };
}

test("a pasted board link uses the public API host", () => {
  const hit = detectBoard("https://ats.rippling.com/joinroot/jobs");
  assert.ok(hit.status === "supported");
  assert.equal(hit.board_url, "https://ats.rippling.com/joinroot/jobs");
  assert.equal(
    hit.api_url,
    "https://api.rippling.com/platform/api/ats/v2/board/joinroot/jobs",
  );
});

test("reads every page and each job's details, only from api.rippling.com", async () => {
  const { calls, fetcher } = api(2);
  const result = await extractJobs(board("acme"), fetcher);
  assert.equal(result.status, "success", JSON.stringify(result.warnings));
  assert.equal(result.snapshot_complete, true);
  assert.deepEqual(
    result.jobs.map((job) => job.external_job_id),
    [id(0), id(1)],
  );
  const [job] = result.jobs;
  assert.deepEqual(job.locations_raw, ["Austin, TX", "Remote (Canada)"]);
  assert.equal(job.source_published_at, "2026-12-16T14:09:05.821Z");
  assert.match(job.description_text!, /Do it[\s\S]*About us/);
  assert.ok(calls.every((url) => url.hostname === "api.rippling.com"));
  const lists = calls.filter((url) => url.pathname.includes("/v2/"));
  assert.equal(lists.length, 2);
  assert.ok(
    lists.every(
      (url) => url.searchParams.get("groupJobsByLocation") === "true",
    ),
  );
});

test("boards over 150 jobs stay list-only", async () => {
  const { calls, fetcher } = api(425);
  const result = await extractJobs(board("bigboard"), fetcher);
  assert.equal(result.jobs.length, 2);
  assert.equal(calls.filter((url) => url.pathname.includes("/v1/")).length, 0);
});

test("the connection test counts jobs, and a block is still reported", async () => {
  const { calls, fetcher } = api(425);
  const ok = await testConnection(board("acme"), fetcher);
  assert.equal(ok.status, "connected");
  assert.equal(ok.job_count, 425);
  assert.equal(calls[0].searchParams.get("groupJobsByLocation"), "true");
  const blocked = await testConnection(
    board("acme"),
    async () => new Response("Just a moment...", { status: 403 }),
  );
  assert.equal(blocked.error_code, "ACCESS_DENIED");
});
