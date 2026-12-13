import { test, expect } from "@playwright/test";
import { inspectCareerContent } from "../server/ats/career-discovery.ts";
import { extractJobs } from "../server/ats/extraction/engine.ts";
import { detectBoard } from "../src/shared/ats.ts";

test("career page discovery selects provider links from embedded HTML and JSON", () => {
  const page = new URL("https://employer.example/careers");
  const html =
    '<script src="https://boards.greenhouse.io/embed/job_board/js?for=example"></script><a href="https://jobs.lever.co/other">Jobs</a>';
  expect(
    inspectCareerContent(html, "text/html", page, "greenhouse").boards.map(
      (b) => b.config.board_identifier,
    ),
  ).toEqual(["example"]);
  const json = JSON.stringify({
    "@type": "JobPosting",
    url: "https://jobs.ashbyhq.com/example",
  });
  expect(
    inspectCareerContent(json, "application/json", page, "ashby"),
  ).toMatchObject({
    jobPosting: true,
    boards: [{ config: { board_identifier: "example" } }],
  });
  expect(detectBoard("https://jobs.atos.net/wipro").status).toBe("invalid");
});

test("SAP search validates result ranges and preserves date precision across pages", async () => {
  const source = {
    provider: "successfactors" as const,
    api_region: "global" as const,
    board_identifier: "atos",
    id: "board",
    company_id: "company",
  };
  const page = (i: number, total: number) =>
    new Response(
      "Results " +
        i +
        " to " +
        i +
        " of " +
        total +
        '<table><tr class="data-row"><td><a class="jobTitle-link" href="/job/Designer/' +
        i +
        '/">Designer</a><span class="jobDate">Dec 10, 2026</span></td></tr></table>',
      { headers: { "Content-Type": "text/html" } },
    );
  const result = await extractJobs(source, async (url) =>
    page(url.includes("startrow=1") ? 2 : 1, 2),
  );
  expect(result.snapshot_complete).toBe(true);
  expect(result.jobs.map((j) => j.source_published_at)).toEqual(
    Array(2).fill("2026-12-10T00:00:00.000Z"),
  );
  const partial = await extractJobs(source, async () => page(1, 2));
  expect(partial.snapshot_complete).toBe(false);
});
test("Oracle maps alphanumeric requisition IDs and retains date-only precision", async () => {
  const url =
    "https://fa-etqo-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/HC_264311";
  const detected = detectBoard(url);
  expect(detected.status).toBe("supported");
  if (detected.status !== "supported") throw Error("Missing board");
  const result = await extractJobs(
    { ...detected.config, id: "board", company_id: "company" },
    async () =>
      Response.json({
        items: [
          {
            TotalJobsCount: 1,
            requisitionList: [
              { Id: "HC_264311", Title: "Designer", PostedDate: "2026-12-10" },
            ],
          },
        ],
      }),
  );
  expect(result.snapshot_complete).toBe(true);
  expect(result.jobs[0]).toMatchObject({
    external_job_id: "HC_264311",
    source_job_url: url,
    source_published_at: "2026-12-10T00:00:00.000Z",
  });
});
