import { test, expect } from "@playwright/test";
import { extractJobs, runBudget } from "../server/ats/extraction/engine.ts";
import { detectBoard } from "../src/shared/ats.ts";

// 29 Dec 2026: SmartRecruiters and SAP SuccessFactors read job details only for
// a new job that matches a role, or a stored job still missing its description.
function board(url: string) {
  const detected = detectBoard(url);
  if (detected.status !== "supported")
    throw Error("Board not detected: " + url);
  return { ...detected.config, id: "board", company_id: "company" };
}
// "Engineer" titles match a role; "Driver" titles don't; job 2 is stored already.
const needsDetail = async (job: { title: string; external_job_id: string }) =>
  /engineer/i.test(job.title) && !job.external_job_id.endsWith("2");

test("both methods have their own run budget", () => {
  for (const id of ["smartrecruiters", "successfactors"] as const) {
    expect(runBudget[id]?.maxDurationMs).toBeGreaterThan(60000);
    expect(runBudget[id]?.maxDurationMs).toBeLessThan(180000);
  }
});

test("SmartRecruiters: details only for new jobs that match a role", async () => {
  const details: string[] = [];
  const titles = ["Engineer", "Driver", "Engineer", "Driver", "Engineer"];
  const fetcher = async (url: string) => {
    const u = new URL(url);
    const id = /\/postings\/([^/?]+)$/.exec(u.pathname)?.[1];
    if (id) {
      details.push(id);
      return Response.json({
        id,
        name: titles[Number(id.slice(-1))],
        jobAd: {
          sections: {
            jobDescription: { title: "Job", text: "<p>Build things.</p>" },
          },
        },
      });
    }
    return Response.json({
      totalFound: titles.length,
      content: titles.map((name, i) => ({
        id: "job" + i,
        name,
        location: { city: "Austin", region: "TX", country: "us" },
        releasedDate: new Date().toISOString(),
      })),
    });
  };
  const run = await extractJobs(
    board("https://jobs.smartrecruiters.com/Acme"),
    fetcher as never,
    { needsDetail: needsDetail as never },
  );
  // job0 and job4: new engineers. job2 is stored; job1 and job3 are drivers.
  expect(details.sort()).toEqual(["job0", "job4"]);
  const job0 = run.jobs.find((j) => j.external_job_id === "job0");
  expect(job0?.description_text).toContain("Build things.");
  // A job skipped here has no description in this run; the stored one is kept.
  expect(
    run.jobs.find((j) => j.external_job_id === "job2")?.description_text,
  ).toBeNull();
});

test("SuccessFactors: the job page gives the description; the apply link is the job page", async () => {
  const pages: string[] = [];
  const host = "https://careers-inc.nttdata.com";
  const rows = [
    ["Data Engineer", "1450841800"],
    ["Delivery Driver", "1450841801"],
    ["Cloud Engineer", "1450841802"],
  ];
  const list = `<html><body>Results 1 to 3 of 3<table>${rows
    .map(
      ([title, id]) =>
        `<tr class="data-row"><td><a class="jobTitle-link" href="/job/Pune-${title.replace(" ", "-")}/${id}/">${title}</a></td><td class="jobLocation">Pune, MH, IN</td><td class="jobDate">Dec 20, 2026</td></tr>`,
    )
    .join("")}</table></body></html>`;
  const page = `<html><body><div class="jobDisplayShell" itemscope itemtype="http://schema.org/JobPosting"><span itemprop="description" class="jobdescription"><p>Req ID: 397326</p><p>Build data pipelines.</p></span></div><a href="/talentcommunity/apply/1450841800/?locale=en_US">Apply now</a></body></html>`;
  const fetcher = async (url: string) => {
    const u = new URL(url);
    if (u.pathname.startsWith("/job/")) {
      pages.push(u.pathname);
      return new Response(page, { headers: { "content-type": "text/html" } });
    }
    return new Response(list, { headers: { "content-type": "text/html" } });
  };
  const run = await extractJobs(board(host + "/search/"), fetcher as never, {
    needsDetail: needsDetail as never,
  });
  // Only the new engineer: the driver matches no role, job ...02 is stored.
  expect(pages).toEqual(["/job/Pune-Data-Engineer/1450841800/"]);
  const first = run.jobs.find((j) => j.external_job_id === "1450841800")!;
  expect(first.description_text).toContain("Build data pipelines.");
  for (const job of run.jobs) expect(job.apply_url).toBe(job.source_job_url);
  expect(first.apply_url).toBe(host + "/job/Pune-Data-Engineer/1450841800/");
});
