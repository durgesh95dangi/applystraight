import { randomUUID } from "node:crypto";
import { loadRoleRules, saveRoleTags } from "../roles/repository.ts";
import type { Pool, PoolClient } from "pg";
import type {
  NormalizationInput,
  NormalizedJob,
  RuleSnapshot,
} from "../../src/shared/normalization.ts";
import type { OverrideField } from "../../src/shared/job-management.ts";
import { Normalizer } from "../normalization/engine.ts";
import { createNormalizationRepository } from "../normalization/repository.ts";
import { hashes, digest } from "./content.ts";
import {
  removedColumns,
  saveSourceRelationships,
  sourceColumns,
  detectDuplicateCandidates,
} from "./repository.ts";
import {
  loadJobSources,
  normalizedSource,
  refreshEffectiveJobs,
  validateJobForPublication,
  type JobRow,
} from "./effective.ts";
import {
  fail,
  object,
  allow,
  text,
  reason,
  manualInput,
  validateSelections,
} from "./management-validation.ts";
import { uuid } from "./queries.ts";
export function managementVersion(value: unknown) {
  if (!Number.isSafeInteger(value) || Number(value) < 1)
    fail("Reload the job before saving.", "INVALID_VERSION");
  return Number(value);
}
export async function jobActivity(
  client: PoolClient,
  id: string,
  actor: string,
  action: string,
  previous: Record<string, unknown>,
  next: Record<string, unknown>,
  why?: string,
) {
  const summary = (data: Record<string, unknown>) =>
    Object.fromEntries(
      Object.entries(data).map(([key, value]) => [
        key,
        /description|notes|payload|manual_input/i.test(key) ||
        JSON.stringify(value ?? null).length > 1500
          ? {
              hash: digest(value),
              length: JSON.stringify(value ?? null).length,
            }
          : value,
      ]),
    );
  await client.query(
    "insert into public.job_activity_logs(job_id,actor_id,action,changed_fields,previous_values,new_values,reason) values($1,$2,$3,$4,$5,$6,$7)",
    [
      id,
      actor,
      action,
      [...new Set([...Object.keys(previous), ...Object.keys(next)])],
      JSON.stringify(summary(previous)),
      JSON.stringify(summary(next)),
      why ?? null,
    ],
  );
}
export function createJobManagement(pool: Pool) {
  const configuration = createNormalizationRepository(pool);
  async function transaction<T>(
    actor: string,
    operation: (client: PoolClient, snapshot: RuleSnapshot) => Promise<T>,
  ) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("set local statement_timeout='15s'");
      await client.query("set local lock_timeout='5s'");
      await client.query("select pg_advisory_xact_lock_shared(681430118)");
      await client.query(
        "select set_config('directapply.actor_id',$1,true),set_config('directapply.job_operation','admin',true)",
        [actor],
      );
      const snapshot = (
        await client.query(
          "select configuration_snapshot from public.normalization_rule_versions order by version desc limit 1",
        )
      ).rows[0].configuration_snapshot as RuleSnapshot;
      const result = await operation(client, snapshot);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  async function locked(client: PoolClient, id: string, version: unknown) {
    if (!uuid(id)) fail("Invalid job ID.", "INVALID_ID");
    const row = (
      await client.query(
        "select j.*,c.status company_status from public.jobs j join public.companies c on c.id=j.company_id where j.id=$1 for update of j for share of c",
        [id],
      )
    ).rows[0];
    if (!row) fail("Job not found.", "NOT_FOUND", 404);
    if (row.admin_version !== managementVersion(version))
      fail(
        "This job changed. Reload before applying your correction.",
        "STALE_VERSION",
        409,
      );
    return row as JobRow;
  }
  async function saveNormalized(
    client: PoolClient,
    id: string,
    input: NormalizationInput,
    job: NormalizedJob,
    old?: JobRow,
    sameSource = false,
  ) {
    const hash = hashes(input, job);
    // Re-reading the stored source is never a source change.
    if (sameSource && old) hash.source_content_hash = old.source_content_hash;
    const values = {
      ...job,
      ...removedColumns,
      ...hash,
      id,
      last_ingestion_run_id: old?.last_ingestion_run_id ?? null,
    };
    const cols = sourceColumns.filter((key) => key !== "last_ingestion_run_id");
    if (old)
      await client.query(
        `update public.jobs j set ${cols
          .filter(
            (key) =>
              ![
                "company_id",
                "board_id",
                "source_provider",
                "external_job_id",
              ].includes(key),
          )
          .map((key) => `${key}=x.${key}`)
          .join(
            ",",
          )},last_content_change_at=case when j.source_content_hash is distinct from x.source_content_hash then clock_timestamp() else j.last_content_change_at end from jsonb_populate_record(null::public.jobs,$1::jsonb) x where j.id=x.id`,
        [JSON.stringify(values)],
      );
    else
      await client.query(
        `insert into public.jobs(id,${cols},first_seen_at,last_seen_at,last_source_observed_at) select id,${cols},statement_timestamp(),statement_timestamp(),statement_timestamp() from jsonb_populate_record(null::public.jobs,$1::jsonb)`,
        [JSON.stringify(values)],
      );
    await saveSourceRelationships(client, [
      { id, source: input, job, hash, old },
    ]);
    // Manual jobs get their role tag right away, like scraped ones.
    await saveRoleTags(
      client,
      [
        {
          job_id: id,
          title: job.title_original,
          description: job.description_text,
        },
      ],
      await loadRoleRules(client),
    );
  }
  async function replaceOverrides(
    client: PoolClient,
    id: string,
    actor: string,
    selections: Partial<Record<OverrideField, unknown>>,
    why: string,
    source: ReturnType<typeof normalizedSource>,
    replaceAll = false,
  ) {
    const active = (
      await client.query(
        "select * from public.job_overrides where job_id=$1 and is_active order by field_name",
        [id],
      )
    ).rows;
    const keys = replaceAll
      ? [
          ...new Set([
            ...active.map((o) => o.field_name),
            ...Object.keys(selections),
          ]),
        ]
      : Object.keys(selections);
    for (const field of keys) {
      const previous = active.find((o) => o.field_name === field);
      if (previous)
        await client.query(
          "update public.job_overrides set is_active=false,removed_at=clock_timestamp(),updated_at=clock_timestamp(),updated_by=$2 where id=$1",
          [previous.id, actor],
        );
      if (Object.hasOwn(selections, field)) {
        const value = selections[field as OverrideField];
        await client.query(
          "insert into public.job_overrides(job_id,field_name,override_value,source_value_at_creation,reason,created_by,updated_by) values($1,$2,$3,$4,$5,$6,$6)",
          [
            id,
            field,
            JSON.stringify(value ?? null),
            JSON.stringify(source[field as OverrideField] ?? null),
            why,
            actor,
          ],
        );
        await jobActivity(
          client,
          id,
          actor,
          previous ? "override.updated" : "override.created",
          {
            [field]: previous?.override_value ?? source[field as OverrideField],
          },
          { [field]: value },
          why,
        );
      } else if (previous)
        await jobActivity(
          client,
          id,
          actor,
          "override.removed",
          { [field]: previous.override_value },
          { [field]: source[field as OverrideField] },
          why,
        );
    }
  }
  async function potentialMatches(
    client: PoolClient,
    company: string,
    job: NormalizedJob,
    exclude?: string,
  ) {
    return (
      await client.query(
        `select j.id,e.title_normalized,j.source_provider,j.apply_url,j.requisition_id from public.jobs j join public.job_effective_values e on e.job_id=j.id where j.company_id=$1 and ($2::uuid is null or j.id<>$2) and ((j.apply_url is not null and j.apply_url=$3) or (j.source_job_url is not null and j.source_job_url=$4) or (j.requisition_id is not null and j.requisition_id=$5) or (lower(j.title_normalized)=lower($6) and j.locations_hash=$7 and j.description_text is not null and j.description_text=$8)) order by j.id limit 20`,
        [
          company,
          exclude ?? null,
          job.apply_url,
          job.source_job_url,
          job.requisition_id,
          job.title_normalized,
          digest(job.locations),
          job.description_text,
        ],
      )
    ).rows;
  }
  async function manual(actor: string, raw: unknown, id?: string) {
    const body = object(raw);
    allow(body, [
      "company_id",
      "input",
      "selections",
      "internal_notes",
      "manual_source_reference",
      "source_status",
      "visibility_status",
      "duplicate_reason",
      "expected_version",
    ]);
    return transaction(actor, async (client, snapshot) => {
      const previous = id
        ? await locked(client, id, body.expected_version)
        : undefined;
      if (previous && previous.source_provider !== "manual")
        fail(
          "Use administrator overrides to correct an imported job.",
          "SOURCE_PROTECTED",
          409,
        );
      const company = previous?.company_id ?? text(body.company_id, 36, true)!;
      if (!uuid(company)) fail("Select an existing company.");
      await client.query(
        "select pg_advisory_xact_lock(681430123,hashtext($1))",
        [company],
      );
      if (
        previous &&
        body.company_id !== undefined &&
        body.company_id !== company
      )
        fail("The original company cannot be changed.", "PROTECTED_FIELDS");
      if (
        !(
          await client.query(
            "select id from public.companies where id=$1 for share",
            [company],
          )
        ).rowCount
      )
        fail("Company not found.", "NOT_FOUND", 404);
      const input = manualInput(body.input, company),
        selections = validateSelections(body.selections ?? {}, snapshot),
        engine = new Normalizer(snapshot);
      input.extracted_at =
        previous?.last_source_observed_at?.toISOString() ??
        new Date().toISOString();
      input.source_updated_at =
        previous?.source_updated_at?.toISOString() ?? null;
      const job = engine.normalizeJob(input);
      if (job.normalization_status === "invalid")
        fail("The job must have valid source identity and title.");
      const matches = await potentialMatches(client, company, job, id);
      if (matches.length && !body.duplicate_reason)
        return {
          duplicate_warning: true,
          matches,
          message:
            "Similar jobs already exist. Inspect them or provide a reason for creating a separate vacancy.",
        };
      const why = matches.length
          ? reason(body.duplicate_reason)
          : "Manual job input",
        jobId = id ?? randomUUID();
      await saveNormalized(client, jobId, input, job, previous);
      const source = normalizedSource(
        (await loadJobSources(client, [jobId]))[0],
      );
      await replaceOverrides(
        client,
        jobId,
        actor,
        selections,
        why,
        source,
        true,
      );
      const sourceStatus =
        body.source_status ?? previous?.source_status ?? "active";
      if (!["active", "closed", "unknown"].includes(String(sourceStatus)))
        fail("Choose a valid manual source status.");
      if (previous && sourceStatus !== previous.source_status)
        fail(
          "Use the dedicated close/reopen action with a reason.",
          "LIFECYCLE_ACTION_REQUIRED",
        );
      // The form no longer asks for notes or a reference: keep what is saved.
      const notes =
        body.internal_notes === undefined
          ? (previous?.internal_notes ?? "")
          : (text(body.internal_notes, 10000) ?? "");
      const visibility =
        body.visibility_status ?? previous?.visibility_status ?? "draft";
      if (!["draft", "published", "hidden"].includes(String(visibility)))
        fail("Choose a valid visibility.");
      await client.query(
        "update public.jobs set internal_notes=$2,manual_source_reference=$3,source_status=$4,closed_at=case when $4='closed' then coalesce(closed_at,clock_timestamp()) else null end,last_admin_modified_at=clock_timestamp() where id=$1",
        [
          jobId,
          notes,
          body.manual_source_reference === undefined
            ? (previous?.manual_source_reference ?? null)
            : text(body.manual_source_reference, 2048),
          sourceStatus,
        ],
      );
      await detectDuplicateCandidates(client, [jobId]);
      await refreshEffectiveJobs(client, [jobId]);
      if (visibility === "published")
        await visibilityAction(client, jobId, "publish");
      else if (visibility === "hidden")
        await visibilityAction(client, jobId, "hide");
      else if (previous?.visibility_status !== "draft")
        await visibilityAction(client, jobId, "unpublish");
      if (visibility !== (previous?.visibility_status ?? "draft"))
        await jobActivity(
          client,
          jobId,
          actor,
          visibility === "published"
            ? "publish"
            : visibility === "hidden"
              ? "hide"
              : "unpublish",
          { visibility_status: previous?.visibility_status ?? "draft" },
          { visibility_status: visibility },
          why,
        );
      await jobActivity(
        client,
        jobId,
        actor,
        id ? "manual.updated" : "manual.created",
        {
          title: previous?.title_normalized ?? null,
          internal_notes: previous?.internal_notes ?? "",
          source_status: previous?.source_status ?? null,
          visibility_status: previous?.visibility_status ?? null,
        },
        {
          title: job.title_normalized,
          internal_notes: notes,
          source_status: sourceStatus,
          visibility_status: visibility,
        },
        why,
      );
      await refreshEffectiveJobs(client, [jobId]);
      return { id: jobId };
    });
  }
  async function overrides(actor: string, id: string, raw: unknown) {
    const body = object(raw);
    allow(body, ["expected_version", "values", "reason"]);
    const why = reason(body.reason);
    return transaction(actor, async (client, snapshot) => {
      await locked(client, id, body.expected_version);
      const selections = validateSelections(body.values, snapshot);
      if (!Object.keys(selections).length)
        fail("Select at least one correction.");
      const source = normalizedSource((await loadJobSources(client, [id]))[0]);
      await replaceOverrides(client, id, actor, selections, why, source);
      await client.query(
        "update public.jobs set last_admin_modified_at=clock_timestamp() where id=$1",
        [id],
      );
      await refreshEffectiveJobs(client, [id]);
      return { id };
    });
  }
  async function overrideDecision(
    actor: string,
    id: string,
    overrideId: string,
    raw: unknown,
  ) {
    const body = object(raw);
    allow(body, ["expected_version", "action", "reason"]);
    const why = reason(body.reason);
    if (!["keep", "remove", "accept_source"].includes(String(body.action)))
      fail("Choose keep or accept source.");
    return transaction(actor, async (client) => {
      await locked(client, id, body.expected_version);
      if (!uuid(overrideId)) fail("Invalid correction ID.");
      const old = (
        await client.query(
          "select * from public.job_overrides where id=$1 and job_id=$2 and is_active for update",
          [overrideId, id],
        )
      ).rows[0];
      if (!old) fail("Active override not found.", "NOT_FOUND", 404);
      const source = normalizedSource((await loadJobSources(client, [id]))[0]);
      if (body.action === "keep")
        await replaceOverrides(
          client,
          id,
          actor,
          { [old.field_name]: old.override_value },
          why,
          source,
          false,
        );
      if (body.action !== "keep") {
        await client.query(
          "update public.job_overrides set is_active=false,removed_at=clock_timestamp(),updated_at=clock_timestamp(),updated_by=$2 where id=$1",
          [old.id, actor],
        );
        await jobActivity(
          client,
          id,
          actor,
          "override.removed",
          { [old.field_name]: old.override_value },
          { [old.field_name]: source[old.field_name as OverrideField] },
          why,
        );
      }
      await client.query(
        "update public.jobs set last_admin_modified_at=clock_timestamp() where id=$1",
        [id],
      );
      await refreshEffectiveJobs(client, [id]);
      return { id };
    });
  }
  async function visibilityAction(
    client: PoolClient,
    id: string,
    action: string,
  ) {
    if (action === "publish") {
      const row = (await loadJobSources(client, [id]))[0],
        effective = (
          await client.query(
            "select data,publication_errors from public.job_effective_values where job_id=$1",
            [id],
          )
        ).rows[0];
      const errors = [
        ...validateJobForPublication(row, effective.data),
        ...effective.publication_errors,
      ];
      if (errors.length)
        fail([...new Set(errors)].join(" "), "PUBLICATION_BLOCKED", 409);
      await client.query(
        "update public.jobs set visibility_status='published',published_at=coalesce(published_at,clock_timestamp()),hidden_at=null,last_admin_modified_at=clock_timestamp() where id=$1",
        [id],
      );
    } else if (action === "hide")
      await client.query(
        "update public.jobs set visibility_status='hidden',hidden_at=clock_timestamp(),last_admin_modified_at=clock_timestamp() where id=$1",
        [id],
      );
    else
      await client.query(
        "update public.jobs set visibility_status='draft',hidden_at=null,last_admin_modified_at=clock_timestamp() where id=$1",
        [id],
      );
  }
  async function action(actor: string, id: string, raw: unknown) {
    const body = object(raw);
    allow(body, [
      "expected_version",
      "action",
      "reason",
      "internal_notes",
      "admin_blocked",
    ]);
    const operation = String(body.action),
      allowed = [
        "publish",
        "unpublish",
        "hide",
        "restore",
        "close",
        "reopen",
        "renormalize",
        "notes",
        "block",
      ];
    if (!allowed.includes(operation)) fail("Unsupported job action.");
    return transaction(actor, async (client, snapshot) => {
      const row = await locked(client, id, body.expected_version),
        why = ["close", "reopen", "block"].includes(operation)
          ? reason(body.reason)
          : (text(body.reason, 1000) ?? undefined);
      if (["publish", "unpublish", "hide", "restore"].includes(operation)) {
        await refreshEffectiveJobs(client, [id]);
        await visibilityAction(client, id, operation);
      } else if (operation === "close" || operation === "reopen") {
        if (row.source_provider !== "manual")
          fail(
            "ATS lifecycle is source-owned. Hide the job instead.",
            "SOURCE_PROTECTED",
            409,
          );
        await client.query(
          "update public.jobs set source_status=$2,closed_at=case when $2='closed' then clock_timestamp() else null end,last_admin_modified_at=clock_timestamp() where id=$1",
          [id, operation === "close" ? "closed" : "active"],
        );
      } else if (operation === "notes")
        await client.query(
          "update public.jobs set internal_notes=$2,last_admin_modified_at=clock_timestamp() where id=$1",
          [id, text(body.internal_notes, 10000) ?? ""],
        );
      else if (operation === "block") {
        if (typeof body.admin_blocked !== "boolean")
          fail("Blocked status must be boolean.");
        await client.query(
          "update public.jobs set admin_blocked=$2,last_admin_modified_at=clock_timestamp() where id=$1",
          [id, body.admin_blocked],
        );
      } else {
        const stored = (
          await client.query(
            "select accepted_input,raw_source_data,source_metadata from directapply_auth.job_source_payloads where job_id=$1",
            [id],
          )
        ).rows[0];
        if (!stored)
          fail(
            "Stored source input is unavailable.",
            "SOURCE_UNAVAILABLE",
            409,
          );
        const input = {
          ...stored.accepted_input,
          raw_source_data: stored.raw_source_data,
          source_metadata: stored.source_metadata,
          source_updated_at: row.source_updated_at?.toISOString() ?? null,
          source_published_at: row.source_published_at?.toISOString() ?? null,
        };
        const job = new Normalizer(snapshot).normalizeJob(input);
        await saveNormalized(client, id, input, job, row, true);
        await client.query(
          "update public.jobs set last_admin_modified_at=clock_timestamp() where id=$1",
          [id],
        );
      }
      await refreshEffectiveJobs(client, [id]);
      const current = (
        await client.query(
          "select visibility_status,source_status,normalization_version,admin_blocked from public.jobs where id=$1",
          [id],
        )
      ).rows[0];
      await jobActivity(
        client,
        id,
        actor,
        operation,
        {
          visibility_status: row.visibility_status,
          source_status: row.source_status,
          normalization_version: row.normalization_version,
          admin_blocked: row.admin_blocked,
          ...(operation === "notes"
            ? { internal_notes: row.internal_notes }
            : {}),
        },
        {
          action: operation,
          ...current,
          ...(operation === "notes"
            ? { internal_notes: body.internal_notes ?? "" }
            : {}),
        },
        why,
      );
      return { id };
    });
  }
  async function reviewIssue(
    actor: string,
    id: string,
    issueId: string,
    raw: unknown,
  ) {
    const body = object(raw);
    allow(body, ["expected_version", "action", "reason"]);
    const why = reason(body.reason);
    if (!["resolve", "dismiss"].includes(String(body.action)))
      fail("Choose resolve or dismiss.");
    return transaction(actor, async (client) => {
      await locked(client, id, body.expected_version);
      await refreshEffectiveJobs(client, [id]);
      if (!uuid(issueId)) fail("Invalid review issue ID.");
      const issue = (
        await client.query(
          "select * from public.job_review_issues where id=$1 and job_id=$2 for update",
          [issueId, id],
        )
      ).rows[0];
      if (!issue) fail("Review issue not found.", "NOT_FOUND", 404);
      if (issue.severity === "blocking" && issue.status === "open")
        fail(
          "Correct the blocking information first. Review dismissal cannot bypass publication validation.",
          "BLOCKING_ISSUE",
          409,
        );
      if (issue.issue_key === "override-conflict" && issue.status === "open")
        fail(
          "Review the conflicting correction using Keep or Accept source.",
          "OVERRIDE_REVIEW_REQUIRED",
          409,
        );
      await client.query(
        "update public.job_review_issues set status=$3,reason=$4,reviewed_by=$5,reviewed_at=clock_timestamp(),updated_at=clock_timestamp() where id=$1 and job_id=$2",
        [
          issueId,
          id,
          body.action === "resolve" ? "resolved" : "dismissed",
          why,
          actor,
        ],
      );
      await client.query(
        "update public.jobs set last_admin_modified_at=clock_timestamp() where id=$1",
        [id],
      );
      await refreshEffectiveJobs(client, [id]);
      await jobActivity(
        client,
        id,
        actor,
        "review." + body.action,
        { issue: issue.issue_key, status: issue.status },
        { status: body.action === "resolve" ? "resolved" : "dismissed" },
        why,
      );
      return { id };
    });
  }
  async function normalizeManual(raw: unknown) {
    const body = object(raw);
    allow(body, ["company_id", "input"]);
    const company = text(body.company_id, 36, true)!;
    if (!uuid(company)) fail("Select a company.");
    const input = manualInput(body.input, company),
      engine = new Normalizer((await configuration.configuration()).snapshot);
    return engine.normalizeJob(input);
  }
  return {
    manual,
    overrides,
    overrideDecision,
    action,
    reviewIssue,
    normalizeManual,
    transaction,
    locked,
  };
}
