import type { PoolClient } from "pg";
import type {
  NormalizedJob,
  NormalizedLocation,
} from "../../src/shared/normalization.ts";
import { createHash } from "node:crypto";

/**
 * Duplicate jobs (Dec 14 site review). The same opening can arrive twice under
 * different source ids: two postings on one ATS board (T-Systems "Senior AI
 * Engineer (m/f/d)"), or one company with two boards (Atoms on "atoms" and
 * "cssmerge"). Both copies share a key built from the company, the cleaned
 * title and the cleaned locations. The newer copy is linked to the oldest open
 * copy (duplicate_suppressed + canonical_job_id) and hidden from customers.
 * Nothing is deleted; an admin can undo a link from the Duplicates review.
 */
export const DEDUPE_RULE_VERSION = "auto-1.1.0";

// "(m/f/d)", "(f/m/x)", "(m/w/d)", "(all genders)", "(h/f)" and similar tags.
const GENDER_TAG =
  /\(\s*(?:all\s+genders?|[mfwdxhi](?:\s*[/|,]\s*[mfwdxhi]){1,3}|mwd|fmd|mfd|gn)\s*\)/giu;

/** Lower-case title with gender tags, underscores and punctuation removed. */
export function dedupeTitle(title: string): string {
  return title
    .normalize("NFKC")
    .toLowerCase()
    .replace(GENDER_TAG, " ")
    .replace(/[^\p{L}\p{N}+#]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function locationPart(location: NormalizedLocation): string {
  const clean = (value: string | null) =>
    (value ?? "").normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  if (location.city)
    return [
      clean(location.country_code),
      clean(location.state_or_region),
      clean(location.city),
    ].join("|");
  // Country or region only ("US"): keep the source's own text too, so
  // "Behavior Technician" in two different clinics is not one opening.
  return `${clean(location.country_code)}|${clean(location.state_or_region)}|raw:${clean(location.original_location)}`;
}

/** Description with spacing and case folded, so re-wrapped text still matches. */
export function dedupeDescription(text: string | null | undefined): string {
  return (text ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Same opening = same company + cleaned title + same set of places + same
 * description. Jobs with no location or no description get no key and are
 * never linked automatically (the Dec 15 live dry run showed many different
 * clinic and requisition postings that share a title and a country).
 */
export function dedupeKey(
  job: Pick<
    NormalizedJob,
    "title_normalized" | "title_original" | "locations" | "description_text"
  >,
): string | null {
  const title = dedupeTitle(job.title_normalized || job.title_original || "");
  const description = dedupeDescription(job.description_text);
  const places = [...new Set((job.locations ?? []).map(locationPart))].sort();
  if (!title || !description || !places.length) return null;
  return createHash("sha256")
    .update(JSON.stringify({ title, places, description }))
    .digest("hex");
}

/**
 * Link each given job to an older open copy with the same key, when one
 * exists. Only jobs that are open, not already linked and not a canonical copy
 * themselves are linked. Pairs an admin dismissed are left alone.
 * `operation` is 'sync_dedupe' for the worker (guarded by guard_job_write) or
 * 'admin' for an administrator transaction.
 */
export async function linkExactDuplicates(
  client: PoolClient,
  ids: string[],
  operation: "sync_dedupe" | "admin",
): Promise<{ job_id: string; canonical_job_id: string }[]> {
  if (!ids.length) return [];
  const pairs = (
    await client.query(
      `select m.id as job_id, root.id as canonical_job_id
         from public.jobs m
         cross join lateral (
           select c.id
             from public.jobs c
            where c.company_id = m.company_id
              and c.dedupe_key = m.dedupe_key
              and c.id <> m.id
              and c.source_status = 'active'
              and not c.duplicate_suppressed
              and c.canonical_job_id is null
              and not c.admin_blocked
              and (c.first_seen_at, c.id) < (m.first_seen_at, m.id)
              and not exists (
                select 1 from public.job_duplicate_candidates d
                 where d.job_id = least(c.id, m.id)
                   and d.candidate_job_id = greatest(c.id, m.id)
                   and d.review_status = 'dismissed'
              )
            order by c.first_seen_at, c.id
            limit 1
         ) root
        where m.id = any($1::uuid[])
          and m.dedupe_key is not null
          and m.source_status = 'active'
          and not m.duplicate_suppressed
          and m.canonical_job_id is null
          and not exists (select 1 from public.jobs k where k.canonical_job_id = m.id)`,
      [ids],
    )
  ).rows as { job_id: string; canonical_job_id: string }[];
  if (!pairs.length) return [];
  const previous = (
    await client.query(
      "select current_setting('directapply.job_operation', true) as op",
    )
  ).rows[0]?.op as string | null;
  await client.query(
    "select set_config('directapply.job_operation', $1, true)",
    [operation],
  );
  try {
    await client.query(
      `update public.jobs j
          set duplicate_suppressed = true, canonical_job_id = x.canonical_job_id
         from jsonb_to_recordset($1::jsonb) x(job_id uuid, canonical_job_id uuid)
        where j.id = x.job_id`,
      [JSON.stringify(pairs)],
    );
  } finally {
    await client.query(
      "select set_config('directapply.job_operation', $1, true)",
      [previous ?? ""],
    );
  }
  await client.query(
    `insert into public.job_duplicate_candidates
       (job_id, candidate_job_id, match_score, matched_signals,
        detection_rule_version, review_status, canonical_job_id, review_reason, reviewed_at)
     select least(x.job_id, x.canonical_job_id), greatest(x.job_id, x.canonical_job_id),
            100, array['company', 'title', 'locations'], $2, 'confirmed',
            x.canonical_job_id, 'Linked automatically: same company, title and locations.',
            clock_timestamp()
       from jsonb_to_recordset($1::jsonb) x(job_id uuid, canonical_job_id uuid)
     on conflict (job_id, candidate_job_id) do update
        set review_status = 'confirmed',
            canonical_job_id = excluded.canonical_job_id,
            review_reason = excluded.review_reason,
            reviewed_at = excluded.reviewed_at,
            version = job_duplicate_candidates.version + 1
      where job_duplicate_candidates.review_status = 'pending'`,
    [JSON.stringify(pairs), DEDUPE_RULE_VERSION],
  );
  await client.query(
    `insert into public.job_activity_logs
       (job_id, actor_id, actor_type, action, changed_fields, new_values, sync_run_id)
     select x.job_id,
            nullif(current_setting('directapply.actor_id', true), '')::uuid,
            case when nullif(current_setting('directapply.sync_run_id', true), '') is null
                 then 'administrator' else 'system' end,
            'duplicate.auto_linked',
            array['duplicate_suppressed', 'canonical_job_id'],
            jsonb_build_object('canonical_job_id', x.canonical_job_id, 'rule', $2::text),
            nullif(current_setting('directapply.sync_run_id', true), '')::uuid
       from jsonb_to_recordset($1::jsonb) x(job_id uuid, canonical_job_id uuid)`,
    [JSON.stringify(pairs), DEDUPE_RULE_VERSION],
  );
  return pairs;
}
