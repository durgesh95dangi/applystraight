import type { Pool } from "pg";
import { dedupeDescription, dedupeTitle } from "../jobs/dedupe.ts";
import { publicDiscoveryEpoch } from "./cache.ts";
import { CUSTOMER_ELIGIBLE_SQL } from "./eligibility.ts";

/**
 * Near copies in customer lists (Dec 23 test: Babylist "Staff Product
 * Designer, E-Commerce" was listed twice). The stored rule in
 * server/jobs/dedupe.ts links only postings with the same places and the same
 * description. Companies also post one opening twice with an extra country or
 * a slightly edited text; those are left out of lists and counts here.
 *
 * Nothing is written: the job stays published and its own page still opens.
 * Two postings are one opening when the company and cleaned title are equal,
 * the kept one covers every place and fact of the other, and the descriptions
 * are at least 85% alike. In the Dec 23 local sample real copies scored 0.86
 * and up, and different openings with one title 0.62 and down.
 */
export const DUPLICATE_MIN_SIMILARITY = 0.85;

const TTL_MS = 5 * 60_000;
/** After a failed load, wait this long before asking the database again. */
const RETRY_MS = 30_000;

export type DuplicateCandidate = {
  id: string;
  company_id: string;
  title: string;
  /** One key per place, such as "us|new york|new york city". */
  places: string[];
  workplace_type: string;
  employment_type: string;
  remote_eligibility: string;
  has_salary: boolean;
  description: string;
  first_seen_at: Date;
};

const known = (value: string) => value !== "" && value !== "unknown";

/** Everything a filter could find `other` by, `kept` is found by too. */
function covers(kept: DuplicateCandidate, other: DuplicateCandidate): boolean {
  const fact = (a: string, b: string) => a === b || !known(b);
  const places = new Set(kept.places);
  return (
    fact(kept.workplace_type, other.workplace_type) &&
    fact(kept.employment_type, other.employment_type) &&
    fact(kept.remote_eligibility, other.remote_eligibility) &&
    (kept.has_salary || !other.has_salary) &&
    other.places.every((place) => places.has(place))
  );
}

function shingles(text: string): Set<string> {
  const words = text.split(" ");
  const result = new Set<string>();
  if (words.length < 3) return result.add(text);
  for (let i = 0; i + 2 < words.length; i++)
    result.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  return result;
}

/** Shared three-word runs, 0 to 1. */
function similarity(a: Set<string>, b: Set<string>): number {
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  if (small.size / large.size < DUPLICATE_MIN_SIMILARITY) return 0;
  let both = 0;
  for (const run of small) if (large.has(run)) both += 1;
  return both / (small.size + large.size - both);
}

const pairKey = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);

/**
 * Ids to leave out of lists. The posting with the most places and facts is
 * kept, then the oldest one. `dismissed` holds pairs an admin said are
 * different jobs, as "smaller id:larger id".
 */
export function findDuplicateIds(
  jobs: DuplicateCandidate[],
  dismissed: ReadonlySet<string> = new Set(),
): string[] {
  const groups = new Map<string, DuplicateCandidate[]>();
  for (const job of jobs) {
    const title = dedupeTitle(job.title);
    // Without a title, place or description there is too little to compare.
    if (!title || !job.places.length || !job.description.trim()) continue;
    const key = `${job.company_id}|${title}`;
    const group = groups.get(key);
    if (group) group.push(job);
    else groups.set(key, [job]);
  }
  const facts = (job: DuplicateCandidate) =>
    [job.workplace_type, job.employment_type, job.remote_eligibility].filter(
      known,
    ).length + (job.has_salary ? 1 : 0);
  const hidden: string[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort(
      (a, b) =>
        b.places.length - a.places.length ||
        facts(b) - facts(a) ||
        a.first_seen_at.getTime() - b.first_seen_at.getTime() ||
        (a.id < b.id ? -1 : 1),
    );
    const runs = new Map<string, Set<string>>();
    const runsOf = (job: DuplicateCandidate) => {
      let set = runs.get(job.id);
      if (!set) {
        set = shingles(dedupeDescription(job.description));
        runs.set(job.id, set);
      }
      return set;
    };
    const keep: DuplicateCandidate[] = [];
    for (const job of group) {
      const copy = keep.some(
        (other) =>
          covers(other, job) &&
          !dismissed.has(pairKey(other.id, job.id)) &&
          similarity(runsOf(other), runsOf(job)) >= DUPLICATE_MIN_SIMILARITY,
      );
      if (copy) hidden.push(job.id);
      else keep.push(job);
    }
  }
  return hidden;
}

async function loadDuplicateIds(pool: Pool): Promise<string[]> {
  // Only titles a company uses more than once: their descriptions are large.
  const { rows } = await pool.query(`
    with visible as materialized (
      select j.id, j.company_id, j.first_seen_at,
             lower(e.title_normalized) as title_key
      from public.jobs j
      join public.companies c on c.id = j.company_id
      join public.job_effective_values e on e.job_id = j.id
      where ${CUSTOMER_ELIGIBLE_SQL}
    ),
    repeated as (
      select company_id, title_key
      from visible
      group by company_id, title_key
      having count(*) > 1
    )
    select
      v.id,
      v.company_id,
      v.first_seen_at,
      e.title_normalized as title,
      coalesce(e.workplace_type, 'unknown') as workplace_type,
      coalesce(e.employment_type, 'unknown') as employment_type,
      coalesce(e.remote_eligibility, j.remote_eligibility, 'unknown') as remote_eligibility,
      exists (
        select 1 from public.job_salary_ranges sr where sr.job_id = v.id
      ) as has_salary,
      coalesce(e.data->>'description_text', '') as description,
      coalesce(e.data->'locations', '[]'::jsonb) as locations
    from repeated r
    join visible v on v.company_id = r.company_id and v.title_key = r.title_key
    join public.jobs j on j.id = v.id
    join public.job_effective_values e on e.job_id = v.id
  `);
  if (!rows.length) return [];
  const dismissed = await pool.query(
    `select job_id, candidate_job_id
       from public.job_duplicate_candidates
      where review_status = 'dismissed' and job_id = any($1::uuid[])`,
    [rows.map((row) => row.id)],
  );
  const clean = (value: unknown) =>
    typeof value === "string"
      ? value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim()
      : "";
  return findDuplicateIds(
    rows.map((row) => ({
      ...row,
      places: [
        ...new Set(
          (Array.isArray(row.locations) ? row.locations : []).map(
            (place: Record<string, unknown>) => {
              const area = `${clean(place.country_code)}|${clean(place.state_or_region)}`;
              // Country or region only: the company's own words too, so one
              // title in two unnamed offices is not one opening.
              return place.city
                ? `${area}|${clean(place.city)}`
                : `${area}|raw:${clean(place.original_location)}`;
            },
          ),
        ),
      ],
    })) as DuplicateCandidate[],
    new Set(
      dismissed.rows.map((row) =>
        pairKey(String(row.job_id), String(row.candidate_job_id)),
      ),
    ),
  );
}

type Entry = { epoch: number; expiresAt: number; ids: string[] };
const ready = new WeakMap<Pool, Entry>();
const loading = new WeakMap<Pool, Promise<string[]>>();

/** One load at a time. A failed one is logged and keeps the last ids. */
function reload(pool: Pool): Promise<string[]> {
  const running = loading.get(pool);
  if (running) return running;
  const epoch = publicDiscoveryEpoch();
  const load = loadDuplicateIds(pool)
    .then((ids) => {
      ready.set(pool, { epoch, expiresAt: Date.now() + TTL_MS, ids });
      return ids;
    })
    .catch((error: unknown) => {
      const ids = ready.get(pool)?.ids ?? [];
      ready.set(pool, { epoch, expiresAt: Date.now() + RETRY_MS, ids });
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: "error",
          service: "web",
          event: "jobs.duplicates_failed",
          code: (error as { code?: string } | null)?.code ?? "UNKNOWN",
        }),
      );
      return ids;
    })
    .finally(() => loading.delete(pool));
  loading.set(pool, load);
  return load;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * CUSTOMER_ELIGIBLE_SQL without the near copies: for every list and count. A
 * single job's own page uses CUSTOMER_ELIGIBLE_SQL. Waits only for the first
 * load; after five minutes, or an admin change, the next call starts a new
 * load and still uses the last ids.
 */
export async function customerListedSql(pool: Pool): Promise<string> {
  const entry = ready.get(pool);
  const fresh =
    entry &&
    entry.epoch === publicDiscoveryEpoch() &&
    Date.now() < entry.expiresAt;
  const loaded = fresh ? null : reload(pool);
  // Ids come from our own uuid column; the check keeps the SQL safe anyway.
  const ids = (entry?.ids ?? (await loaded) ?? []).filter((id) =>
    UUID.test(id),
  );
  return ids.length
    ? `${CUSTOMER_ELIGIBLE_SQL}\n  and j.id <> all('{${ids.join(",")}}'::uuid[])`
    : CUSTOMER_ELIGIBLE_SQL;
}
