import type { Pool } from "pg";
import {
  cleanJobTitle,
  cleanLocations,
  placeName,
} from "../../src/shared/job-text.ts";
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
/**
 * One opening posted once per city ("Team Leader - Kingston, MA" and "Team
 * Leader - Salem, NH") is one card with "4 locations" (Durga, 2 Jan 2027).
 * Same company, same title without its place, same level and work type, and
 * texts at least this much alike; the text may name the city and its pay.
 * Every posting keeps its own page.
 */
export const SAME_JOB_MIN_SIMILARITY = 0.8;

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
function similarity(
  a: Set<string>,
  b: Set<string>,
  atLeast = DUPLICATE_MIN_SIMILARITY,
): number {
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  if (small.size / large.size < atLeast) return 0;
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

export type SameJob = {
  id: string;
  title: string;
  company_name: string;
  /** "Bengaluru, India"; every place of this posting. */
  places: string[];
  first_seen_at: Date;
};

export type SameJobCandidate = SameJob & {
  /** Company, title without place, level and work type. */
  key: string;
  description: string;
};

/** Postings of one opening in several places; groups of two and more. */
export function findSameJobs(
  jobs: SameJobCandidate[],
  dismissed: ReadonlySet<string> = new Set(),
): SameJob[][] {
  const byKey = new Map<string, SameJobCandidate[]>();
  for (const job of jobs) {
    if (!job.description.trim()) continue;
    const list = byKey.get(job.key);
    if (list) list.push(job);
    else byKey.set(job.key, [job]);
  }
  const found: SameJob[][] = [];
  for (const list of byKey.values()) {
    if (list.length < 2) continue;
    // Newest first: that posting is the card.
    list.sort(
      (a, b) =>
        b.first_seen_at.getTime() - a.first_seen_at.getTime() ||
        (a.id < b.id ? 1 : -1),
    );
    const groups: { runs: Set<string>; jobs: SameJobCandidate[] }[] = [];
    for (const job of list) {
      const runs = shingles(dedupeDescription(job.description));
      const group = groups.find(
        (item) =>
          !dismissed.has(pairKey(item.jobs[0].id, job.id)) &&
          // The same places too: two cards nobody can tell apart, such as one
          // job written in German and again in English.
          (item.jobs[0].places.join("|") === job.places.join("|") ||
            similarity(item.runs, runs, SAME_JOB_MIN_SIMILARITY) >=
              SAME_JOB_MIN_SIMILARITY),
      );
      if (group) group.jobs.push(job);
      else groups.push({ runs, jobs: [job] });
    }
    for (const group of groups)
      if (group.jobs.length > 1)
        found.push(
          group.jobs.map(({ key: _, description: __, ...job }) => job),
        );
  }
  return found;
}

type Copies = {
  /** Near copies, left out of every list. */
  ids: string[];
  /** Job id to all postings of the same opening, newest first. */
  same: Map<string, SameJob[]>;
};

async function loadCopies(pool: Pool): Promise<Copies> {
  const { rows: all } = await pool.query(`
    select j.id, j.company_id, j.first_seen_at, c.name as company_name,
           e.title_normalized as title,
           coalesce(e.workplace_type, 'unknown') as workplace_type,
           coalesce(e.employment_type, 'unknown') as employment_type,
           coalesce(e.seniority_level, 'unknown') as seniority_level,
           coalesce(e.remote_eligibility, j.remote_eligibility, 'unknown') as remote_eligibility,
           (select json_agg(json_build_object(
              'original_location', l.original_location, 'city', l.city,
              'state_or_region', l.state_or_region, 'country', l.country,
              'country_code', l.country_code))
              from public.job_effective_locations l where l.job_id = j.id) as locations
      from public.jobs j
      join public.companies c on c.id = j.company_id
      join public.job_effective_values e on e.job_id = j.id
      where ${CUSTOMER_ELIGIBLE_SQL}
  `);
  // Only titles a company uses more than once: their descriptions are large.
  const repeated = new Map<string, any[]>();
  for (const row of all) {
    row.shown = cleanLocations(row.locations);
    const title = dedupeTitle(cleanJobTitle(String(row.title), row.shown));
    row.key = `${row.company_id}|${title}`;
    const list = repeated.get(row.key);
    if (list) list.push(row);
    else repeated.set(row.key, [row]);
  }
  const rows = [...repeated.values()].filter((list) => list.length > 1).flat();
  if (!rows.length) return { ids: [], same: new Map() };
  const ids = rows.map((row) => row.id);
  const [texts, dismissed] = await Promise.all([
    pool.query(
      `select e.job_id, coalesce(e.data->>'description_text', '') as description,
              exists (
                select 1 from public.job_salary_ranges sr where sr.job_id = e.job_id
              ) as has_salary
         from public.job_effective_values e
        where e.job_id = any($1::uuid[])`,
      [ids],
    ),
    pool.query(
      `select job_id, candidate_job_id
         from public.job_duplicate_candidates
        where review_status = 'dismissed' and job_id = any($1::uuid[])`,
      [ids],
    ),
  ]);
  const textOf = new Map(texts.rows.map((row) => [String(row.job_id), row]));
  const notSame = new Set(
    dismissed.rows.map((row) =>
      pairKey(String(row.job_id), String(row.candidate_job_id)),
    ),
  );
  const clean = (value: unknown) =>
    typeof value === "string"
      ? value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim()
      : "";
  const hidden = findDuplicateIds(
    rows.map((row) => ({
      ...row,
      description: textOf.get(row.id)?.description ?? "",
      has_salary: Boolean(textOf.get(row.id)?.has_salary),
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
    notSame,
  );
  const gone = new Set(hidden);
  const same = new Map<string, SameJob[]>();
  for (const group of findSameJobs(
    rows
      .filter((row) => !gone.has(row.id))
      .map((row) => ({
        id: String(row.id),
        title: cleanJobTitle(String(row.title), row.shown),
        company_name: String(row.company_name),
        places: [...new Set<string>(row.shown.map(placeName).filter(Boolean))],
        first_seen_at: row.first_seen_at,
        key: [
          row.key,
          row.workplace_type,
          row.employment_type,
          row.seniority_level,
        ].join("|"),
        description: textOf.get(row.id)?.description ?? "",
      })),
    notSame,
  ))
    for (const job of group) same.set(job.id, group);
  return { ids: hidden, same };
}

type Entry = { epoch: number; expiresAt: number; copies: Copies };
const ready = new WeakMap<Pool, Entry>();
const loading = new WeakMap<Pool, Promise<Copies>>();

/** One load at a time. A failed one is logged and keeps the last ids. */
function reload(pool: Pool): Promise<Copies> {
  const running = loading.get(pool);
  if (running) return running;
  const epoch = publicDiscoveryEpoch();
  const load = loadCopies(pool)
    .then((copies) => {
      ready.set(pool, { epoch, expiresAt: Date.now() + TTL_MS, copies });
      return copies;
    })
    .catch((error: unknown) => {
      const copies = ready.get(pool)?.copies ?? { ids: [], same: new Map() };
      ready.set(pool, { epoch, expiresAt: Date.now() + RETRY_MS, copies });
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: "error",
          service: "web",
          event: "jobs.duplicates_failed",
          code: (error as { code?: string } | null)?.code ?? "UNKNOWN",
        }),
      );
      return copies;
    })
    .finally(() => loading.delete(pool));
  loading.set(pool, load);
  return load;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Waits only for the first load; after five minutes, or an admin change, the
 * next call starts a new load and still uses the last result.
 */
async function getCopies(pool: Pool): Promise<Copies> {
  const entry = ready.get(pool);
  const fresh =
    entry &&
    entry.epoch === publicDiscoveryEpoch() &&
    Date.now() < entry.expiresAt;
  const loaded = fresh ? null : reload(pool);
  return entry?.copies ?? (await loaded) ?? { ids: [], same: new Map() };
}

// Ids come from our own uuid column; the check keeps the SQL safe anyway.
const withoutIds = (sql: string, ids: string[]) => {
  const safe = ids.filter((id) => UUID.test(id));
  return safe.length
    ? `${sql}\n  and j.id <> all('{${safe.join(",")}}'::uuid[])`
    : sql;
};

/**
 * CUSTOMER_ELIGIBLE_SQL without the near copies: for every list and count. A
 * single job's own page uses CUSTOMER_ELIGIBLE_SQL.
 */
export async function customerListedSql(pool: Pool): Promise<string> {
  return withoutIds(CUSTOMER_ELIGIBLE_SQL, (await getCopies(pool)).ids);
}

/** Every posting of each opening that is posted for several places. */
export async function sameJobs(pool: Pool): Promise<Map<string, SameJob[]>> {
  return (await getCopies(pool)).same;
}

/** customerListedSql with one posting per opening: the number of cards. */
export async function customerCardsSql(pool: Pool): Promise<string> {
  const { ids, same } = await getCopies(pool);
  return withoutIds(CUSTOMER_ELIGIBLE_SQL, [
    ...ids,
    ...[...new Set(same.values())].flatMap((group) =>
      group.slice(1).map((job) => job.id),
    ),
  ]);
}

/** Different places of one opening, for "4 locations". */
export const placesOf = (group: SameJob[]) => [
  ...new Set(group.flatMap((job) => job.places)),
];
