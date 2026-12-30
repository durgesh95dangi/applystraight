import type { Pool } from "pg";
import type { IntelligenceConfig } from "../../src/shared/intelligence.ts";
import type { NormalizationInput } from "../../src/shared/normalization.ts";
import { classify, normalizeTitle } from "../intelligence/engine.ts";
import { loadConfiguration } from "../intelligence/repository.ts";

/**
 * Thin listing index (public.job_listings).
 *
 * Every job a board lists is recorded here, whatever its role, with title, URL,
 * location and first/last seen times. Titles are classified against every
 * enabled role by title alone, so:
 *  - adding a role or alias reclassifies stored titles without a re-scrape,
 *  - titles that match no role surface in the admin "Unmatched titles" list,
 *  - per-company scheduling tiers count real new listings.
 * Full descriptions are still only stored in public.jobs for admitted jobs.
 */

export function titleKey(title: string) {
  return normalizeTitle(title || "").title.slice(0, 500);
}

type Board = { id: string; company_id: string };

/**
 * True when a board has never been listed or imported before. Call it before
 * listings.record() for the current run. Baseline runs use BASELINE_MAX_AGE_DAYS.
 */
export async function isBaselineBoard(
  db: Pick<Pool, "query">,
  boardId: string,
) {
  return !(
    await db.query(
      "select exists(select 1 from public.job_listings where board_id=$1) or exists(select 1 from public.jobs where board_id=$1) seen",
      [boardId],
    )
  ).rows[0].seen;
}

const clip = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

export function createListingIndex(pool: Pool) {
  let config: IntelligenceConfig | null = null;
  const cache = new Map<string, string[]>();

  async function current() {
    const version = (
      await pool.query(
        "select version from public.classification_settings where id",
      )
    ).rows[0]?.version as number | undefined;
    if (!config || config.version !== version) {
      config = await loadConfiguration(pool);
      cache.clear();
    }
    return config;
  }

  function rolesFor(cfg: IntelligenceConfig, title: string) {
    const key = titleKey(title);
    const hit = cache.get(key);
    if (hit) return hit;
    let roles: string[] = [];
    if (key) {
      const result = classify(
        { title, description: "", department: "", company: "", provider: "" },
        cfg,
      );
      roles =
        result.status === "classified"
          ? result.assigned.map((r) => r.role_id)
          : result.status === "review"
            ? result.candidates.filter((c) => c.score > 0).map((c) => c.role_id)
            : [];
    }
    if (cache.size > 50_000) cache.clear();
    cache.set(key, roles);
    return roles;
  }

  /**
   * Record one sync's listing. `jobs` are the mapped listings (title etc.);
   * `observedIds` are every ID seen this run (including ones skipped as
   * unchanged). When the snapshot is complete, open listings not observed are
   * closed. Nothing is ever deleted.
   */
  async function record(
    board: Board,
    jobs: NormalizationInput[],
    observedIds: string[],
    complete: boolean,
  ) {
    const cfg = await current();
    const baseline = !(
      await pool.query(
        "select exists(select 1 from public.job_listings where board_id=$1) seen",
        [board.id],
      )
    ).rows[0].seen;
    const rows = new Map<string, NormalizationInput>();
    for (const job of jobs)
      if (job.external_job_id && !rows.has(job.external_job_id))
        rows.set(job.external_job_id, job);
    const list = [...rows.values()];
    if (list.length)
      await pool.query(
        `insert into public.job_listings as l
           (board_id,company_id,external_job_id,title,title_key,job_url,location,source_published_at,is_baseline,role_ids,classified_version)
         select $1,$2,t.id,t.title,t.title_key,t.url,t.location,t.published,$3,
                coalesce((select array_agg(x) from jsonb_array_elements_text(t.roles) x),'{}'),$4
           from jsonb_to_recordset($5::jsonb) as t(id text,title text,title_key text,url text,location text,published timestamptz,roles jsonb)
         on conflict (board_id,external_job_id) do update set
           title=excluded.title,
           title_key=excluded.title_key,
           job_url=coalesce(excluded.job_url,l.job_url),
           location=coalesce(excluded.location,l.location),
           source_published_at=coalesce(excluded.source_published_at,l.source_published_at),
           role_ids=excluded.role_ids,
           classified_version=excluded.classified_version,
           last_seen_at=clock_timestamp(),
           closed_at=null`,
        [
          board.id,
          board.company_id,
          baseline,
          cfg.version,
          JSON.stringify(
            list.map((job) => ({
              id: String(job.external_job_id).slice(0, 200),
              title: (job.title ?? "").slice(0, 500),
              title_key: titleKey(job.title ?? ""),
              url: clip(job.source_job_url ?? job.apply_url, 2000),
              location: clip(
                job.location_raw ?? job.locations_raw?.join(" · "),
                500,
              ),
              published:
                job.source_published_at &&
                Number.isFinite(Date.parse(job.source_published_at))
                  ? job.source_published_at
                  : null,
              roles: rolesFor(cfg, job.title ?? ""),
            })),
          ),
        ],
      );
    const seen = [...new Set(observedIds)].filter((id) => !rows.has(id));
    if (seen.length)
      await pool.query(
        "update public.job_listings set last_seen_at=clock_timestamp(),closed_at=null where board_id=$1 and external_job_id=any($2::text[])",
        [board.id, seen],
      );
    if (complete && observedIds.length)
      await pool.query(
        "update public.job_listings set closed_at=clock_timestamp() where board_id=$1 and closed_at is null and not (external_job_id=any($2::text[]))",
        [board.id, [...new Set(observedIds)]],
      );
    return { recorded: list.length, baseline };
  }

  /** The list is as we last read it (304): every open listing was seen again. */
  async function touch(boardId: string) {
    return (
      (
        await pool.query(
          "update public.job_listings set last_seen_at=clock_timestamp() where board_id=$1 and closed_at is null",
          [boardId],
        )
      ).rowCount ?? 0
    );
  }

  /**
   * After a taxonomy change, reclassify stored open titles in bounded batches.
   * Companies with newly matched, not-yet-imported listings for an
   * import-enabled role are moved to the front of the schedule (backfill).
   */
  async function reclassify(limit = 2000) {
    const cfg = await current();
    const titles = (
      await pool.query(
        "select title_key,min(title) title from public.job_listings where closed_at is null and classified_version is distinct from $1 group by title_key limit $2",
        [cfg.version, limit],
      )
    ).rows as { title_key: string; title: string }[];
    if (!titles.length) return 0;
    const payload = titles.map((t) => ({
      key: t.title_key,
      roles: rolesFor(cfg, t.title),
    }));
    await pool.query(
      `update public.job_listings l
          set role_ids=coalesce((select array_agg(x) from jsonb_array_elements_text(t.roles) x),'{}'),
              classified_version=$1
         from jsonb_to_recordset($2::jsonb) as t(key text,roles jsonb)
        where l.title_key=t.key and l.closed_at is null and l.classified_version is distinct from $1`,
      [cfg.version, JSON.stringify(payload)],
    );
    const importRoles = cfg.roles
      .filter((r) => r.import_enabled && r.is_enabled)
      .map((r) => String(r.id));
    if (importRoles.length)
      await pool.query(
        `update public.company_sync_schedules cs set next_run_at=clock_timestamp()
          where cs.enabled and cs.next_run_at>clock_timestamp()
            and cs.company_id in (
              select distinct l.company_id from public.job_listings l
               where l.closed_at is null and l.title_key=any($1::text[])
                 and l.role_ids && $2::text[]
                 and not exists(select 1 from public.jobs j where j.board_id=l.board_id and j.external_job_id=l.external_job_id))`,
        [titles.map((t) => t.title_key), importRoles],
      );
    return titles.length;
  }

  return { record, touch, reclassify };
}
