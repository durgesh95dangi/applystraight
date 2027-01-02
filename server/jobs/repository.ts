import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type {
  NormalizationInput,
  NormalizedJob,
} from "../../src/shared/normalization.ts";
import { IngestionError } from "../../src/shared/jobs.ts";
import {
  applyIntelligenceRole,
  loadAdmissionPolicy,
  type AdmissionPolicy,
} from "./admission.ts";
import { placeDecision } from "./place-filter.ts";
import { saveRoleTags } from "../roles/repository.ts";
import type { Normalizer } from "../normalization/engine.ts";
import {
  acceptedInput,
  digest,
  hashes,
  mergeSource,
  storedSourceData,
  unchangedSourceHash,
  validateJobForStorage,
} from "./content.ts";
import type { RunContext } from "./runs.ts";
import { refreshEffectiveJobs } from "./effective.ts";
import { linkExactDuplicates } from "./dedupe.ts";
type Counts = {
  excluded_records: number;
  role_review_exclusions: number;
  new_jobs: number;
  updated_jobs: number;
  normalization_only_updates: number;
  unchanged_jobs: number;
  skipped_jobs: number;
  failed_jobs: number;
  potential_duplicate_candidates: number;
};
const zero = (): Counts => ({
  excluded_records: 0,
  role_review_exclusions: 0,
  new_jobs: 0,
  updated_jobs: 0,
  normalization_only_updates: 0,
  unchanged_jobs: 0,
  skipped_jobs: 0,
  failed_jobs: 0,
  potential_duplicate_candidates: 0,
});
export const sourceColumns = [
  "company_id",
  "board_id",
  "source_provider",
  "external_job_id",
  "source_internal_job_id",
  "requisition_id",
  "title_original",
  "title_normalized",
  "normalized_role_id",
  "job_category_id",
  "role_family",
  "seniority_level",
  "location_raw",
  "description_html_sanitized",
  "description_text",
  "workplace_type",
  "remote_eligibility",
  "remote_eligible_countries",
  "remote_eligible_regions",
  "employment_type_original",
  "employment_type",
  "contract_type",
  "working_hours_type",
  "salary_original",
  "salary_min",
  "salary_max",
  "salary_currency",
  "salary_period",
  "source_job_url",
  "apply_url",
  "source_published_at",
  "source_updated_at",
  "normalization_version",
  "normalization_status",
  "normalization_warnings",
  "matched_rule_ids",
  "field_provenance",
  "missing_fields",
  "invalid_fields",
  "data_quality_score",
  "source_content_hash",
  "normalized_content_hash",
  "locations_hash",
  "departments_hash",
  "salary_hash",
  "dedupe_key",
  "last_ingestion_run_id",
];
// Columns of the fields we stopped collecting: always written empty, so older
// values clear when a job is next saved.
export const removedColumns = {
  source_internal_job_id: null,
  contract_type: "unknown",
  working_hours_type: "unknown",
};
const identity = new Set([
  "company_id",
  "board_id",
  "source_provider",
  "external_job_id",
  "last_ingestion_run_id",
]);
const sourceOnly = new Set([
  "source_internal_job_id",
  "requisition_id",
  "title_original",
  "location_raw",
  "employment_type_original",
  "salary_original",
  "source_published_at",
]);
const normalizationMetadata = new Set([
  "normalization_status",
  "normalization_warnings",
  "matched_rule_ids",
  "field_provenance",
  "missing_fields",
  "invalid_fields",
  "data_quality_score",
  "dedupe_key",
]);
const changed =
    "jobs.source_content_hash is distinct from excluded.source_content_hash",
  normalized = `(${changed} or jobs.normalized_content_hash is distinct from excluded.normalized_content_hash or jobs.normalization_version is distinct from excluded.normalization_version)`;
export type Prepared = {
  source: NormalizationInput;
  job: NormalizedJob;
  id: string;
  old?: Record<string, any>;
  hash: ReturnType<typeof hashes>;
};
export async function saveSourceRelationships(
  client: PoolClient,
  prepared: Prepared[],
) {
  for (const [kind, table, hashField] of [
    ["locations", "job_locations", "locations_hash"],
    ["departments", "job_departments", "departments_hash"],
    ["salary", "job_salary_ranges", "salary_hash"],
  ] as const) {
    const changes = prepared.filter(
      (row) => !row.old || row.old[hashField] !== row.hash[hashField],
    );
    if (!changes.length) continue;
    await client.query(
      `delete from public.${table} where job_id=any($1::uuid[])`,
      [changes.map((row) => row.id)],
    );
    const children = changes.flatMap<Record<string, unknown>>((row) =>
      kind === "locations"
        ? row.job.locations.map((location) => ({
            ...location,
            job_id: row.id,
            normalized_location_key: digest(
              location.normalization_status === "normalized"
                ? [
                    location.city,
                    location.state_or_region,
                    location.country_code,
                    location.location_type,
                  ]
                : location.original_location,
            ),
          }))
        : kind === "salary"
          ? row.job.salary_ranges.map((range) => ({
              job_id: row.id,
              minimum_amount: range.min,
              maximum_amount: range.max,
              currency: range.currency,
              period: range.period,
              location_reference: range.location,
              original_value: row.job.salary_original,
              compensation_type: "base",
            }))
          : [...new Set(row.job.departments_normalized)].map((name) => ({
              job_id: row.id,
              kind: "department",
              original_names: row.job.departments_original,
              normalized_name: name,
            })),
    );
    if (children.length) {
      const columns =
        kind === "locations"
          ? [
              "job_id",
              "original_location",
              "city",
              "state_or_region",
              "country",
              "country_code",
              "location_type",
              "normalization_status",
              "normalized_location_key",
            ]
          : kind === "salary"
            ? [
                "job_id",
                "minimum_amount",
                "maximum_amount",
                "currency",
                "period",
                "location_reference",
                "original_value",
                "compensation_type",
              ]
            : ["job_id", "kind", "original_names", "normalized_name"];
      await client.query(
        `insert into public.${table}(${columns.join(",")}) select ${columns.join(",")} from jsonb_populate_recordset(null::public.${table},$1::jsonb)`,
        [JSON.stringify(children)],
      );
    }
  }
  const payloads = prepared.map((row) => ({
    job_id: row.id,
    source_provider: row.job.source_provider,
    raw_source_data: storedSourceData(row.source),
    source_metadata: row.source.source_metadata ?? null,
    accepted_input: acceptedInput(row.source),
    payload_hash: row.hash.payload_hash,
    source_content_hash: row.hash.source_content_hash,
    source_updated_at: row.job.source_updated_at,
    captured_at: row.source.extracted_at,
  }));
  await client.query(
    `insert into directapply_auth.job_source_payloads(job_id,source_provider,raw_source_data,source_metadata,accepted_input,payload_hash,source_content_hash,source_updated_at,captured_at) select job_id,source_provider,raw_source_data,source_metadata,accepted_input,payload_hash,source_content_hash,source_updated_at,captured_at from jsonb_populate_recordset(null::directapply_auth.job_source_payloads,$1::jsonb) on conflict(job_id) do update set raw_source_data=excluded.raw_source_data,source_metadata=excluded.source_metadata,accepted_input=excluded.accepted_input,payload_hash=excluded.payload_hash,source_content_hash=excluded.source_content_hash,source_updated_at=excluded.source_updated_at,captured_at=excluded.captured_at,updated_at=clock_timestamp() where job_source_payloads.payload_hash is distinct from excluded.payload_hash or job_source_payloads.source_content_hash is distinct from excluded.source_content_hash or job_source_payloads.source_updated_at is distinct from excluded.source_updated_at`,
    [JSON.stringify(payloads)],
  );
}
export async function detectDuplicateCandidates(
  client: PoolClient,
  ids: string[],
) {
  // At most 20 indexed candidates per changed job; no company-wide Cartesian scan.
  const result = await client.query(
    `with pairs as(select least(j.id,c.id) a,greatest(j.id,c.id) b,
      array_remove(array[case when j.apply_url is not null and j.apply_url=c.apply_url then 'application_url' end,case when j.requisition_id is not null and j.requisition_id=c.requisition_id then 'requisition_id' end,case when lower(j.title_normalized)=lower(c.title_normalized) then 'title' end,case when j.locations_hash=c.locations_hash then 'locations' end,case when j.description_text is not null and j.description_text=c.description_text then 'description' end],null) signals
      from public.jobs j cross join lateral(select c.* from public.jobs c where c.company_id=j.company_id and c.id<>j.id and (c.board_id is distinct from j.board_id or j.source_provider='manual' or c.source_provider='manual') and ((j.apply_url is not null and c.apply_url=j.apply_url) or (j.requisition_id is not null and c.requisition_id=j.requisition_id) or lower(c.title_normalized)=lower(j.title_normalized)) order by c.id limit 20) c where j.id=any($1::uuid[])), qualified as(select distinct on(a,b) a,b,signals from pairs where 'application_url'=any(signals) or 'requisition_id'=any(signals) or ('title'=any(signals) and 'locations'=any(signals) and 'description'=any(signals)))
      insert into public.job_duplicate_candidates(job_id,candidate_job_id,match_score,matched_signals,detection_rule_version) select a,b,case when 'application_url'=any(signals) then 95 when 'requisition_id'=any(signals) then 85 else 60 end,signals,'1.0.0' from qualified on conflict(job_id,candidate_job_id) do nothing returning id`,
    [ids],
  );
  return result.rowCount ?? 0;
}

export function createJobRepository(pool: Pool) {
  async function progress(
    client: PoolClient,
    context: RunContext,
    counts: Counts,
    normalizedCount: number,
  ) {
    if (context.sync) {
      await client.query(
        "select set_config('directapply.sync_run_id',$1,true),set_config('directapply.sync_token',$2,true)",
        [context.sync.id, context.sync.token],
      );
      await client.query("select directapply_auth.assert_sync_lease()");
    }
    const result = await client.query(
      `update public.job_ingestion_runs set ${Object.keys(counts)
        .map((key, index) => `${key}=${key}+$${index + 3}`)
        .join(
          ",",
        )},normalized_records=normalized_records+$${Object.keys(counts).length + 3},lease_expires_at=clock_timestamp()+interval '2 minutes' where id=$1 and lease_token=$2 and status='running' and lease_expires_at>clock_timestamp()`,
      [context.id, context.token, ...Object.values(counts), normalizedCount],
    );
    if (!result.rowCount)
      throw new IngestionError(
        409,
        "LEASE_LOST",
        "This ingestion lease is no longer active.",
      );
  }
  async function ingestChunk(
    context: RunContext,
    sources: NormalizationInput[],
    normalizer: Normalizer,
    policy: AdmissionPolicy,
  ): Promise<void> {
    const client = await pool.connect(),
      counts = zero();
    try {
      await client.query("begin");
      await client.query("set local statement_timeout='15s'");
      await client.query("set local lock_timeout='5s'");
      const lease = (
        await client.query(
          "select id,statement_timestamp() as import_time from public.job_ingestion_runs where id=$1 and lease_token=$2 and status='running' and lease_expires_at>clock_timestamp() for update",
          [context.id, context.token],
        )
      ).rows[0];
      if (!lease)
        throw new IngestionError(
          409,
          "LEASE_LOST",
          "This ingestion lease is no longer active.",
        );
      if (context.sync) {
        await client.query(
          "select set_config('directapply.sync_run_id',$1,true),set_config('directapply.sync_token',$2,true)",
          [context.sync.id, context.sync.token],
        );
        await client.query("select directapply_auth.assert_sync_lease()");
      } else
        await client.query(
          "select set_config('directapply.actor_id',$1,true)",
          [context.actor],
        );
      const board = (
        await client.query(
          "select b.version,b.is_enabled,b.last_successful_test_at,c.name company_name,c.status company_status from public.company_boards b join public.companies c on c.id=b.company_id where b.id=$1 for share of b,c",
          [context.board.id],
        )
      ).rows[0];
      if (
        !board ||
        !board.is_enabled ||
        board.company_status !== "active" ||
        !board.last_successful_test_at ||
        board.version !== context.board.version
      )
        throw new IngestionError(
          409,
          "SOURCE_CHANGED",
          "Company or board eligibility changed during ingestion.",
        );
      const version = (
        await client.query(
          "select max(version)::integer version from public.normalization_rule_versions",
        )
      ).rows[0].version;
      if (version !== normalizer.snapshot.version)
        throw new IngestionError(
          409,
          "NORMALIZATION_CHANGED",
          "Normalization rules changed. Retry using the latest version.",
        );
      const existing = (
        await client.query(
          "select j.id,j.external_job_id,j.source_status,j.source_content_hash,j.normalized_content_hash,j.normalization_version,j.locations_hash,j.departments_hash,j.salary_hash,j.last_source_observed_at,j.source_updated_at,p.accepted_input from public.jobs j left join directapply_auth.job_source_payloads p on p.job_id=j.id where j.board_id=$1 and j.external_job_id=any($2::text[]) for update of j",
          [context.board.id, sources.map((s) => s.external_job_id)],
        )
      ).rows;
      const byId = new Map(existing.map((row) => [row.external_job_id, row])),
        prepared: Prepared[] = [];
      // Baseline: the board's first sync, or a listing first recorded on a
      // baseline run. Those keep the short BASELINE_MAX_AGE_DAYS limit forever,
      // so a company's back catalogue never shows up as new on a later run.
      const baseline = !(
        await client.query(
          "select exists(select 1 from public.sync_runs where board_id=$1 and status in ('completed','partial') and id is distinct from $2::uuid) or exists(select 1 from public.jobs where board_id=$1) seen",
          [context.board.id, context.sync?.id ?? null],
        )
      ).rows[0].seen;
      const listed = new Map<
        string,
        {
          is_baseline: boolean;
          first_seen_at: Date;
          source_published_at: Date | null;
        }
      >(
        (
          await client.query(
            "select external_job_id,is_baseline,first_seen_at,source_published_at from public.job_listings where board_id=$1 and external_job_id=any($2::text[])",
            [context.board.id, sources.map((s) => s.external_job_id)],
          )
        ).rows.map((row) => [row.external_job_id, row]),
      );
      const importTime = lease.import_time.getTime(),
        placeSkipped: string[] = [];
      for (const source of sources) {
        const old = byId.get(source.external_job_id),
          observed = Date.parse(source.extracted_at ?? "");
        if (!old) {
          const listing = listed.get(String(source.external_job_id));
          const decision = policy.decide(
            // A list without dates (BambooHR): the index keeps the date the
            // job's page gave, so an old job is not taken for a new one.
            source.source_published_at || !listing?.source_published_at
              ? source
              : {
                  ...source,
                  source_published_at:
                    listing.source_published_at.toISOString(),
                },
            board.company_name,
            importTime,
            {
              baseline: baseline || listing?.is_baseline === true,
              firstSeenAt: listing?.first_seen_at,
              maxAgeDays: context.maxNewJobAgeDays,
            },
          );
          if (decision !== "admit") {
            counts.excluded_records++;
            if (decision === "review") counts.role_review_exclusions++;
            continue;
          }
        }
        if (
          old &&
          (observed < +old.last_source_observed_at ||
            (source.source_updated_at &&
              old.source_updated_at &&
              Date.parse(source.source_updated_at) < +old.source_updated_at))
        ) {
          counts.skipped_jobs++;
          continue;
        }
        const accepted = mergeSource(
            old
              ? {
                  ...old.accepted_input,
                  source_updated_at:
                    old.source_updated_at?.toISOString() ??
                    old.accepted_input?.source_updated_at,
                }
              : undefined,
            source,
          ),
          // Job Intelligence is the only source of a job's role.
          job = applyIntelligenceRole(
            normalizer.normalizeJob(accepted),
            policy.role(accepted, board.company_name),
          );
        // A new job is stored only when it is remote, or in the US or India,
        // or its place cannot be read (server/jobs/place-filter.ts).
        if (!old && placeDecision(job) === "skip") {
          counts.excluded_records++;
          if (source.external_job_id) placeSkipped.push(source.external_job_id);
          continue;
        }
        try {
          validateJobForStorage(
            job,
            accepted,
            context.board.company_id,
            context.board.id,
            context.board.provider,
          );
        } catch (error) {
          if (error instanceof IngestionError) {
            counts.skipped_jobs++;
            continue;
          }
          throw error;
        }
        const hash = hashes(accepted, job);
        hash.source_content_hash = unchangedSourceHash(
          { hash: old?.source_content_hash, input: old?.accepted_input },
          hash.source_content_hash,
        );
        if (!old) counts.new_jobs++;
        else if (old.source_content_hash !== hash.source_content_hash)
          counts.updated_jobs++;
        else if (
          old.normalized_content_hash !== hash.normalized_content_hash ||
          old.normalization_version !== job.normalization_version
        )
          counts.normalization_only_updates++;
        else counts.unchanged_jobs++;
        prepared.push({
          source: accepted,
          job,
          id: old?.id ?? randomUUID(),
          old,
          hash,
        });
      }
      // Remembered, so later scans do not open these pages again.
      if (context.sync && placeSkipped.length)
        await client.query(
          "update public.job_listings set place_skipped=true where board_id=$1 and external_job_id=any($2::text[])",
          [context.board.id, placeSkipped],
        );
      if (prepared.length) {
        const rows = prepared.map((row) => ({
          ...row.job,
          ...removedColumns,
          ...row.hash,
          id: row.id,
          last_ingestion_run_id: context.id,
          last_source_observed_at: row.source.extracted_at,
        }));
        const updatedFields = sourceColumns
          .filter((field) => !identity.has(field))
          .map((field) =>
            field === "source_updated_at"
              ? `${field}=coalesce(excluded.${field},jobs.${field})`
              : normalizationMetadata.has(field)
                ? `${field}=excluded.${field}`
                : `${field}=case when ${sourceOnly.has(field) ? changed : normalized} then excluded.${field} else jobs.${field} end`,
          );
        const saved = await client.query(
          `insert into public.jobs(id,${sourceColumns.join(",")},first_seen_at,last_seen_at,last_source_observed_at) select x.id,${sourceColumns.map((field) => "x." + field).join(",")},statement_timestamp(),statement_timestamp(),x.last_source_observed_at from jsonb_populate_recordset(null::public.jobs,$1::jsonb) x on conflict(board_id,external_job_id) do update set ${updatedFields.join(",")},last_seen_at=greatest(jobs.last_seen_at,excluded.last_source_observed_at),last_source_observed_at=greatest(jobs.last_source_observed_at,excluded.last_source_observed_at),last_content_change_at=case when ${changed} then clock_timestamp() else jobs.last_content_change_at end,source_status='active',closed_at=null,last_ingestion_run_id=excluded.last_ingestion_run_id returning id,external_job_id`,
          [JSON.stringify(rows)],
        );
        const actual = new Map(
          saved.rows.map((row) => [row.external_job_id, row.id]),
        );
        for (const row of prepared)
          row.id = actual.get(row.job.external_job_id)!;
        if (context.sync)
          await client.query(
            "update public.jobs set created_sync_run_id=$2 where id=any($1::uuid[])",
            [
              prepared.filter((row) => !row.old).map((row) => row.id),
              context.sync.id,
            ],
          );
        await saveSourceRelationships(client, prepared);
        // One role per job from the editable title rules; customers filter on it.
        await saveRoleTags(
          client,
          prepared.map((row) => ({
            job_id: row.id,
            title: row.job.title_original,
            description: row.job.description_text,
          })),
          policy.roleRules,
        );
        // Same company + title + places as an older open job: link it to that
        // job instead of showing it twice (no data is deleted).
        await linkExactDuplicates(
          client,
          prepared.map((row) => row.id),
          context.sync ? "sync_dedupe" : "admin",
        );
        if (context.sync) {
          const outcomes = prepared.map((row) => ({
            external_job_id: row.job.external_job_id,
            outcome: !row.old
              ? "new"
              : row.old.source_content_hash !== row.hash.source_content_hash
                ? "updated"
                : row.old.normalized_content_hash !==
                      row.hash.normalized_content_hash ||
                    row.old.normalization_version !==
                      row.job.normalization_version
                  ? "normalization"
                  : "unchanged",
          }));
          await client.query(
            "insert into public.sync_job_results(run_id,external_job_id,outcome) select $1,x.external_job_id,x.outcome from jsonb_to_recordset($2) x(external_job_id text,outcome text) on conflict(run_id,external_job_id) do update set outcome=case when sync_job_results.outcome='new' then 'new' when sync_job_results.outcome='updated' then 'updated' when sync_job_results.outcome='normalization' and excluded.outcome='unchanged' then 'normalization' else excluded.outcome end",
            [context.sync.id, JSON.stringify(outcomes)],
          );
          const reopened = prepared
            .filter((row) => row.old?.source_status === "closed")
            .map((row) => row.id);
          if (reopened.length) {
            await client.query(
              "update public.jobs set last_reopened_at=clock_timestamp(),reopen_count=reopen_count+1,closure_reason=null where id=any($1::uuid[])",
              [reopened],
            );
            await client.query(
              "insert into public.job_activity_logs(job_id,actor_type,action,sync_run_id,worker_id) select id,'system','sync.reopened',$2,(select worker_id from public.sync_runs where id=$2) from public.jobs where id=any($1::uuid[])",
              [reopened, context.sync.id],
            );
            await client.query(
              "update public.sync_runs set reopened_jobs=reopened_jobs+$2 where id=$1",
              [context.sync.id, reopened.length],
            );
          }
        }
        const changedRows = prepared.filter(
          (row) =>
            !row.old ||
            row.old.source_content_hash !== row.hash.source_content_hash ||
            row.old.normalized_content_hash !==
              row.hash.normalized_content_hash,
        );
        if (changedRows.length)
          counts.potential_duplicate_candidates =
            await detectDuplicateCandidates(
              client,
              changedRows.map((row) => row.id),
            );
        await refreshEffectiveJobs(
          client,
          prepared.map((row) => row.id),
        );
      }
      await progress(
        client,
        context,
        counts,
        sources.length - counts.excluded_records,
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  async function ingestJobs(
    context: RunContext,
    sources: NormalizationInput[],
    normalizer: Normalizer,
    reauthorize: () => Promise<void> = async () => {},
  ): Promise<void> {
    const seen = new Set<string | null | undefined>(),
      unique = sources.filter((source) => {
        if (seen.has(source.external_job_id)) return false;
        seen.add(source.external_job_id);
        return true;
      }),
      duplicates = sources.length - unique.length;
    if (duplicates) {
      const result = await pool.query(
        "update public.job_ingestion_runs set skipped_jobs=skipped_jobs+$3,duplicate_source_records=duplicate_source_records+$3 where id=$1 and lease_token=$2 and status='running' and lease_expires_at>clock_timestamp() returning id",
        [context.id, context.token, duplicates],
      );
      if (!result.rowCount)
        throw new IngestionError(
          409,
          "LEASE_LOST",
          "The ingestion lease expired.",
        );
    }
    const policy = await loadAdmissionPolicy(pool);
    for (let offset = 0; offset < unique.length; offset += 100) {
      await reauthorize();
      await safe(
        context,
        unique.slice(offset, offset + 100),
        normalizer,
        policy,
      );
    }
  }
  async function safe(
    context: RunContext,
    sources: NormalizationInput[],
    normalizer: Normalizer,
    policy: AdmissionPolicy,
  ): Promise<void> {
    try {
      await ingestChunk(context, sources, normalizer, policy);
    } catch (error) {
      if (error instanceof IngestionError) throw error;
      const code = (error as { code?: string }).code;
      if (
        !code ||
        ![
          "23514",
          "23503",
          "23505",
          "22001",
          "22003",
          "22P05",
          "22021",
          "P0001",
        ].includes(code)
      )
        throw error;
      if (sources.length > 1) {
        const middle = Math.floor(sources.length / 2);
        await safe(context, sources.slice(0, middle), normalizer, policy);
        await safe(context, sources.slice(middle), normalizer, policy);
      } else {
        const client = await pool.connect();
        try {
          await client.query("begin");
          await progress(client, context, { ...zero(), failed_jobs: 1 }, 1);
          await client.query("commit");
        } catch (failure) {
          await client.query("rollback");
          throw failure;
        } finally {
          client.release();
        }
      }
    }
  }
  return { ingestJobs, ingestChunk };
}
