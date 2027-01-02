// Board settings so 10 career sites give each job its description and apply
// link (31 Dec 2026, Durga: "fix all three"). About 1,000 jobs a day from
// these boards waited in review with no description or link.
//
//   node --experimental-strip-types scripts/fix-board-details.ts          dry run
//   node --experimental-strip-types scripts/fix-board-details.ts --apply  saves
//
// Every new setting is validated first. The old settings are printed, and
// saved to /var/tmp/board-settings-before-<time>.json with --apply, so each
// board can be put back. Jobs already stored get their description at the
// board's next scan (stored jobs without a description are read again).
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { validateJsonApiConfig } from "../src/shared/json-api.ts";
import { validateHtmlPageConfig } from "../src/shared/html-page.ts";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";

type Change = (config: Record<string, any>) => Record<string, any>;
const eightfold =
  (host: string, domain: string): Change =>
  (config) => ({
    ...config,
    detail: {
      url: `https://${host}/api/pcsx/position_details?position_id={id}&domain=${domain}&hl=en`,
      description_path: "data.jobDescription",
      url_path: "data.publicUrl",
    },
  });
const mapField =
  (field: string, path: string): Change =>
  (config) => ({ ...config, fields: { ...config.fields, [field]: path } });

const changes: Record<string, { provider: string; change: Change }> = {
  "qualcomm-india": {
    provider: "json_api",
    change: eightfold("careers.qualcomm.com", "qualcomm.com"),
  },
  "ford-eightfold": {
    provider: "json_api",
    change: eightfold("ford.eightfold.ai", "ford.com"),
  },
  "lockheedmartin-eightfold": {
    provider: "json_api",
    change: eightfold("lockheedmartin.eightfold.ai", "lockheedmartin.com"),
  },
  "northropgrumman-eightfold": {
    provider: "json_api",
    change: eightfold("jobs.northropgrumman.com", "ngc.com"),
  },
  "ericsson-india": {
    provider: "json_api",
    change: eightfold("jobs.ericsson.com", "ericsson.com"),
  },
  "netflix-eightfold": {
    provider: "json_api",
    change: (config) => ({
      ...config,
      detail: {
        url: "https://explore.jobs.netflix.net/api/apply/v2/jobs/{id}?domain=netflix.com",
        description_path: "job_description",
        url_path: "canonicalPositionUrl",
      },
    }),
  },
  "hsbc-india": {
    provider: "json_api",
    change: (config) => ({
      ...config,
      detail: {
        url: "https://portal.careers.hsbc.com/api/apply/v2/jobs/{id}?domain=hsbc.com",
        description_path: "job_description",
        url_path: "canonicalPositionUrl",
      },
    }),
  },
  "epam-jobs": {
    provider: "json_api",
    change: mapField("description_html", "description"),
  },
  "ust-jobs": {
    provider: "json_api",
    change: mapField("description_html", "description"),
  },
  "tataelxsi-jobs": {
    provider: "html_page",
    change: (config) => ({
      ...config,
      detail: { enabled: true, description_selector: "div.jbpam1" },
    }),
  },
};

const apply = process.argv.includes("--apply");
// --from <file>: dry run on boards exported as JSON (no database).
const from = process.argv.includes("--from")
  ? process.argv[process.argv.indexOf("--from") + 1]
  : null;
const pool = from
  ? null
  : new pg.Pool({
      connectionString: postgresUrlConfiguration(
        process.env,
        "DATABASE_URL",
        "a private .env file",
      ),
    });
try {
  const rows = (
    from
      ? JSON.parse(readFileSync(from, "utf8").replace(/^\uFEFF/, ""))
      : (
          await pool!.query(
            "select id, board_identifier, provider, source_config from public.company_boards where board_identifier = any($1::text[])",
            [Object.keys(changes)],
          )
        ).rows
  ) as {
    id: string;
    board_identifier: string;
    provider: string;
    source_config: any;
  }[];
  const before: typeof rows = [];
  const updates: { id: string; config: unknown; name: string }[] = [];
  for (const row of rows) {
    const plan = changes[row.board_identifier];
    if (!plan || plan.provider !== row.provider || !row.source_config) continue;
    const next = plan.change(structuredClone(row.source_config));
    const valid =
      row.provider === "json_api"
        ? validateJsonApiConfig(next)
        : validateHtmlPageConfig(next);
    before.push(row);
    updates.push({ id: row.id, config: valid, name: row.board_identifier });
  }
  if (process.argv.includes("--write"))
    writeFileSync(
      process.argv[process.argv.indexOf("--write") + 1],
      JSON.stringify(
        updates.map((u) => ({
          board_identifier: u.name,
          provider: rows.find((r) => r.id === u.id)!.provider,
          source_config: u.config,
        })),
      ),
    );
  console.log(`Boards found: ${rows.length}; changes ready: ${updates.length}`);
  for (const u of updates)
    console.log(u.name, JSON.stringify(u.config).slice(0, 300));
  if (apply && pool) {
    const file = `/var/tmp/board-settings-before-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    writeFileSync(file, JSON.stringify(before, null, 2));
    // Board writes need a verified admin (board_before_write): --actor <email>.
    const email = process.argv[process.argv.indexOf("--actor") + 1];
    if (!process.argv.includes("--actor") || !email)
      throw new Error("Pass --actor <admin email>");
    const client = await pool.connect();
    try {
      await client.query("begin");
      const actor = await client.query(
        `select id from directapply_auth."user" where lower(email)=lower($1) and role='admin'`,
        [email],
      );
      if (!actor.rows[0]) throw new Error("No admin with that email");
      await client.query("select set_config('directapply.actor_id',$1,true)", [
        actor.rows[0].id,
      ]);
      for (const u of updates)
        await client.query(
          "update public.company_boards set source_config=$2::jsonb where id=$1",
          [u.id, JSON.stringify(u.config)],
        );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
    console.log(`Saved ${updates.length} boards. Old settings: ${file}`);
  }
} finally {
  await pool?.end();
}
