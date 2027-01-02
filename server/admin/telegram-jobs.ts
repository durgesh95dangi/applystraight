/**
 * Sends each new job to the administrator's own Telegram chat, once it is
 * listed on the site. Off without TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.
 * Setup: PROJECT_KNOWLEDGE/TELEGRAM-NEW-JOBS.md
 *
 * One job gives one message; jobs found together share messages, because
 * Telegram allows about one message a second in a chat.
 */
import type { Pool } from "pg";
import { formatJobLocationHeadline } from "../../src/shared/job-location.ts";
import type { CustomerJobCardItem } from "../../src/shared/jobs-discovery.ts";
import { customerListedSql } from "../customer/duplicates.ts";
import { mapRowToCustomerJobCard } from "../customer/eligibility.ts";
import { CARD_PROJECTION_SQL } from "../customer/job-detail.ts";

const EVERY_MS = 60_000;
/** After Telegram refuses the bot or doesn't answer. */
const PAUSE_MS = 15 * 60_000;
const BETWEEN_MESSAGES_MS = 1_500;
const JOBS_PER_MESSAGE = 10;
const JOBS_PER_ROUND = 100;
/** Telegram takes 4,096 characters. */
const MAX_MESSAGE = 3_900;
/** After a long stop, older jobs are left out. */
const NEW_JOB_DAYS = 3;
/** Any number, the same in every process: only one sends at a time. */
const LOCK_ID = 7_261_230;

export type TelegramSettings = { token: string; chatId: string };
type Fetch = typeof fetch;

/** Null when neither is set. Never puts the token in an error. */
export function parseTelegramSettings(
  token: string | undefined,
  chatId: string | undefined,
): TelegramSettings | null {
  const clean = (value: string | undefined) =>
    value && !/^YOUR_/.test(value.trim()) ? value.trim() : "";
  const values = { token: clean(token), chatId: clean(chatId) };
  if (!values.token && !values.chatId) return null;
  if (!/^\d+:[\w-]{30,}$/.test(values.token))
    throw new Error("TELEGRAM_BOT_TOKEN is missing or not a bot token.");
  // Groups and channels have negative ids or @names: this feed is private.
  if (!/^[1-9]\d*$/.test(values.chatId))
    throw new Error(
      "TELEGRAM_CHAT_ID must be the id of a private chat with one person.",
    );
  return values;
}

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const short = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

export function telegramJobText(
  job: Pick<
    CustomerJobCardItem,
    | "title"
    | "company_name"
    | "slug"
    | "apply_url"
    | "locations"
    | "workplace_type"
    | "remote_label"
    | "remote_eligibility"
    | "remote_eligible_countries"
    | "remote_eligible_regions"
  >,
  origin: string,
): string {
  const links = [
    `<a href="${escapeHtml(`${origin}/jobs/${job.slug}`)}">View job</a>`,
  ];
  if (job.apply_url.length <= 1_000)
    links.push(`<a href="${escapeHtml(job.apply_url)}">Company page</a>`);
  return [
    `<b>${escapeHtml(short(job.title, 200))}</b>`,
    escapeHtml(short(job.company_name, 100)),
    escapeHtml(short(formatJobLocationHeadline(job), 200)),
    links.join(" | "),
  ].join("\n");
}

export type TelegramAnswer = {
  /** Telegram's HTTP answer; null when there was none. */
  status: number | null;
  description?: string;
  retryAfter?: number;
};

export async function sendTelegramMessage(
  settings: TelegramSettings,
  text: string,
  send: Fetch = fetch,
): Promise<TelegramAnswer> {
  let response: Response;
  try {
    response = await send(
      `https://api.telegram.org/bot${settings.token}/sendMessage`,
      {
        method: "POST",
        signal: AbortSignal.timeout(15_000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: settings.chatId,
          text,
          parse_mode: "HTML",
          link_preview_options: { is_disabled: true },
        }),
      },
    );
  } catch {
    // The error could hold the address, and the address holds the token.
    return { status: null };
  }
  if (response.ok) {
    await response.body?.cancel().catch(() => {});
    return { status: response.status };
  }
  const body = (await response.json().catch(() => null)) as {
    description?: string;
    parameters?: { retry_after?: number };
  } | null;
  return {
    status: response.status,
    description: body?.description?.slice(0, 200),
    retryAfter: body?.parameters?.retry_after,
  };
}

export type TelegramRun = {
  sent: number;
  messages: number;
  /** Jobs whose message Telegram refused; they are not tried again. */
  refused: number;
  /** What ended the round early. The jobs left are tried later. */
  stopped: TelegramAnswer | null;
};

/** One round: up to 100 new jobs, oldest first. Null while another one runs. */
export async function sendNewJobs(options: {
  pool: Pool;
  origin: string;
  settings: TelegramSettings;
  fetch?: Fetch;
  stopping?: () => boolean;
  betweenMs?: number;
}): Promise<TelegramRun | null> {
  const { pool, origin, settings } = options;
  const run: TelegramRun = { sent: 0, messages: 0, refused: 0, stopped: null };
  // Before taking a connection: this may need one from the same pool.
  const listed = await customerListedSql(pool);
  const client = await pool.connect();
  let locked = false;
  try {
    locked = (
      await client.query("select pg_try_advisory_lock($1) as locked", [LOCK_ID])
    ).rows[0].locked;
    if (!locked) return null;
    await client.query(
      "insert into public.telegram_job_feed (id) values (true) on conflict do nothing",
    );
    const { rows } = await client.query(
      `
      select ${CARD_PROJECTION_SQL}
      from public.jobs j
      join public.companies c on c.id = j.company_id
      join public.job_effective_values e on e.job_id = j.id
      join public.job_categories cat on cat.id = e.job_category_id
      left join public.job_roles r on r.id = e.normalized_role_id
      where j.first_seen_at > (select started_at from public.telegram_job_feed)
        and j.first_seen_at > now() - interval '${NEW_JOB_DAYS} days'
        and not exists (
          select 1 from public.telegram_job_posts t where t.job_id = j.id
        )
        and ${listed}
      order by j.first_seen_at, j.id
      limit ${JOBS_PER_ROUND}
      `,
    );

    const messages: Array<{ ids: string[]; text: string }> = [];
    const record = (ids: string[], delivered: boolean) =>
      client.query(
        `insert into public.telegram_job_posts (job_id, delivered)
         select id, $2 from unnest($1::uuid[]) as id
         on conflict do nothing`,
        [ids, delivered],
      );
    for (const row of rows) {
      let text: string;
      try {
        text = telegramJobText(mapRowToCustomerJobCard(row), origin);
      } catch {
        // An address the site can't use either: it must not stop the others.
        await record([String(row.id)], false);
        run.refused += 1;
        continue;
      }
      const last = messages.at(-1);
      if (
        last &&
        last.ids.length < JOBS_PER_MESSAGE &&
        last.text.length + text.length + 2 <= MAX_MESSAGE
      ) {
        last.ids.push(String(row.id));
        last.text += `\n\n${text}`;
      } else messages.push({ ids: [String(row.id)], text });
    }

    for (const [index, message] of messages.entries()) {
      if (options.stopping?.()) break;
      if (index)
        await new Promise((done) =>
          setTimeout(done, options.betweenMs ?? BETWEEN_MESSAGES_MS),
        );
      const answer = await sendTelegramMessage(
        settings,
        message.text,
        options.fetch,
      );
      const delivered = answer.status === 200;
      // A 400 about the text concerns this message; anything else, all.
      if (
        !delivered &&
        (answer.status !== 400 || /chat/i.test(answer.description ?? ""))
      ) {
        run.stopped = answer;
        break;
      }
      await record(message.ids, delivered);
      if (delivered) {
        run.sent += message.ids.length;
        run.messages += 1;
      } else run.refused += message.ids.length;
    }
    return run;
  } finally {
    if (locked)
      await client
        .query("select pg_advisory_unlock($1)", [LOCK_ID])
        .catch(() => {});
    client.release();
  }
}

/** Starts the rounds in the web process. The answer stops them. */
export function startTelegramJobs(options: {
  pool: Pool;
  origin: string;
  settings: TelegramSettings;
  log: (
    service: string,
    event: string,
    fields?: Record<string, unknown>,
    level?: string,
  ) => void;
}): () => Promise<void> {
  const { log } = options;
  let stopping = false;
  let pausedUntil = 0;
  let current: Promise<void> | null = null;

  const round = async () => {
    if (Date.now() < pausedUntil) return;
    try {
      const run = await sendNewJobs({ ...options, stopping: () => stopping });
      if (!run) return;
      if (run.stopped)
        pausedUntil =
          Date.now() +
          (run.stopped.retryAfter ? run.stopped.retryAfter * 1000 : PAUSE_MS);
      if (run.sent || run.refused || run.stopped)
        log(
          "web",
          "telegram_jobs.sent",
          { ...run },
          run.refused || run.stopped ? "warn" : "info",
        );
    } catch (error) {
      pausedUntil = Date.now() + PAUSE_MS;
      log(
        "web",
        "telegram_jobs.failed",
        { code: (error as { code?: string } | null)?.code ?? "UNKNOWN" },
        "error",
      );
    }
  };
  const tick = () => {
    if (stopping || current) return;
    current = round().finally(() => {
      current = null;
    });
  };
  const first = setTimeout(tick, 30_000);
  const timer = setInterval(tick, EVERY_MS);
  first.unref();
  timer.unref();
  return async () => {
    stopping = true;
    clearTimeout(first);
    clearInterval(timer);
    await current;
  };
}
