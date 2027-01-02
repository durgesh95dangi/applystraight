// Live check of the new board settings without a database (31 Dec 2026):
// read 2 pages of each board with the planned settings and count jobs that
// now have a description and an apply link.
//   node --experimental-strip-types scripts/try-board-details.ts <boards.json>
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { extractJobs } from "../server/ats/extraction/engine.ts";
import { validateJsonApiConfig } from "../src/shared/json-api.ts";
import { validateHtmlPageConfig } from "../src/shared/html-page.ts";

const rows = JSON.parse(
  readFileSync(process.argv[2], "utf8").replace(/^\uFEFF/, ""),
) as {
  board_identifier: string;
  provider: "json_api" | "html_page";
  source_config: any;
}[];
for (const row of rows) {
  const config =
    row.provider === "json_api"
      ? validateJsonApiConfig(row.source_config)
      : validateHtmlPageConfig(row.source_config);
  const result = await extractJobs(
    {
      provider: row.provider,
      board_identifier: row.board_identifier,
      api_region: "global",
      source_config: config,
      id: randomUUID(),
      company_id: randomUUID(),
    } as never,
    fetch,
    {
      maxPages: 2,
      maxDetailRequests: 6,
      maxDurationMs: 60_000,
      needsDetail: async () => true,
      needsPostingDate: async () => true,
    },
  );
  const jobs = result.jobs;
  console.log(
    `${row.board_identifier}: ${jobs.length} jobs, description ${jobs.filter((j) => (j.description_text ?? "").length > 200).length}, apply link ${jobs.filter((j) => j.apply_url).length}${result.error ? ", error " + result.error.code : ""}${jobs[0] ? ", e.g. " + jobs[0].apply_url : ""}`,
  );
}
