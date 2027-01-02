import type { Pool } from "pg";
import { withCustomerTx } from "./repository.ts";

/**
 * What a person told us with the buttons on a job card. Hidden and "Not
 * relevant" jobs leave their list. Words that are only in the titles they
 * said no to move similar jobs down; words of saved jobs move them up.
 */
export type JobSignals = {
  hidden: string[];
  down: string[];
  up: string[];
  saved: Set<string>;
};

// Words almost every title has: they say nothing about a person's taste.
const COMMON = new Set(
  "senior junior lead staff principal mid level engineer engineering developer development designer manager analyst specialist associate intern remote hybrid india usa united states with and for the full time contract software".split(
    " ",
  ),
);
const words = (title: string) =>
  title
    .toLowerCase()
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter(
      (word) => word.length > 2 && !COMMON.has(word) && !/^\d/.test(word),
    );

/** Words of `from` that are in no title of `but` and no wanted role. */
export function tasteWords(from: string[], but: string[], roles: string[]) {
  const keep = new Set([...but, ...roles].flatMap(words));
  return [...new Set(from.flatMap(words))]
    .filter((word) => !keep.has(word))
    .slice(0, 40);
}

const MARK_TABLES = {
  saved: "customer_saved_jobs",
  hidden: "customer_hidden_jobs",
} as const;

/** Saves or hides a job, or undoes it. False when there is no such job. */
export async function markJob(
  pool: Pool,
  userId: string,
  jobId: string,
  kind: keyof typeof MARK_TABLES,
  on: boolean,
): Promise<boolean> {
  const table = MARK_TABLES[kind];
  return withCustomerTx(pool, userId, async (client) => {
    if (!on) {
      await client.query(
        `delete from public.${table} where user_id = $1 and job_id = $2`,
        [userId, jobId],
      );
      return true;
    }
    const job = await client.query("select 1 from public.jobs where id = $1", [
      jobId,
    ]);
    if (!job.rowCount) return false;
    await client.query(
      `insert into public.${table} (user_id, job_id) values ($1, $2)
       on conflict do nothing`,
      [userId, jobId],
    );
    return true;
  });
}

export async function loadJobSignals(
  pool: Pool,
  userId: string,
): Promise<JobSignals> {
  return withCustomerTx(pool, userId, async (client) => {
    const { rows } = await client.query(
      `select 'saved' as kind, s.job_id, e.title_normalized as title
         from public.customer_saved_jobs s
         join public.job_effective_values e on e.job_id = s.job_id
        where s.user_id = $1
       union all
       select 'hidden', h.job_id, null from public.customer_hidden_jobs h where h.user_id = $1
       union all
       select 'flagged', f.job_id, f.title_snapshot
         from public.job_relevance_flags f where f.user_id = $1`,
      [userId],
    );
    const roles = (
      await client.query(
        `select coalesce(r.name, p.custom_role_text) as name
           from public.customer_preferred_roles p
           left join public.job_roles r on r.id = p.normalized_role_id
          where p.user_id = $1`,
        [userId],
      )
    ).rows.map((row) => String(row.name ?? ""));
    const titles = (kind: string) =>
      rows
        .filter((row) => row.kind === kind)
        .map((row) => String(row.title ?? ""));
    const saved = titles("saved");
    const flagged = titles("flagged");
    return {
      hidden: rows
        .filter((row) => row.kind !== "saved")
        .map((row) => String(row.job_id)),
      down: tasteWords(flagged, saved, roles),
      up: tasteWords(saved, flagged, roles),
      saved: new Set(
        rows
          .filter((row) => row.kind === "saved")
          .map((row) => String(row.job_id)),
      ),
    };
  });
}
