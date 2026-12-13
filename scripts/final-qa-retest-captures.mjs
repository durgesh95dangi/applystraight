import { readFile, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { extractJobs } from "../server/ats/extraction/engine.ts";
const { root } = JSON.parse(
  await readFile(".local-checks/final-admin/environment.json", "utf8"),
);
const dir = join(root, "source-captures"),
  records = await Promise.all(
    (await readdir(dir))
      .filter((x) => x.endsWith(".json"))
      .map(async (f) => JSON.parse(await readFile(join(dir, f), "utf8"))),
  );
const results = [];
for (const [name, provider, identifier] of [
  ["Cloudflare", "greenhouse", "cloudflare"],
  ["Notion", "ashby", "notion"],
]) {
  const captured = records.find(
    (r) =>
      r.endpoint.includes("/" + identifier + "/") ||
      r.endpoint.includes("/" + identifier + "?"),
  );
  if (!captured) throw Error("Original evidence missing");
  const body = await readFile(join(dir, captured.id + ".body"), "utf8");
  const result = await extractJobs(
    {
      id: randomUUID(),
      company_id: randomUUID(),
      provider,
      board_identifier: identifier,
      api_region: "global",
    },
    async () =>
      new Response(body, { headers: { "Content-Type": "application/json" } }),
  );
  if (!result.snapshot_complete || result.status !== "success")
    throw Error(name + " regression remains");
  results.push({
    company: name,
    mode: "captured original live response replay",
    original_sha256: captured.sha256,
    status: result.status,
    received: result.received,
    extracted: result.extracted,
    warnings: result.warning_count,
    complete: result.snapshot_complete,
  });
}
await writeFile(
  "qa/evidence/final-admin/bugs/captured-retests.json",
  JSON.stringify(results, null, 2),
);
console.log(JSON.stringify(results));
