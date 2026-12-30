import Anthropic from "@anthropic-ai/sdk";
import {
  AI_DESCRIPTION_CHARS,
  aiInputHash,
  loadRoleRules,
} from "./repository.ts";
import type { Pool } from "pg";
import { refreshEffectiveJobs } from "../jobs/effective.ts";
import { cleanTitle, type CompiledRules } from "./title-tagging.ts";

type Queryable = {
  query: (
    text: string,
    values?: unknown[],
  ) => Promise<{ rows: any[]; rowCount: number | null }>;
};

/**
 * AI step for unclear titles (no rule match, or a tie between roles).
 * Off unless ROLE_AI_CLASSIFIER=on:
 * - Ollama (default; Durga, 30 Dec 2026: "can we use Ollama", replacing the
 *   Google Gemini step). A small open model runs on our own server, so there
 *   is no key and no daily limit. OLLAMA_URL (default 127.0.0.1:11434),
 *   ROLE_AI_MODEL, ROLE_AI_EMBED_MODEL, ROLE_AI_THREADS (default 1, so the
 *   scans keep the other processor).
 * - ROLE_AI_PROVIDER=claude with ANTHROPIC_API_KEY.
 * Each job is sent once per distinct title + first 500 description
 * characters; the answer is cached in job_role_tags and reused on every
 * later re-tag. When no role fits, the AI may name and define a new role; it
 * is stored in public.role_suggestions for an administrator to create or
 * dismiss. Roles are never created automatically.
 */
export function aiClassifierConfig(env: NodeJS.ProcessEnv = process.env) {
  const flag = (env.ROLE_AI_CLASSIFIER ?? "").trim().toLowerCase();
  const provider =
    (env.ROLE_AI_PROVIDER ?? "").trim().toLowerCase() === "claude"
      ? ("claude" as const)
      : ("ollama" as const);
  const local = provider === "ollama";
  const apiKey = local ? "" : (env.ANTHROPIC_API_KEY ?? "").trim();
  const daily = Number(env.ROLE_AI_DAILY_REQUESTS);
  const threads = Number(env.ROLE_AI_THREADS);
  const similarity = Number(env.ROLE_AI_MIN_SIMILARITY);
  return {
    enabled:
      ["on", "1", "true", "yes"].includes(flag) && (local || Boolean(apiKey)),
    flag,
    provider,
    keyName: local ? null : "ANTHROPIC_API_KEY",
    hasKey: local || Boolean(apiKey),
    apiKey,
    model:
      env.ROLE_AI_MODEL?.trim() || (local ? "qwen2.5:1.5b" : "claude-opus-5-5"),
    ollamaUrl: (env.OLLAMA_URL?.trim() || "http://127.0.0.1:11434").replace(
      /\/+$/,
      "",
    ),
    embedModel: env.ROLE_AI_EMBED_MODEL?.trim() || "all-minilm",
    threads: Number.isInteger(threads) && threads > 0 && threads <= 16 ? threads : 1,
    /** Below this title-to-role closeness the model is not asked to pick. */
    minSimilarity:
      Number.isFinite(similarity) && similarity > 0 && similarity < 1
        ? similarity
        : 0.55,
    batchSize: 1,
    // A local model has no quota; the cap only guards the paid Claude API.
    dailyRequests: local
      ? Number.POSITIVE_INFINITY
      : Number.isInteger(daily) && daily > 0 && daily <= 100000
        ? daily
        : 500,
    /** India-time hours when old jobs (seen over 24 hours ago) are mapped. */
    backlogHours: parseHours(env.ROLE_AI_BACKLOG_HOURS ?? "0-7"),
  };
}

/** "0-7" → [0, 7): start hour inclusive, end hour exclusive, India time. */
function parseHours(value: string): [number, number] {
  const match = /^\s*(\d{1,2})\s*-\s*(\d{1,2})\s*$/.exec(value);
  const start = match ? Number(match[1]) : 0;
  const end = match ? Number(match[2]) : 7;
  return start <= 24 && end <= 24 ? [start, end] : [0, 7];
}

/** True when the India-time hour of `at` falls in [start, end). */
export function inHours([start, end]: [number, number], at = new Date()) {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: "Asia/Kolkata",
    }).format(at),
  );
  return start <= end ? hour >= start && hour < end : hour >= start || hour < end;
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

/** Unit length, so a dot product is the cosine closeness. */
const unit = (v: number[]) => {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
};
const dot = (a: number[], b: number[]) =>
  a.reduce((sum, x, i) => sum + x * (b[i] ?? 0), 0);

export type OllamaOptions = {
  url: string;
  model: string;
  embedModel: string;
  threads: number;
  minSimilarity: number;
};

const ollamaSame =
  "Answer yes only if the two job titles are the same occupation, so a person searching for the second title would want this job. A related job, a manager of that work, or a different field is no.";
const ollamaDefine =
  "Define this job title in one plain sentence that says what the person does. Do not name a company or a place.";

/** "domino's delivery driver" → "Domino's Delivery Driver". */
const titleCase = (text: string) =>
  text.replace(/(^|\s)(\p{L})/gu, (_, space: string, letter: string) => space + letter.toUpperCase());

/**
 * Classifier backed by a local Ollama server (no key, no quota). Tested on
 * 30 Dec 2026 with real unclear live titles: a 1.5B model asked to pick from
 * a list forced delivery drivers and store managers into tech roles, so it
 * now only answers yes or no. A small embedding model finds the closest role
 * (or the roles the title rules tied on); when it is not close enough the job
 * stays unmatched without asking. Otherwise the model is asked "is this the
 * same occupation?" and the role is set only on a yes. An unmatched job
 * suggests a new role named after its cleaned title; the model writes the
 * definition once per name.
 */export function createOllamaClassifier(
  rules: CompiledRules,
  options: OllamaOptions,
  fetcher: typeof fetch = fetch,
): RoleClassifier {
  const call = async (path: string, body: unknown, seconds: number) => {
    let response: Response;
    try {
      response = await fetcher(`${options.url}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(seconds * 1000),
      });
    } catch {
      // Not running, or too busy: stop quietly and try again later.
      throw new AiLimitError("OLLAMA_UNAVAILABLE");
    }
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      if (response.status === 404 && /model/i.test(text))
        throw new AiLimitError("OLLAMA_MODEL_MISSING");
      throw new Error(`OLLAMA_HTTP_${response.status}`);
    }
    return (await response.json()) as Record<string, any>;
  };
  const embed = async (input: string[]) =>
    ((
      await call(
        "/api/embed",
        {
          model: options.embedModel,
          input,
          keep_alive: "30m",
          options: { num_thread: options.threads },
        },
        120,
      )
    ).embeddings ?? []) as number[][];
  const chat = async (system: string, user: string, format: object) => {
    const body = await call(
      "/api/chat",
      {
        model: options.model,
        stream: false,
        think: false,
        keep_alive: "30m",
        format,
        options: {
          temperature: 0,
          num_thread: options.threads,
          num_ctx: 1024,
          num_predict: 80,
        },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      },
      300,
    );
    const text = String(body.message?.content ?? "").trim();
    try {
      return { text, parsed: JSON.parse(text) as Record<string, unknown> };
    } catch {
      return { text, parsed: {} as Record<string, unknown> };
    }
  };
  let roleVectors: Promise<number[][]> | null = null;
  const vectors = () =>
    (roleVectors ??= (async () => {
      const texts = rules.roles.map((r) =>
        [r.name, ...r.include.slice(0, 4)].join("; "),
      );
      const out: number[][] = [];
      for (let i = 0; i < texts.length; i += 64)
        out.push(...(await embed(texts.slice(i, i + 64))).map(unit));
      return out;
    })().catch((error) => {
      roleVectors = null;
      throw error;
    }));
  const defined = new Map<string, string>();
  const suggest = async (input: RoleInput): Promise<NewRole | null> => {
    // Only the part before a store number, street or place: "Delivery Driver
    // (08942) 789 E. Main st" and "... - Jonesboro" both become one role.
    const head =
      input.title
        .split(/\s[-–—|/]\s|[([{,|•·]/)
        .map((part) => part.trim())
        .find(Boolean) ?? input.title;
    const name = titleCase(cleanTitle(head) || cleanTitle(input.title)).slice(0, 80);
    if (!defined.has(name)) {
      const { parsed } = await chat(ollamaDefine, `Job title: ${name}`, {
        type: "object",
        properties: { definition: { type: "string" } },
        required: ["definition"],
      });
      defined.set(name, String(parsed.definition ?? ""));
    }
    return newRole(name, defined.get(name));
  };
  return async (input) => {
    const all = await vectors();
    const title = cleanTitle(input.title) || input.title;
    const [vector] = (await embed([title])).map(unit);
    const ranked = rules.roles
      .map((role, i) => ({ role, score: dot(vector ?? [], all[i] ?? []) }))
      .sort((a, b) => b.score - a.score);
    // Tied rule roles are checked in closeness order; otherwise only the
    // closest role (checking the second and third let wrong roles in).
    const hinted = ranked.filter((x) => input.hint.includes(x.role.id)).slice(0, 2);
    const candidates = (hinted.length ? hinted : ranked.slice(0, 1)).filter(
      (x) => x.score >= options.minSimilarity,
    );
    const checked: string[] = [];
    for (const { role, score } of candidates) {
      const { parsed } = await chat(
        ollamaSame,
        `Job title: ${input.title}\nRole: ${role.name}`,
        {
          type: "object",
          properties: { same: { type: "string", enum: ["yes", "no"] } },
          required: ["same"],
        },
      );
      const yes = parsed.same === "yes";
      checked.push(`${role.id} ${score.toFixed(2)} ${yes ? "yes" : "no"}`);
      if (yes)
        return { role_id: role.id, raw: `same occupation: ${checked.join(", ")}` };
    }
    const closest = ranked
      .slice(0, 3)
      .map((x) => `${x.role.id} ${x.score.toFixed(2)}`)
      .join(", ");
    return {
      role_id: null,
      raw: `none. checked: ${checked.join(", ") || "no close role"}. closest: ${closest}`.slice(0, 500),
      new_role: await suggest(input),
    };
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

// One classifier per role list, so the role embeddings are made once.
let cachedClassifier: { key: string; classify: RoleClassifier } | null = null;
function providerClassifier(
  rules: CompiledRules,
  model: string,
  config: ReturnType<typeof aiClassifierConfig>,
): RoleClassifier {
  const key = [config.provider, model, config.embedModel, config.ollamaUrl, config.threads, config.minSimilarity, rules.version].join("|");
  if (cachedClassifier?.key !== key)
    cachedClassifier = {
      key,
      classify:
        config.provider === "claude"
          ? createClaudeClassifier(rules, model)
          : createOllamaClassifier(rules, {
              url: config.ollamaUrl,
              model,
              embedModel: config.embedModel,
              threads: config.threads,
              minSimilarity: config.minSimilarity,
            }),
    };
  return cachedClassifier.classify;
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
    /** Only jobs first seen within this many hours (new jobs first). */
    recentHours?: number | null;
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
      : (() => {
          const one = providerClassifier(rules, model, config);
          return async (inputs: RoleInput[]) => {
            const answers: AiAnswer[] = [];
            for (const input of inputs) answers.push(await one(input));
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
          and ($4::int is null or j.first_seen_at > clock_timestamp() - make_interval(hours => $4::int))
        order by (t.ai_input_hash is null) desc, j.first_seen_at desc, j.id
        limit $2`,
      [
        AI_DESCRIPTION_CHARS,
        limit * 4,
        options.includeClosed ?? false,
        options.recentHours ?? null,
      ],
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
      Number.isFinite(config.dailyRequests) &&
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
/**
 * Background role mapping (Durga, 30 Dec 2026: mapping runs alongside the
 * scans and starts on new jobs as soon as they are found). One job at a time,
 * newest first: jobs found in the last 24 hours at any hour, older jobs only
 * in the quiet hours (ROLE_AI_BACKLOG_HOURS, India time, default 0-7). One
 * process runs it (advisory lock); the scans never wait for it.
 */
export function startRoleAiLoop(pool: Pool, log: Pick<Console, "info" | "error"> = console) {
  let stopped = false;
  let wake: (() => void) | null = null;
  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      wake = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  const done = (async () => {
    while (!stopped) {
      const lock = await pool.connect().catch(() => null);
      if (!lock) {
        await sleep(60_000);
        continue;
      }
      let held = false;
      try {
        held =
          (
            await lock.query(
              "select pg_try_advisory_lock(hashtext('directapply.role_ai')) as ok",
            )
          ).rows[0]?.ok === true;
        if (!held) {
          await sleep(300_000); // The other worker runs it.
          continue;
        }
        while (!stopped) {
          const config = aiClassifierConfig();
          if (!config.enabled) {
            await sleep(300_000);
            continue;
          }
          const backlog = inHours(config.backlogHours);
          const started = Date.now();
          const result = await classifyUnclearJobs(pool, {
            limit: 5,
            recentHours: backlog ? null : 24,
          });
          if (result.assignedIds.length)
            await refreshAiRoles(pool, result.assignedIds);
          if (result.classified)
            log.info(
              JSON.stringify({
                event: "roles.ai_batch",
                provider: config.provider,
                model: config.model,
                backlog,
                asked: result.classified,
                assigned: result.assigned,
                suggested: result.suggested,
                seconds: Math.round((Date.now() - started) / 1000),
              }),
            );
          if (result.stopped) {
            log.error(JSON.stringify({ event: "roles.ai_paused", code: result.stopped }));
            await sleep(300_000);
          } else if (!result.classified) await sleep(60_000);
        }
      } catch (error) {
        log.error(
          JSON.stringify({
            event: "roles.ai_failed",
            code: String((error as Error).message).slice(0, 200),
          }),
        );
        await sleep(120_000);
      } finally {
        if (held)
          await lock
            .query("select pg_advisory_unlock(hashtext('directapply.role_ai'))")
            .catch(() => {});
        lock.release();
      }
    }
  })();
  return {
    /** Stops after the current job; waits at most 5 seconds for it. */
    async stop() {
      stopped = true;
      wake?.();
      await Promise.race([
        done,
        new Promise((resolve) => setTimeout(resolve, 5000).unref()),
      ]);
    },
  };
}