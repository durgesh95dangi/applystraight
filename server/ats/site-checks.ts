import type { Pool } from "pg";
import type { ExtractionResult } from "./extraction/types.ts";

/**
 * SAP Career Site: remember which job pages were read, so the next run does not
 * read them again. Called after the jobs are stored. When storing any job
 * failed, the India pages are left out, so those jobs are read again.
 */
export async function saveSiteChecks(
  pool: Pick<Pool, "query">,
  boardId: string,
  site: NonNullable<ExtractionResult["site"]>,
  complete: boolean,
  someFailed: boolean,
) {
  const rows = site.checks.filter(
    (check) => !someFailed || check.verdict !== "india",
  );
  if (rows.length)
    await pool.query(
      `insert into public.career_site_job_checks as c (board_id,external_job_id,verdict,lastmod)
       select $1,t.external_job_id,t.verdict,t.lastmod
         from jsonb_to_recordset($2::jsonb) as t(external_job_id text,verdict text,lastmod date)
       on conflict (board_id,external_job_id) do update set
         verdict=excluded.verdict,lastmod=excluded.lastmod,checked_at=clock_timestamp()`,
      [boardId, JSON.stringify(rows)],
    );
  // Jobs that left the site need no memory; link numbers are never reused.
  if (complete && site.listed_ids.length)
    await pool.query(
      "delete from public.career_site_job_checks where board_id=$1 and not (external_job_id=any($2::text[]))",
      [boardId, site.listed_ids],
    );
}
