import type { PoolClient } from "pg";
import {
  loadAdmissionPolicy,
  newJobWindow,
  type AdmissionPolicy,
} from "../../jobs/admission.ts";
import { isBaselineBoard } from "../../jobs/listings.ts";
import type { ListingContext } from "./engine.ts";
import type { KnownSiteJob } from "./successfactors-site.ts";
import type { ExtractedJob } from "./types.ts";

export function importLookup(
  db: Pick<PoolClient, "query">,
  board: { id: string; company_name: string },
  options: { maxNewJobAgeDays?: number } = {},
) {
  let ids: Promise<Set<string>> | undefined;
  let policy: Promise<AdmissionPolicy> | undefined;
  let updated: Promise<Map<string, string | null>> | undefined;
  // Active jobs only: a closed job must be re-ingested so that it can reopen.
  function knownUpdatedAt() {
    return (updated ??= db
      .query<{ external_job_id: string; source_updated_at: Date | null }>(
        "select external_job_id,source_updated_at from public.jobs where board_id=$1 and source_status='active'",
        [board.id],
      )
      .then(
        (result) =>
          new Map(
            result.rows.map((row) => [
              row.external_job_id,
              row.source_updated_at
                ? new Date(row.source_updated_at).toISOString()
                : null,
            ]),
          ),
      ));
  }
  // Thin listing index (public.job_listings) plus what the extractor needs to decide
  // which unseen-in-jobs IDs still deserve a detail request.
  let listing: Promise<ListingContext> | undefined;
  function listingContext() {
    policy ??= loadAdmissionPolicy(db);
    return (listing ??= Promise.all([
      isBaselineBoard(db, board.id),
      db.query<{
        external_job_id: string;
        is_baseline: boolean;
        role_ids: string[] | null;
        first_seen_at: Date;
        source_published_at: Date | null;
        place_skipped: boolean;
      }>(
        "select external_job_id,is_baseline,role_ids,first_seen_at,source_published_at,place_skipped from public.job_listings where board_id=$1",
        [board.id],
      ),
      policy,
    ]).then(([baseline, result, admission]) => ({
      baseline,
      listings: new Map(
        result.rows.map((row) => [
          row.external_job_id,
          {
            is_baseline: row.is_baseline,
            role_ids: row.role_ids ?? [],
            place_skipped: row.place_skipped,
            first_seen_at: row.first_seen_at,
            source_published_at: row.source_published_at?.toISOString() ?? null,
          },
        ]),
      ),
      enabledRoleIds: admission.enabledRoleIds,
      isTechTitle: admission.isTechTitle,
    })));
  }
  function existingIds() {
    return (ids ??= db
      .query<{ external_job_id: string }>(
        "select external_job_id from public.jobs where board_id=$1",
        [board.id],
      )
      .then(
        (result) => new Set(result.rows.map((row) => row.external_job_id)),
      ));
  }
  // Active stored jobs that still have no description (a run hit its budget).
  let bare: Promise<Set<string>> | undefined;
  function withoutDescription() {
    return (bare ??= db
      .query<{ external_job_id: string }>(
        "select external_job_id from public.jobs where board_id=$1 and source_status='active' and description_text is null",
        [board.id],
      )
      .then(
        (result) => new Set(result.rows.map((row) => row.external_job_id)),
      ));
  }
  // SAP Career Site: pages already read, and jobs already stored.
  async function siteKnown() {
    const rows = (
      await db.query<{ external_job_id: string } & KnownSiteJob>(
        `select external_job_id, c.verdict, c.lastmod::text lastmod,
                c.checked_at::text checked_at,
                case when j.id is null then null
                     when j.source_status = 'active' then 'active'
                     else 'closed' end stored,
                j.description_text is not null has_description
           from (select * from public.career_site_job_checks where board_id=$1) c
           full join (select id,external_job_id,source_status,description_text
                        from public.jobs where board_id=$1) j
          using (external_job_id)`,
        [board.id],
      )
    ).rows;
    return new Map(
      rows.map(({ external_job_id, ...row }) => [external_job_id, row]),
    );
  }
  // Too old to be added, or read before and not stored because of its place
  // (place-filter.ts), so its page is not worth a request. The list may
  // have no date (BambooHR): the index keeps the one its page gave.
  async function neverAdded(job: ExtractedJob) {
    const context = await listingContext(),
      listed = context.listings.get(job.external_job_id);
    if (listed?.place_skipped) return true;
    return (
      newJobWindow(
        job.source_published_at ?? listed?.source_published_at,
        Date.now(),
        {
          baseline: context.baseline || listed?.is_baseline,
          firstSeenAt: listed?.first_seen_at,
          maxAgeDays: options.maxNewJobAgeDays,
        },
      ) === "outsideWindow"
    );
  }
  return {
    existingIds,
    siteKnown,
    knownUpdatedAt,
    listingContext,
    /** Detail requests (Workday): unseen jobs that match a role, and stored
     * active jobs still missing their description. */
    async needsDetail(job: ExtractedJob) {
      if ((await withoutDescription()).has(job.external_job_id)) return true;
      if ((await existingIds()).has(job.external_job_id)) return false;
      if (await neverAdded(job)) return false;
      policy ??= loadAdmissionPolicy(db);
      return (await policy).roleDecision(job, board.company_name) === "admit";
    },
    async needsPostingDate(job: ExtractedJob) {
      if ((await existingIds()).has(job.external_job_id)) return false;
      if (await neverAdded(job)) return false;
      policy ??= loadAdmissionPolicy(db);
      return (await policy).roleDecision(job, board.company_name) === "admit";
    },
  };
}
