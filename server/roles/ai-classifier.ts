import Anthropic from "@anthropic-ai/sdk";
import {
  AI_DESCRIPTION_CHARS,
  aiInputHash,
  loadRoleRules,
} from "./repository.ts";
import type { Pool } from "pg";
import { refreshEffectiveJobs } from "../jobs/effective.ts";
import type { CompiledRules } from "./title-tagging.ts";

type Queryable = {
  query: (
    text: string,
    values?: unknown[],
  ) => Promise<{ rows: any[]; rowCount: number | null }>;
};

/**
 * AI step for unclear titles (no rule match, or a tie between roles).
 * Off unless ROLE_AI_CLASSIFIER=on and the provider's key is set:
 * - ROLE_AI_PROVIDER=gemini (Durga, 29 Dec 2026: free Gemini Flash tier) with
 *   GEMINI_API_KEY; 20 titles per request, at most ROLE_AI_DAILY_REQUESTS
 *   requests in 24 hours (default 500, under the free limit).
 * - ROLE_AI_PROVIDER=claude (default before) with ANTHROPIC_API_KEY.
 * Each job is sent once per distinct title + first 500 description
 * characters; the answer is cached in job_role_tags and reused on every
 * later re-tag. When no role fits, the AI may name and define a new role; it
 * is stored in public.role_suggestions for an administrator to create or
 * dismiss. Roles are never created automatically.
 */
export function aiClassifierConfig(env: NodeJS.ProcessEnv = process.env) {
  const flag = (env.ROLE_AI_CLASSIFIER ?? "").trim().toLowerCase();
  const provider =
    (env.ROLE_AI_PROVIDER ?? "").trim().toLowerCase() === "gemini"
      ? ("gemini" as const)
      : ("claude" as const);
  const apiKey = (
    provider === "gemini" ? env.GEMINI_API_KEY : env.ANTHROPIC_API_KEY
  )?.trim();
  const daily = Number(env.ROLE_AI_DAILY_REQUESTS);
  return {
    enabled: ["on", "1", "true", "yes"].includes(flag) && Boolean(apiKey),
    flag,
    provider,
    keyName: provider === "gemini" ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY",
    hasKey: Boolean(apiKey),
    apiKey: apiKey ?? "",
    model:
      env.ROLE_AI_MODEL?.trim() ||
      (provider === "gemini" ? "gemini-flash-latest" : "claude-opus-5-5"),
    batchSize: provider === "gemini" ? 20 : 1,
    dailyRequests:
      Number.isInteger(daily) && daily > 0 && daily <= 100000 ? daily : 500,
  };
}

export type NewRole = { name: string; definition: string };
export type AiAnswer = {
  role_id: string | null;
  raw: string;
  new_role?: NewRole | null;
};
export type RoleInput = {
  title: string;
  description: string | null;
  hint: string[];
};
export type RoleClassifier = (input: RoleInput) => Promise<AiAnswer>;
/** Several jobs in one request; answers in the same order. */
export type BatchRoleClassifier = (inputs: RoleInput[]) => Promise<AiAnswer[]>;

const instructions = (rules: CompiledRules) =>
  [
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

const jobText = ({ title, description, hint }: RoleInput) =>
  [
    `Job title: ${title}`,
    hint.length
      ? `Title rules matched these roles equally: ${hint.join(", ")}`
      : "",
    `Description (first ${AI_DESCRIPTION_CHARS} characters):`,
    (description ?? "").slice(0, AI_DESCRIPTION_CHARS) || "(no description)",
  ]
    .filter(Boolean)
    .join("\n");

/** A suggested role name and definition, trimmed to sane lengths. */
function newRole(name: unknown, definition: unknown): NewRole | null {
  const n = typeof name === "string" ? name.replace(/\s+/g, " ").trim() : "";
  const d =
    typeof definition === "string"
      ? definition.replace(/\s+/g, " ").trim()
      : "";
  if (n.length < 3 || n.length > 80 || !/\p{L}/u.test(n) || !d) return null;
  return { name: n, definition: d.slice(0, 300) };
}

/** Classifier backed by the Claude API. */
export function createClaudeClassifier(
  rules: CompiledRules,
  model: string,
  client = new Anthropic(),
): RoleClassifier {
  const ids = rules.roles.map((r) => r.id).sort();
  // Stable role list first so every request reuses the cached prefix.
  const system = instructions(rules);
  return async (input) => {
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
      messages: [{ role: "user", content: jobText(input) }],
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

/** The provider said "too many requests" or is out of its daily quota. */
export class AiLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiLimitError";
  }
}

/**
 * Classifier backed by the Gemini API (generateContent, JSON output). One
 * request answers a batch of jobs; each answer carries the job's number.
 */
export function createGeminiClassifier(
  rules: CompiledRules,
  model: string,
  apiKey: string,
  fetcher: typeof fetch = fetch,
): BatchRoleClassifier {
  const ids = rules.roles.map((r) => r.id).sort();
  const system = [
    instructions(rules),
    "",
    "You get several numbered jobs. Answer every job by its number.",
    'When the answer is none and the job is a real, common kind of job that deserves its own role, also give new_role_name (a short, general role name such as "Motion Designer", not a seniority or company-specific title) and new_role_definition (one plain sentence on what the role does). Otherwise leave both empty.',
  ].join("\n");
  return async (inputs) => {
    const response = await fetcher(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: inputs
                    .map((input, i) => `Job ${i + 1}\n${jobText(input)}`)
                    .join("\n\n"),
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  job: { type: "INTEGER" },
                  role_id: { type: "STRING", enum: [...ids, "none"] },
                  new_role_name: { type: "STRING" },
                  new_role_definition: { type: "STRING" },
                },
                required: ["job", "role_id"],
              },
            },
          },
        }),
        signal: AbortSignal.timeout(60_000),
      },
    );
    // 429: free limit reached. 402: the key's project is on prepaid billing
    // with no credits left. Either way, stop quietly and try again later.
    if (response.status === 429) throw new AiLimitError("GEMINI_RATE_LIMITED");
    if (response.status === 402) throw new AiLimitError("GEMINI_NO_CREDITS");
    if (!response.ok) throw new Error(`GEMINI_HTTP_${response.status}`);
    const body = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = (body.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .join("")
      .trim();
    let parsed: unknown = [];
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = [];
    }
    // Tolerate an array wrapped in an object ({"jobs": [...]}).
    if (!Array.isArray(parsed) && parsed && typeof parsed === "object")
      parsed = Object.values(parsed).find(Array.isArray) ?? [];
    const byJob = new Map<number, Record<string, unknown>>();
    if (Array.isArray(parsed))
      for (const item of parsed)
        if (item && typeof item === "object")
          byJob.set(Number((item as { job?: unknown }).job), item);
    return inputs.map((_, i) => {
      const item = byJob.get(i + 1);
      if (!item) return { role_id: null, raw: "no answer" };
      const roleId =
        typeof item.role_id === "string" && rules.byId.has(item.role_id)
          ? item.role_id
          : null;
      return {
        role_id: roleId,
        raw: JSON.stringify(item).slice(0, 500),
        new_role: roleId
          ? null
          : newRole(item.new_role_name, item.new_role_definition),
      };
    });
  };
}

/** A key that groups the same suggested role written in different ways. */
export const suggestionKey = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** How many AI requests were sent in the last 24 hours (for the daily cap). */
async function requestsLast24h(db: Queryable, model: string) {
  return Number(
    (
      await db.query(
        "select count(distinct ai_classified_at)::int n from public.job_role_tags where ai_model=$1 and ai_classified_at>clock_timestamp()-interval '24 hours'",
        [model],
      )
    ).rows[0]?.n ?? 0,
  );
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
    batchClassifier?: BatchRoleClassifier;
    batchSize?: number;
    model?: string;
    includeClosed?: boolean;
  } = {},
) {
  const config = aiClassifierConfig();
  const testing = Boolean(options.classifier || options.batchClassifier);
  if (!testing && !config.enabled)
    return {
      enabled: false,
      checked: 0,
      classified: 0,
      assigned: 0,
      suggested: 0,
      stopped: null as string | null,
      assignedIds: [] as string[],
    };
  const rules = await loadRoleRules(db);
  const model = options.model ?? (testing ? "test" : config.model);
  const single = options.classifier;
  const batch: BatchRoleClassifier =
    options.batchClassifier ??
    (single
      ? async (inputs) => {
          const answers: AiAnswer[] = [];
          for (const input of inputs) answers.push(await single(input));
          return answers;
        }
      : config.provider === "gemini"
        ? createGeminiClassifier(rules, model, config.apiKey)
        : (() => {
            const claude = createClaudeClassifier(rules, model);
            return async (inputs: RoleInput[]) => {
              const answers: AiAnswer[] = [];
              for (const input of inputs) answers.push(await claude(input));
              return answers;
            };
          })());
  const batchSize = Math.max(
    1,
    Math.min(50, options.batchSize ?? (testing ? 1 : config.batchSize)),
  );
  const limit = options.limit ?? 50;
  const rows = (
    await db.query(
      `select t.job_id, j.title_original title, left(j.description_text, $1) description,
              t.ai_input_hash, t.rule_candidates, t.rule_status
         from public.job_role_tags t join public.jobs j on j.id = t.job_id
         join public.job_effective_values e on e.job_id = j.id
        where t.match_source = 'none'
          -- Durga, 29 Dec 2026: role mapping only, and only for jobs in review.
          and e.needs_review and e.normalized_role_id is null
          and ($3 or j.source_status = 'active')
        order by (t.ai_input_hash is null) desc, j.first_seen_at desc, j.id
        limit $2`,
      [AI_DESCRIPTION_CHARS, limit * 4, options.includeClosed ?? false],
    )
  ).rows;
  const pending = rows
    .map((row) => ({ ...row, hash: aiInputHash(row.title, row.description) }))
    .filter((row) => row.ai_input_hash !== row.hash) // Already asked.
    .slice(0, limit);
  let classified = 0,
    assigned = 0,
    suggested = 0,
    stopped: string | null = null;
  const assignedIds: string[] = [];
  const checked = rows.length;
  for (let i = 0; i < pending.length; i += batchSize) {
    if (
      !testing &&
      (await requestsLast24h(db, model)) >= config.dailyRequests
    ) {
      stopped = "DAILY_LIMIT";
      break;
    }
    const group = pending.slice(i, i + batchSize);
    let answers: AiAnswer[];
    try {
      answers = await batch(
        group.map((row) => ({
          title: row.title,
          description: row.description,
          hint: row.rule_status === "multiple" ? row.rule_candidates : [],
        })),
      );
    } catch (error) {
      // Out of quota or the provider is down: try again on a later tick.
      if (error instanceof AiLimitError) {
        stopped = error.message;
        break;
      }
      throw error;
    }
    // One timestamp per request, so the daily cap counts requests.
    const at = new Date(Date.now() + i).toISOString();
    for (const [index, row] of group.entries()) {
      const answer = answers[index] ?? { role_id: null, raw: "no answer" };
      classified++;
      if (answer.role_id) {
        assigned++;
        assignedIds.push(row.job_id);
      }
      await db.query(
        `update public.job_role_tags
            set ai_input_hash=$2, ai_role_id=$3, ai_answer=$4, ai_model=$5, ai_classified_at=$6,
                role_id=coalesce(rule_role_id, $3),
                match_source=case when rule_role_id is not null then 'rule' when $3::text is not null then 'ai' else 'none' end
          where job_id=$1`,
        [row.job_id, row.hash, answer.role_id, answer.raw, model, at],
      );
      if (answer.new_role) {
        suggested++;
        await db.query(
          `insert into public.role_suggestions(key,name,definition,example_titles,job_count)
           values($1,$2,$3,array[$4::text],1)
           on conflict(key) do update set
             job_count=role_suggestions.job_count+1,
             example_titles=case when $4::text=any(role_suggestions.example_titles) or cardinality(role_suggestions.example_titles)>=5
               then role_suggestions.example_titles else role_suggestions.example_titles||$4::text end,
             updated_at=clock_timestamp()`,
          [
            suggestionKey(answer.new_role.name),
            answer.new_role.name,
            answer.new_role.definition,
            String(row.title).slice(0, 200),
          ],
        );
      }
    }
  }
  return {
    enabled: true,
    checked,
    classified,
    assigned,
    suggested,
    stopped,
    assignedIds,
  };
}

/**
 * Recompute the effective values of jobs the AI gave a role, so their
 * "Role not recognised" review reason clears now. Publishing happens at the
 * board's next scan (the sync worker holds the lease publishing needs).
 */
export async function refreshAiRoles(pool: Pool, ids: string[]) {
  for (let i = 0; i < ids.length; i += 200) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("set local statement_timeout='60s'");
      await refreshEffectiveJobs(client, ids.slice(i, i + 200));
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
}
