// Role tags from server/roles/role-rules.config.ts.
//
//   npm run roles:backfill [-- --local] [-- --samples 20] [-- --out file.md]
//     Re-tag every stored job, print jobs per role, jobs with no role and
//     jobs that matched several roles, then 20 random titles per role.
//   npm run roles:ai [-- --local] [-- --limit 200]
//     Send unclear titles to the AI step (needs ROLE_AI_CLASSIFIER=on and the
//     local Ollama server, or ROLE_AI_PROVIDER=claude with ANTHROPIC_API_KEY).
//     Each job is asked once; answers are cached. Jobs that get a role have
//     their review reason cleared at once; they publish at the next scan.
//   npm run roles:suggestions [-- --local]
//     New roles the AI suggested (name, definition, jobs, example titles).
//   npm run roles:flags [-- --local]
//     Most-flagged "Not relevant" titles per role.
//
// Never deletes job data. --local uses the embedded database of `npm run dev`.
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Pool } from "pg";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";
import {
  backfillRoleTags,
  mostFlaggedTitles,
  sampleTaggedJobs,
} from "../server/roles/repository.ts";
import {
  aiClassifierConfig,
  classifyUnclearJobs,
  refreshAiRoles,
} from "../server/roles/ai-classifier.ts";

const [command = "backfill", ...args] = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

async function connection() {
  if (args.includes("--local")) {
    const workspace = createHash("sha256")
      .update(process.cwd())
      .digest("hex")
      .slice(0, 12);
    const root = join(
      process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
      "DirectApply",
      workspace,
    );
    const keys = JSON.parse(
      await readFile(join(root, "local-keys.json"), "utf8"),
    );
    return {
      host: "127.0.0.1",
      port: 55433,
      database: "postgres",
      user: "postgres",
      password: keys.password,
    };
  }
  return {
    connectionString: postgresUrlConfiguration(
      process.env,
      "DATABASE_URL",
      "a private .env file, or pass --local while npm run dev is running",
    ),
  };
}

const pool = new Pool(await connection());
const lines = [];
const out = (line = "") => {
  console.log(line);
  lines.push(line);
};
try {
  if (command === "backfill") {
    const started = Date.now();
    const report = await backfillRoleTags(pool, {
      onProgress: (done) => process.stderr.write(`\rTagged ${done} jobs`),
    });
    process.stderr.write("\n");
    const pct = (n) =>
      report.total ? `${((n / report.total) * 100).toFixed(1)}%` : "0%";
    out(`# Role tag backfill (${new Date().toISOString()})`);
    out();
    out(
      `Rules version ${report.rules_version}. ${report.total} jobs re-tagged in ${((Date.now() - started) / 1000).toFixed(1)}s.`,
    );
    out(
      `- Tagged by rule: ${report.by_source.rule} (${pct(report.by_source.rule)})`,
    );
    out(
      `- Tagged by cached AI answer: ${report.by_source.ai} (${pct(report.by_source.ai)})`,
    );
    out(
      `- No role: ${report.no_role} (${pct(report.no_role)}), of which ${report.multiple_count} matched more than one role equally`,
    );
    out(
      `- Several roles matched but the longest term decided: ${report.overlap_resolved}`,
    );
    out();
    out("## Jobs per role");
    out();
    out("| Role | Jobs |");
    out("|---|---:|");
    for (const row of report.by_role)
      out(`| ${row.name} (${row.role_id}) | ${row.jobs} |`);
    out();
    out("## Titles that matched more than one role (first 200)");
    out();
    for (const row of report.multiple)
      out(`- ${row.title} → ${row.roles.join(", ")}`);
    const noRole = (
      await pool.query(
        `select j.title_original title, count(*)::int jobs
           from public.job_role_tags t join public.jobs j on j.id=t.job_id
          where t.match_source='none' and t.rule_status='none'
          group by j.title_original order by count(*) desc, j.title_original limit 100`,
      )
    ).rows;
    out();
    out("## Most common titles with no role (top 100)");
    out();
    for (const row of noRole) out(`- ${row.title} (${row.jobs})`);
    const perRole = Number(option("--samples", "20"));
    const samples = await sampleTaggedJobs(pool, perRole);
    const names = new Map(report.by_role.map((r) => [r.role_id, r.name]));
    out();
    out(`## ${perRole} random jobs per role`);
    let current = "";
    for (const row of samples) {
      if (row.role_id !== current) {
        current = row.role_id;
        out();
        out(`### ${names.get(current) ?? current}`);
      }
      out(`- ${row.title}${row.match_source === "ai" ? " (AI)" : ""}`);
    }
    const file = option("--out", null);
    if (file) await writeFile(file, lines.join("\n") + "\n");
  } else if (command === "ai") {
    const config = aiClassifierConfig();
    if (!config.enabled) {
      out(
        `AI step is off (ROLE_AI_CLASSIFIER=${config.flag || "unset"}${config.keyName ? `, ${config.keyName} ${config.hasKey ? "set" : "not set"}` : ""}). Turn it on to use it.`,
      );
    } else {
      const result = await classifyUnclearJobs(pool, {
        limit: Number(option("--limit", "200")),
        includeClosed: args.includes("--include-closed"),
      });
      if (result.assignedIds.length)
        await refreshAiRoles(pool, result.assignedIds);
      out(
        `AI step (${config.provider}, ${config.model}): asked ${result.classified}, got a role for ${result.assigned}, new roles suggested for ${result.suggested}.${result.stopped ? ` Stopped early: ${result.stopped}.` : ""}`,
      );
    }
  } else if (command === "suggestions") {
    const rows = (
      await pool.query(
        "select name, definition, job_count, example_titles, status from public.role_suggestions order by (status='open') desc, job_count desc, name limit 200",
      )
    ).rows;
    if (!rows.length) out("No new roles suggested yet.");
    for (const row of rows)
      out(
        `- ${row.name} (${row.job_count} jobs, ${row.status}): ${row.definition} Examples: ${row.example_titles.join("; ")}`,
      );
  } else if (command === "flags") {
    const rows = await mostFlaggedTitles(pool, {
      perRole: Number(option("--per-role", "20")),
      days: Number(option("--days", "90")),
    });
    if (!rows.length) out("No 'Not relevant' flags yet.");
    let current = null;
    for (const row of rows) {
      if (row.role_id !== current) {
        current = row.role_id;
        out();
        out(`## ${row.role_name ?? row.role_id ?? "No role chosen"}`);
      }
      out(
        `- ${row.title}: ${row.flags} flags from ${row.users} users (tagged ${row.job_role_id ?? "no role"})`,
      );
    }
  } else {
    throw new Error(
      "Usage: node scripts/role-tags.mjs backfill|ai|suggestions|flags [--local]",
    );
  }
} finally {
  await pool.end();
}
