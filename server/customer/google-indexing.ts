/**
 * Tells Google about job pages through its Indexing API: a page with
 * JobPosting data, and a job that closed.
 *
 * Off, also with a key: job pages carry no JobPosting data now
 * (JOB_PAGES_HAVE_JOB_DATA in seo.ts) and Google offers this API only for
 * pages that do. Kept for the day they carry it again
 * (PROJECT_KNOWLEDGE/SEO-PUBLIC-PAGES.md). Google gives 200 requests a day, both
 * kinds together, from midnight in California.
 */
import { createSign } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { buildJobSlug } from "../../src/shared/customer-completion.ts";
import { CustomerError } from "../../src/shared/customer.ts";
import { customerListedSql } from "./duplicates.ts";
import { CUSTOMER_ELIGIBLE_SQL } from "./eligibility.ts";
import { getPublicJobDetail } from "./job-detail.ts";
import { buildJobPostingJsonLd } from "./seo.ts";

const PUBLISH_URL =
  "https://indexing.googleapis.com/v3/urlNotifications:publish";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/indexing";
export const DEFAULT_DAILY_LIMIT = 200;
const EVERY_MS = 15 * 60_000;
/** After Google says no (quota, permission) or doesn't answer. */
const PAUSE_MS = 60 * 60_000;
/** A job is sent once it is this old; from the time applying opened then. */
const WAIT_DAYS = 2;
/** Older jobs are left to the sitemap. */
const NEW_JOB_DAYS = 14;
/** Any number, the same in every process: only one sends at a time. */
const LOCK_ID = 7_261_226;

type Key = { client_email: string; private_key: string };
type Kind = "URL_UPDATED" | "URL_DELETED";
type Fetch = typeof fetch;

/** The service account file Google gives. Never put its text in an error. */
export function parseIndexingKey(raw: string | undefined): Key | null {
  if (!raw?.trim() || /^YOUR_/.test(raw)) return null;
  let key: Partial<Key>;
  try {
    key = JSON.parse(raw) as Partial<Key>;
  } catch {
    throw new Error("GOOGLE_INDEXING_KEY must be the JSON key file's text.");
  }
  if (
    typeof key?.client_email !== "string" ||
    typeof key.private_key !== "string"
  )
    throw new Error(
      "GOOGLE_INDEXING_KEY needs client_email and private_key (a service account key).",
    );
  return { client_email: key.client_email, private_key: key.private_key };
}

async function accessToken(key: Key, send: Fetch): Promise<string> {
  const part = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const claim = `${part({ alg: "RS256", typ: "JWT" })}.${part({
    iss: key.client_email,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256")
    .update(claim)
    .sign(key.private_key, "base64url");
  const response = await send(TOKEN_URL, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${claim}.${signature}`,
    }),
  });
  if (!response.ok)
    throw new Error(`Google sign-in failed (HTTP ${response.status}).`);
  const { access_token } = (await response.json()) as { access_token?: string };
  if (!access_token) throw new Error("Google sign-in gave no token.");
  return access_token;
}

/** The last request Google accepted for a job; null when there is none. */
const LAST_OK = (column: string) => `
  (
    select l.${column} from public.google_indexing_log l
    where l.job_id = j.id and l.http_status = 200
    order by l.sent_at desc, l.id desc
    limit 1
  )`;
/** One try a day for each job, whatever Google answered. */
const NOT_TRIED_TODAY = (kind: Kind) => `
  not exists (
    select 1 from public.google_indexing_log t
    where t.job_id = j.id and t.type = '${kind}'
      and t.sent_at > now() - interval '1 day'
  )`;

/** Closed pages: first those Google heard of from us, then the newest. */
async function closedJobs(client: PoolClient, limit: number) {
  const { rows } = await client.query(
    `
    select j.id, e.title_normalized as title, c.name as company_name,
      ${LAST_OK("url")} as sent_url
    from public.jobs j
    join public.companies c on c.id = j.company_id
    join public.job_effective_values e on e.job_id = j.id
    where not (${CUSTOMER_ELIGIBLE_SQL})
      and (
        ${LAST_OK("type")} = 'URL_UPDATED'
        or (
          ${LAST_OK("type")} is null
          and j.source_status = 'closed'
          and j.visibility_status = 'published'
          and j.closed_at > now() - interval '${NEW_JOB_DAYS} days'
          and j.closed_at > j.first_seen_at + interval '${WAIT_DAYS} days'
        )
      )
      and ${NOT_TRIED_TODAY("URL_DELETED")}
    order by ${LAST_OK("type")} is null, j.closed_at desc nulls last
    limit $1
    `,
    [limit],
  );
  return rows;
}

/** Listed jobs found between WAIT_DAYS and NEW_JOB_DAYS ago, newest first. */
async function openJobs(
  client: PoolClient,
  pool: Pool,
  limit: number,
  skip: string[],
) {
  const { rows } = await client.query(
    `
    select j.id
    from public.jobs j
    join public.companies c on c.id = j.company_id
    join public.job_effective_values e on e.job_id = j.id
    where ${await customerListedSql(pool)}
      and j.first_seen_at <= now() - interval '${WAIT_DAYS} days'
      and j.first_seen_at > now() - interval '${NEW_JOB_DAYS} days'
      and ${LAST_OK("type")} is distinct from 'URL_UPDATED'
      and ${NOT_TRIED_TODAY("URL_UPDATED")}
      and j.id <> all($2::uuid[])
    order by j.first_seen_at desc
    limit $1
    `,
    [limit, skip],
  );
  return rows;
}

export type IndexingRun = {
  updated: number;
  deleted: number;
  failed: number;
  /** Google's answer that ended the run early, or "no_answer". */
  stopped: number | "no_answer" | null;
};

/**
 * One round. Closed jobs may use up to half of the day's requests, so a busy
 * day of closings can't keep new jobs out. `skip` collects open jobs without
 * JobPosting data (no country, for example), so they are looked at once.
 */
export async function runGoogleIndexing(options: {
  pool: Pool;
  origin: string;
  key: Key;
  dailyLimit?: number;
  skip?: Set<string>;
  fetch?: Fetch;
  stopping?: () => boolean;
}): Promise<IndexingRun | null> {
  const { pool, origin, key } = options;
  const limit = options.dailyLimit ?? DEFAULT_DAILY_LIMIT;
  const skip = options.skip ?? new Set<string>();
  const send = options.fetch ?? fetch;
  const run: IndexingRun = { updated: 0, deleted: 0, failed: 0, stopped: null };
  const client = await pool.connect();
  let locked = false;
  try {
    locked = (
      await client.query("select pg_try_advisory_lock($1) as locked", [LOCK_ID])
    ).rows[0].locked;
    if (!locked) return null;
    const { rows } = await client.query(`
      select count(*)::int as used,
        count(*) filter (where type = 'URL_DELETED')::int as used_deleted
      from public.google_indexing_log
      where sent_at >= date_trunc('day', now() at time zone 'America/Los_Angeles')
        at time zone 'America/Los_Angeles'
    `);
    let left = limit - rows[0].used;
    let leftDeleted = Math.min(
      left,
      Math.ceil(limit / 2) - rows[0].used_deleted,
    );
    if (left <= 0) return run;

    let token: string | null = null;
    /** False ends the run. */
    const notify = async (jobId: string, url: string, type: Kind) => {
      token ??= await accessToken(key, send);
      let status: number | null = null;
      try {
        const response = await send(PUBLISH_URL, {
          method: "POST",
          signal: AbortSignal.timeout(15_000),
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ url, type }),
        });
        status = response.status;
        await response.body?.cancel();
      } catch {
        // Logged below without a status.
      }
      await client.query(
        `insert into public.google_indexing_log (job_id, url, type, http_status)
         values ($1, $2, $3, $4)`,
        [jobId, url, type, status],
      );
      left -= 1;
      if (status === 200) {
        run[type === "URL_UPDATED" ? "updated" : "deleted"] += 1;
        return true;
      }
      run.failed += 1;
      // A bad address concerns one page; anything else concerns all of them.
      if (status === 400) return true;
      run.stopped = status ?? "no_answer";
      return false;
    };
    const mayGoOn = () => left > 0 && !options.stopping?.();

    if (leftDeleted > 0)
      for (const job of await closedJobs(client, leftDeleted)) {
        if (!mayGoOn() || leftDeleted <= 0) break;
        // Google wants the page itself to be gone or noindex first.
        const gone = await getPublicJobDetail(pool, String(job.id)).then(
          (detail) => detail.availability === "closed",
          (error: unknown) => {
            if (error instanceof CustomerError && error.status === 404)
              return true;
            throw error;
          },
        );
        if (!gone) continue;
        const url =
          job.sent_url ??
          `${origin}/jobs/${buildJobSlug(String(job.title), String(job.company_name), String(job.id))}`;
        leftDeleted -= 1;
        if (!(await notify(String(job.id), url, "URL_DELETED"))) return run;
      }

    while (mayGoOn()) {
      const jobs = await openJobs(client, pool, Math.min(left, 50), [...skip]);
      if (!jobs.length) break;
      for (const { id } of jobs) {
        if (!mayGoOn()) break;
        // Each job is looked at once in this process, sent or not.
        skip.add(String(id));
        const detail = await getPublicJobDetail(pool, String(id)).catch(
          (error: unknown) => {
            if (error instanceof CustomerError) return null;
            throw error;
          },
        );
        if (
          detail?.availability !== "available" ||
          !buildJobPostingJsonLd(detail.job, origin)
        )
          continue;
        const url = `${origin}/jobs/${detail.canonical_slug}`;
        if (!(await notify(String(id), url, "URL_UPDATED"))) {
          // Not this job's fault: try it again later.
          skip.delete(String(id));
          return run;
        }
      }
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
export function startGoogleIndexing(options: {
  pool: Pool;
  origin: string;
  key: Key;
  dailyLimit: number;
  log: (
    service: string,
    event: string,
    fields?: Record<string, unknown>,
    level?: string,
  ) => void;
}): () => Promise<void> {
  const { log } = options;
  let skip = new Set<string>();
  let skipSince = Date.now();
  let stopping = false;
  let pausedUntil = 0;
  let current: Promise<void> | null = null;

  const round = async () => {
    if (Date.now() < pausedUntil) return;
    // A job's data can improve: look at the skipped ones again each day.
    if (Date.now() - skipSince > 86_400_000) {
      skip = new Set();
      skipSince = Date.now();
    }
    try {
      const run = await runGoogleIndexing({
        ...options,
        skip,
        stopping: () => stopping,
      });
      if (!run) return;
      if (run.stopped !== null) pausedUntil = Date.now() + PAUSE_MS;
      if (run.updated || run.deleted || run.failed)
        log(
          "web",
          "google_indexing.sent",
          { ...run },
          run.failed ? "warn" : "info",
        );
    } catch (error) {
      pausedUntil = Date.now() + PAUSE_MS;
      log(
        "web",
        "google_indexing.failed",
        {
          code: (error as { code?: string } | null)?.code ?? "UNKNOWN",
          message: error instanceof Error ? error.message : undefined,
        },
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
  const first = setTimeout(tick, 60_000);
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
