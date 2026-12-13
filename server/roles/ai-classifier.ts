import Anthropic from "@anthropic-ai/sdk";
import {
  AI_DESCRIPTION_CHARS,
  aiInputHash,
  loadRoleRules,
} from "./repository.ts";
import type { CompiledRules } from "./title-tagging.ts";

type Queryable = {
  query: (
    text: string,
    values?: unknown[],
  ) => Promise<{ rows: any[]; rowCount: number | null }>;
};

/**
 * AI step for unclear titles (no rule match, or a tie between roles).
 * Off unless ROLE_AI_CLASSIFIER=on and ANTHROPIC_API_KEY is set. Each job is
 * sent once per distinct title + first 500 description characters; the answer
 * is cached in job_role_tags and reused on every later re-tag.
 */
export function aiClassifierConfig(env: NodeJS.ProcessEnv = process.env) {
  const flag = (env.ROLE_AI_CLASSIFIER ?? "").trim().toLowerCase();
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  return {
    enabled: ["on", "1", "true", "yes"].includes(flag) && Boolean(apiKey),
    flag,
    hasKey: Boolean(apiKey),
    model: env.ROLE_AI_MODEL?.trim() || "claude-opus-5-5",
  };
}

export type AiAnswer = { role_id: string | null; raw: string };

export type RoleClassifier = (input: {
  title: string;
  description: string | null;
  hint: string[];
}) => Promise<AiAnswer>;

/** Classifier backed by the Claude API. */
export function createClaudeClassifier(
  rules: CompiledRules,
  model: string,
  client = new Anthropic(),
): RoleClassifier {
  const ids = rules.roles.map((r) => r.id).sort();
  // Stable role list first so every request reuses the cached prefix.
  const system = [
    "You assign a job posting to one role from a fixed list, using the job title and the start of the description.",
    "Pick the role a job seeker searching for that role would expect to see. If the title is a different kind of job than every role in the list, or is too vague to tell even with the description, answer none.",
    "Never pick a merely related role: a Graphic Designer is not a Product Designer, a UX Researcher is not a UX Designer.",
    "",
    "Roles (id: name):",
    ...rules.roles
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((r) => `${r.id}: ${r.name}`),
  ].join("\n");
  return async ({ title, description, hint }) => {
    const response = await client.beta.messages.create({
      model,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: { role_id: { type: "string", enum: [...ids, "none"] } },
            required: ["role_id"],
            additionalProperties: false,
          },
        },
      },
      system: [
        { type: "text", text: system, cache_control: { type: "ephemeral" } },
      ],
      messages: [
        {
          role: "user",
          content: [
            `Job title: ${title}`,
            hint.length
              ? `Title rules matched these roles equally: ${hint.join(", ")}`
              : "",
            `Description (first ${AI_DESCRIPTION_CHARS} characters):`,
            (description ?? "").slice(0, AI_DESCRIPTION_CHARS) ||
              "(no description)",
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
    });
    if (!("content" in response) || response.stop_reason === "refusal")
      return { role_id: null, raw: "refusal" };
    const text = response.content
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("")
      .trim();
    let roleId: string | null = null;
    try {
      const parsed = JSON.parse(text) as { role_id?: unknown };
      roleId =
        typeof parsed.role_id === "string" && rules.byId.has(parsed.role_id)
          ? parsed.role_id
          : null;
    } catch {
      roleId = null;
    }
    return { role_id: roleId, raw: text.slice(0, 500) };
  };
}

/**
 * Classify up to `limit` untagged jobs (newest open jobs first). Skips jobs
 * whose cached answer is for the same input. Returns counts.
 */
export async function classifyUnclearJobs(
  db: Queryable,
  options: {
    limit?: number;
    classifier?: RoleClassifier;
    model?: string;
    includeClosed?: boolean;
  } = {},
) {
  const config = aiClassifierConfig();
  if (!options.classifier && !config.enabled)
    return { enabled: false, checked: 0, classified: 0, assigned: 0 };
  const rules = await loadRoleRules(db);
  const model = options.model ?? config.model;
  const classifier = options.classifier ?? createClaudeClassifier(rules, model);
  const limit = options.limit ?? 50;
  const rows = (
    await db.query(
      `select t.job_id, j.title_original title, left(j.description_text, $1) description,
              t.ai_input_hash, t.rule_candidates, t.rule_status
         from public.job_role_tags t join public.jobs j on j.id = t.job_id
        where t.match_source = 'none'
          and ($3 or j.source_status = 'active')
        order by (t.ai_input_hash is null) desc, j.first_seen_at desc, j.id
        limit $2`,
      [AI_DESCRIPTION_CHARS, limit * 4, options.includeClosed ?? false],
    )
  ).rows;
  let classified = 0,
    assigned = 0,
    checked = 0;
  for (const row of rows) {
    if (classified >= limit) break;
    checked++;
    const hash = aiInputHash(row.title, row.description);
    if (row.ai_input_hash === hash) continue; // Already asked for this input.
    const answer = await classifier({
      title: row.title,
      description: row.description,
      hint: row.rule_status === "multiple" ? row.rule_candidates : [],
    });
    classified++;
    if (answer.role_id) assigned++;
    await db.query(
      `update public.job_role_tags
          set ai_input_hash=$2, ai_role_id=$3, ai_answer=$4, ai_model=$5, ai_classified_at=clock_timestamp(),
              role_id=coalesce(rule_role_id, $3),
              match_source=case when rule_role_id is not null then 'rule' when $3::text is not null then 'ai' else 'none' end
        where job_id=$1`,
      [
        row.job_id,
        hash,
        answer.role_id,
        answer.raw,
        options.classifier ? "test" : model,
      ],
    );
  }
  return { enabled: true, checked, classified, assigned };
}
