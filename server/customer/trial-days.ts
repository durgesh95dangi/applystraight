import type { Pool } from "pg";
import { TRIAL_DAYS_SLOT } from "../../src/shared/paywall.ts";
import { CompanyError } from "../../src/shared/companies.ts";
import { recordInput } from "../../src/shared/admin.ts";
import { adminAudit } from "../imports/repository.ts";

// How many free days an account gets, counted from its sign-up. The
// administrator sets the number on /admin/settings; it is live at once, in the
// count and in every page text, without a release.

export const MIN_TRIAL_DAYS = 2;
export const MAX_TRIAL_DAYS = 365;

const LATEST =
  "select days from public.free_trial_days order by id desc limit 1";

// One number for every page, so it isn't read again for each request.
const KEEP_MS = 5000;
const known = new WeakMap<Pool, { days: number; until: number }>();

/** What somebody who signs up now gets. */
export async function currentTrialDays(pool: Pool): Promise<number> {
  const cached = known.get(pool);
  if (cached && cached.until > Date.now()) return cached.days;
  const { rows } = await pool.query<{ days: number }>(LATEST);
  known.set(pool, { days: rows[0].days, until: Date.now() + KEEP_MS });
  return rows[0].days;
}

/**
 * What the account that signed up at `created` gets: the number offered then,
 * or today's when that is higher. So more days help everybody at once, and
 * fewer days count only for people who sign up after the change.
 */
export async function trialDaysFor(pool: Pool, created: Date): Promise<number> {
  const { rows } = await pool.query<{ days: number }>(
    `select greatest(
       (${LATEST}),
       (select days from public.free_trial_days
         where effective_from <= $1 order by id desc limit 1)
     ) days`,
    [created],
  );
  return rows[0].days;
}

/** For a page, which must open even when the database doesn't answer. */
async function shownTrialDays(pool: Pool): Promise<number> {
  const lastKnown = () => known.get(pool)?.days ?? 14;
  return Promise.race([
    currentTrialDays(pool).catch(lastKnown),
    new Promise<number>((done) => {
      setTimeout(() => done(lastKnown()), 1500).unref();
    }),
  ]);
}

/** Writes the number into a page: texts carry TRIAL_DAYS_SLOT in its place. */
export async function withTrialDays(
  pool: Pool,
  response: Response,
): Promise<Response> {
  if (!/^text\/(html|plain)/.test(response.headers.get("content-type") ?? ""))
    return response;
  const text = await response.text();
  return new Response(
    text.includes(TRIAL_DAYS_SLOT)
      ? text.replaceAll(TRIAL_DAYS_SLOT, String(await shownTrialDays(pool)))
      : text || null,
    response,
  );
}

export async function trialDaysSetting(pool: Pool) {
  const { rows } = await pool.query(
    "select days, effective_from changed_at from public.free_trial_days order by id desc limit 1",
  );
  return { ...rows[0], min: MIN_TRIAL_DAYS, max: MAX_TRIAL_DAYS };
}

export async function saveTrialDays(pool: Pool, actor: string, raw: unknown) {
  const { days } = recordInput(raw, ["days"]);
  if (
    !Number.isInteger(days) ||
    Number(days) < MIN_TRIAL_DAYS ||
    Number(days) > MAX_TRIAL_DAYS
  )
    throw new CompanyError(
      400,
      "INVALID_TRIAL_DAYS",
      `Enter a whole number of days from ${MIN_TRIAL_DAYS} to ${MAX_TRIAL_DAYS}.`,
    );
  const client = await pool.connect();
  try {
    await client.query("begin");
    const before = (await client.query(LATEST)).rows[0].days;
    if (before !== days) {
      await client.query(
        "insert into public.free_trial_days (days, changed_by) values ($1, $2)",
        [days, actor],
      );
      await adminAudit(
        client,
        actor,
        "free_trial.updated",
        null,
        { days },
        undefined,
        undefined,
        { days: before },
      );
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
  known.set(pool, { days: Number(days), until: Date.now() + KEEP_MS });
  return trialDaysSetting(pool);
}
