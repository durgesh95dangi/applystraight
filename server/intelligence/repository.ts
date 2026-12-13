import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { CompanyError } from "../../src/shared/companies.ts";
import { refreshEffectiveJobs } from "../jobs/effective.ts";
import {
  intelligenceKinds,
  intelligenceTables,
  intelligenceFields,
  type IntelligenceKind,
  type IntelligenceConfig,
  type IntelligenceRow,
  type ClassificationInput,
  type ClassificationResult,
} from "../../src/shared/intelligence.ts";
import {
  classify,
  fingerprint,
  normalizedText,
  normalizeTitle,
  validateConditions,
} from "./engine.ts";
type Queryable = Pick<PoolClient, "query">;
export function invalid(message: string, status = 400): never {
  throw new CompanyError(status, "INTELLIGENCE_INPUT", message);
}
export function pageNumber(value: unknown) {
  const page = value == null ? 1 : Number(value);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000)
    invalid("Choose a valid page between 1 and 100000.");
  return page;
}
export async function loadConfiguration(
  db: Queryable,
): Promise<IntelligenceConfig> {
  if ("totalCount" in db) {
    const client = await (db as Pool).connect();
    try {
      await client.query("begin isolation level repeatable read read only");
      const config = await loadConfiguration(client);
      await client.query("commit");
      return config;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  const settings = (
    await db.query("select * from public.classification_settings where id")
  ).rows[0];
  const config = {
    version: settings.version,
    settings: settings.configuration,
  } as IntelligenceConfig;
  for (const kind of intelligenceKinds)
    config[kind] = (
      await db.query(
        `select * from public.${intelligenceTables[kind]} order by id`,
      )
    ).rows;
  return config;
}
export async function intelligenceAudit(
  db: Queryable,
  actor: string | null,
  event: string,
  entity: string | null,
  details: unknown = {},
  jobId: string | null = null,
) {
  await db.query(
    "insert into public.classification_logs(actor_id,event,entity_id,details,job_id) values($1,$2,$3,$4,$5)",
    [actor, event, entity, JSON.stringify(details), jobId],
  );
}
export async function bumpVersion(
  db: Queryable,
  actor: string,
  matchingOnly = false,
) {
  await db.query(
    `update public.classification_settings set ${matchingOnly ? "matching_version=matching_version+1" : "version=version+1"},updated_at=clock_timestamp() where id`,
  );
  if (matchingOnly) return;
  // Keep the Step 7 normalizer on the same stable category/role records.
  const current = (
    await db.query(
      "select configuration_snapshot from public.normalization_rule_versions order by version desc limit 1",
    )
  ).rows[0].configuration_snapshot;
  const version = current.version + 1;
  const categories = (
    await db.query(
      "select id,name,slug,description,is_enabled from public.job_categories order by id",
    )
  ).rows;
  const roles = (
    await db.query(
      "select id,name,slug,category_id,role_family,description,is_enabled from public.job_roles order by id",
    )
  ).rows;
  if (
    (
      await db.query(
        "select $1::jsonb=$2::jsonb and $3::jsonb=$4::jsonb same",
        [
          JSON.stringify(categories),
          JSON.stringify(current.categories),
          JSON.stringify(roles),
          JSON.stringify(current.roles),
        ],
      )
    ).rows[0].same
  )
    return;
  await db.query(
    "insert into public.normalization_rule_versions(version,configuration_snapshot,created_by) values($1,$2,$3)",
    [
      version,
      JSON.stringify({ ...current, version, categories, roles }),
      actor,
    ],
  );
}
export async function transaction<T>(
  pool: Pool,
  actor: string,
  run: (db: PoolClient) => Promise<T>,
  version?: unknown,
): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("set local statement_timeout='30s'");
    await db.query("select pg_advisory_xact_lock(681430118)");
    await db.query("select set_config('directapply.actor_id',$1,true)", [
      actor,
    ]);
    // Recheck privilege under a row lock before dependent writes.
    const user = (
      await db.query(
        'select role,"emailVerified",banned,"banExpires" from directapply_auth."user" where id=$1 for share',
        [actor],
      )
    ).rows[0];
    if (
      !user ||
      user.role !== "admin" ||
      !user.emailVerified ||
      (user.banned &&
        (!user.banExpires || new Date(user.banExpires) > new Date()))
    )
      invalid("Administrator access required.", 403);
    if (
      version !== undefined &&
      (
        await db.query(
          "select version from public.classification_settings where id",
        )
      ).rows[0].version !== version
    )
      invalid(
        "Configuration changed. Reload the workspace before saving.",
        409,
      );
    const result = await run(db);
    await db.query("commit");
    return result;
  } catch (error) {
    await db.query("rollback");
    const code = (error as { code?: string }).code;
    if (code === "23505")
      invalid("This identity or association already exists.", 409);
    if (code === "23503")
      invalid(
        "Choose existing dependencies. Referenced records cannot be deleted.",
        409,
      );
    if (code === "23514")
      invalid("A database validation constraint rejected this configuration.");
    throw error;
  } finally {
    db.release();
  }
}
function number(value: unknown, min: number, max: number, label: string) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < min ||
    value > max
  )
    invalid(`${label} must be between ${min} and ${max}.`);
  return value;
}
export function validatedData(
  kind: IntelligenceKind,
  body: Record<string, unknown>,
  existing?: IntelligenceRow,
): Record<string, unknown> {
  const allowed = intelligenceFields[kind].map((f) => f.name);
  if (
    Object.keys(body).some(
      (k) => ![...allowed, "id", "expected_version"].includes(k),
    )
  )
    invalid("Remove unsupported or immutable fields.");
  const data: Record<string, unknown> = {};
  for (const field of intelligenceFields[kind]) {
    let value = body[field.name] ?? existing?.[field.name];
    if (value === undefined || value === null || value === "") {
      if (field.required) invalid(`Enter ${field.name.replaceAll("_", " ")}.`);
      if (value === undefined) continue;
    }
    if (field.type === "boolean") {
      if (typeof value !== "boolean")
        invalid(`${field.name} must be true or false.`);
    } else if (field.type === "number") {
      number(
        value,
        0,
        field.name === "display_order"
          ? 100000
          : field.name === "priority"
            ? 10000
            : 100,
        field.name,
      );
      if (!Number.isInteger(value))
        invalid("Use whole numbers for weights and priority.");
    } else if (field.type === "json") {
      if (
        value === null ||
        typeof value !== "object" ||
        JSON.stringify(value).length > 16000
      )
        invalid("Use a bounded JSON object or array.");
    } else {
      if (
        value !== null &&
        (typeof value !== "string" ||
          value.length >
            (field.type === "textarea"
              ? 2000
              : field.name === "context"
                ? 1000
                : 200) ||
          /\u0000/.test(value))
      )
        invalid(`Invalid ${field.name}.`);
      if (typeof value === "string") value = value.trim();
      if (
        field.required &&
        (!value || (typeof value === "string" && !value.trim()))
      )
        invalid(`Enter ${field.name.replaceAll("_", " ")}.`);
    }
    if (field.options && !field.options.includes(String(value)))
      invalid(`Choose a supported ${field.name}.`);
    if (
      field.name === "slug" &&
      !/^[a-z0-9][a-z0-9-]{0,79}$/.test(String(value))
    )
      invalid("Use a unique lowercase slug up to 80 characters.");
    data[field.name] = value;
  }
  if (kind === "aliases")
    data.normalized_title = normalizeTitle(String(data.title)).title;
  if (kind === "skill_aliases")
    data.normalized_name = normalizedText(String(data.name));
  if (kind === "roles") {
    const settings = (data.settings ?? {}) as Record<string, unknown>;
    if (
      Object.keys(settings).some(
        (k) =>
          ![
            "related_threshold",
            "title_weight",
            "skill_weight",
            "assign_threshold",
            "review_threshold",
          ].includes(k),
      )
    )
      invalid("Unsupported role classification setting.");
    Object.entries(settings).forEach(([key, value]) =>
      number(value, 0, 100, key),
    );
    if (
      "title_weight" in settings !== "skill_weight" in settings ||
      ("title_weight" in settings &&
        Number(settings.title_weight) + Number(settings.skill_weight) !== 100)
    )
      invalid("Title and skill weights must sum to 100.");
  }
  if (kind === "role_skills" && data.mandatory && data.indicator === "negative")
    invalid(
      "Negative indicators cannot be mandatory. Use an explicit exclusion rule.",
    );
  if (kind === "rules") {
    try {
      validateConditions(data.conditions);
    } catch (error) {
      invalid((error as Error).message);
    }
    if (
      !Array.isArray(data.actions) ||
      !data.actions.length ||
      data.actions.length > 10
    )
      invalid("Supply one to ten actions.");
    for (const action of data.actions as Record<string, unknown>[]) {
      if (
        !action ||
        !["assign", "increase", "reduce", "exclude", "review"].includes(
          String(action.type),
        ) ||
        Object.keys(action).some((k) => !["type", "value"].includes(k))
      )
        invalid("Choose supported rule actions.");
      if (["increase", "reduce"].includes(String(action.type)))
        number(action.value, 0, 100, "Score adjustment");
    }
  }
  return data;
}
export async function writeRecord(
  db: PoolClient,
  kind: IntelligenceKind,
  body: Record<string, unknown>,
  actor: string,
  id?: string,
) {
  const table = intelligenceTables[kind];
  const existing = id
    ? (
        await db.query(`select * from public.${table} where id=$1 for update`, [
          id,
        ])
      ).rows[0]
    : undefined;
  if (id && !existing) invalid("Record not found.", 404);
  if (
    !id &&
    Number(
      (await db.query(`select count(*) n from public.${table}`)).rows[0].n,
    ) >= 10000
  )
    invalid("This collection has reached its 10,000-record limit.", 413);
  const key = id ?? String(body.id ?? randomUUID());
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key))
    invalid("Invalid stable identifier.");
  const data = validatedData(kind, body, existing);
  if (
    kind === "categories" &&
    key === "unclassified" &&
    data.is_enabled === false
  )
    invalid("The fallback Unclassified category must remain active.");
  if (kind === "roles") {
    if (
      existing &&
      data.category_id !== existing.category_id &&
      (
        await db.query(
          "select 1 from public.jobs where normalized_role_id=$1 limit 1",
          [key],
        )
      ).rowCount
    )
      invalid(
        "Stored jobs reference this role/category pair. Create a destination role and merge instead.",
        409,
      );
    const family = (
      await db.query("select * from public.role_families where id=$1", [
        data.family_id,
      ])
    ).rows[0];
    if (!family || family.category_id !== data.category_id)
      invalid("The role family must belong to the selected category.");
    data.role_family = family.name;
  }
  if (
    kind === "families" &&
    existing &&
    data.category_id !== existing.category_id &&
    (
      await db.query(
        "select 1 from public.job_roles where family_id=$1 limit 1",
        [key],
      )
    ).rowCount
  )
    invalid("Reassign dependent roles before moving a family.");
  if (kind === "families" && existing && data.name !== existing.name)
    await db.query(
      "update public.job_roles set role_family=$2 where family_id=$1",
      [key, data.name],
    );
  if (kind === "rules") {
    data.version = (existing?.version ?? 0) + 1;
    const skillIds = new Set<string>();
    const collect = (node: Record<string, unknown>) => {
      const children = node.all ?? node.any;
      if (Array.isArray(children)) {
        children.forEach((child) => collect(child as Record<string, unknown>));
        return;
      }
      if (node.field === "skills")
        for (const value of Array.isArray(node.value)
          ? node.value
          : [node.value])
          skillIds.add(String(value));
    };
    collect(data.conditions as Record<string, unknown>);
    if (
      skillIds.size &&
      (
        await db.query(
          "select id from public.skills where id=any($1::text[]) and is_enabled",
          [[...skillIds]],
        )
      ).rowCount !== skillIds.size
    )
      invalid("Skill conditions must reference active library skill IDs.");
  }
  if (kind === "relationships" && data.role_id === data.related_role_id)
    invalid("A role cannot relate to itself.");
  const columns = Object.keys(data),
    values = columns.map((k) =>
      ["settings", "conditions", "actions"].includes(k)
        ? JSON.stringify(data[k])
        : data[k],
    );
  let row;
  if (id)
    row = (
      await db.query(
        `update public.${table} set ${columns.map((k, i) => `${k}=$${i + 1}`).join(",")} where id=$${columns.length + 1} returning *`,
        [...values, id],
      )
    ).rows[0];
  else
    row = (
      await db.query(
        `insert into public.${table}(${[...columns, "id", "created_by"].join(",")}) values(${[...values, key, actor].map((_, i) => "$" + (i + 1)).join(",")}) returning *`,
        [...values, key, actor],
      )
    ).rows[0];
  await intelligenceAudit(
    db,
    actor,
    `${kind}.${id ? "updated" : "created"}`,
    key,
    { record: row },
  );
  return row;
}
export function createIntelligenceRepository(pool: Pool) {
  async function configuration() {
    return loadConfiguration(pool);
  }
  async function write(
    kind: IntelligenceKind,
    body: Record<string, unknown>,
    actor: string,
    id?: string,
  ) {
    if (!Number.isInteger(body.expected_version))
      invalid("Reload and supply the current configuration version.");
    return transaction(
      pool,
      actor,
      async (db) => {
        const row = await writeRecord(db, kind, body, actor, id);
        await bumpVersion(db, actor, kind === "relationships");
        return row;
      },
      body.expected_version,
    );
  }
  async function list(kind: IntelligenceKind, params: URLSearchParams) {
    const page = pageNumber(params.get("page")),
      limit = 25,
      query = (params.get("q") ?? "").slice(0, 160),
      enabled = params.get("status"),
      parent = params.get("parent");
    const table = intelligenceTables[kind],
      search = ["aliases"].includes(kind)
        ? "title"
        : ["role_skills", "relationships"].includes(kind)
          ? "role_id"
          : "name";
    const parentCol =
      kind === "families" || kind === "roles" || kind === "skills"
        ? "category_id"
        : kind === "skill_aliases"
          ? "skill_id"
          : "role_id";
    let where = `where ($1='' or strpos(lower(t.${search}),lower($1))>0) and ($2::boolean is null or t.is_enabled=$2) ${parent ? `and t.${parentCol}=$3` : ""}`;
    const values: unknown[] = [
      query,
      enabled === "active" ? true : enabled === "inactive" ? false : null,
      ...(parent ? [parent] : []),
    ];
    if (kind === "roles" && params.get("family")) {
      values.push(params.get("family"));
      where += ` and t.family_id=$${values.length}`;
    }
    const total = Number(
      (
        await pool.query(
          `select count(*) n from public.${table} t ${where}`,
          values,
        )
      ).rows[0].n,
    );
    const countColumns =
      kind === "roles"
        ? `,(select count(*)::int from public.role_aliases where role_id=t.id) alias_count,(select count(*)::int from public.role_relationships where role_id=t.id) related_count,(select count(*)::int from public.role_skills where role_id=t.id) skill_count,(select count(*)::int from public.job_role_mappings m join public.jobs j on j.id=m.job_id where m.role_id=t.id and j.source_status='active') active_jobs,(select count(*)::int from public.job_role_mappings m join public.job_classifications c on c.job_id=m.job_id where m.role_id=t.id and c.status='review') review_count,(select count(*)::int from public.job_effective_values e join public.jobs j on j.id=e.job_id where e.normalized_role_id=t.id and j.first_seen_at>=now()-interval '24 hours' and j.first_seen_at<=now()) jobs_24h,(select count(*)::int from public.job_effective_values e where e.normalized_role_id=t.id) jobs_total`
        : kind === "skills"
          ? `,(select count(*)::int from public.role_skills where skill_id=t.id) role_count,(select count(*)::int from public.job_skills where skill_id=t.id) job_count`
          : kind === "categories"
            ? `,(select count(*)::int from public.job_roles where category_id=t.id) role_count,(select count(distinct m.job_id)::int from public.job_role_mappings m join public.job_roles r on r.id=m.role_id join public.jobs j on j.id=m.job_id where r.category_id=t.id and j.source_status='active') active_jobs`
            : kind === "families"
              ? `,(select count(*)::int from public.job_roles where family_id=t.id) role_count`
              : "";
    const sort =
      params.get("sort") === "updated"
        ? "t.updated_at desc,t.id"
        : params.get("sort") === "jobs" && kind === "roles"
          ? "jobs_total desc,jobs_24h desc,t.name,t.id"
          : kind === "categories"
            ? "t.display_order,t.name,t.id"
            : `t.${search},t.id`;
    const rows = (
      await pool.query(
        `select t.* ${countColumns} from public.${table} t ${where} order by ${sort} limit ${limit} offset $${values.length + 1}`,
        [...values, (page - 1) * limit],
      )
    ).rows;
    return { rows, total, page, page_size: limit };
  }
  async function detail(kind: IntelligenceKind, id: string) {
    const row = (
      await pool.query(
        `select * from public.${intelligenceTables[kind]} where id=$1`,
        [id],
      )
    ).rows[0];
    if (!row) invalid("Record not found.", 404);
    const history = (
      await pool.query(
        "select * from public.classification_logs where entity_id=$1 or details->'record'->>'role_id'=$1 or details->'record'->>'skill_id'=$1 order by created_at desc limit 50",
        [id],
      )
    ).rows;
    const jobs =
      kind === "roles"
        ? (
            await pool.query(
              "select j.id,j.title_original,c.name company_name,m.score,m.is_primary from public.job_role_mappings m join public.jobs j on j.id=m.job_id join public.companies c on c.id=j.company_id where m.role_id=$1 order by j.first_seen_at desc limit 50",
              [id],
            )
          ).rows
        : kind === "skills"
          ? (
              await pool.query(
                "select j.id,j.title_original,c.name company_name from public.job_skills s join public.jobs j on j.id=s.job_id join public.companies c on c.id=j.company_id where s.skill_id=$1 order by j.first_seen_at desc limit 50",
                [id],
              )
            ).rows
          : [];
    return { row, history, jobs };
  }
  async function remove(
    kind: IntelligenceKind,
    id: string,
    actor: string,
    version: unknown,
  ) {
    if (
      ![
        "categories",
        "families",
        "aliases",
        "relationships",
        "skill_aliases",
        "role_skills",
        "rules",
      ].includes(kind)
    )
      invalid("Deactivate or merge this record to preserve its history.");
    if (id === "unclassified")
      invalid("The fallback category must be retained.");
    if (!Number.isInteger(version))
      invalid("Supply the current configuration version.");
    return transaction(
      pool,
      actor,
      async (db) => {
        const row = (
          await db.query(
            `delete from public.${intelligenceTables[kind]} where id=$1 returning *`,
            [id],
          )
        ).rows[0];
        if (!row) invalid("Record not found.", 404);
        await bumpVersion(db, actor, kind === "relationships");
        await intelligenceAudit(db, actor, kind + ".deleted", id, {
          record: row,
        });
        return { deleted: id };
      },
      version,
    );
  }
  async function overview() {
    const metrics = (
      await pool.query(
        `select (select count(*)::int from public.job_roles where is_enabled) roles,(select count(*)::int from public.skills where is_enabled) skills,count(*)::int active_jobs,count(*) filter(where cl.status in ('classified','manual') and exists(select 1 from public.job_role_mappings m where m.job_id=j.id))::int classified_jobs,count(*) filter(where cl.status in ('review','unclassified','error') or cl.job_id is null)::int review_jobs,count(*) filter(where t.status='failed')::int failures,count(*) filter(where t.status in ('pending','running'))::int queued from public.jobs j left join public.job_classifications cl on cl.job_id=j.id left join public.classification_tasks t on t.job_id=j.id where j.source_status='active'`,
      )
    ).rows[0];
    const recent = (
      await pool.query(
        "select l.*,j.title_original from public.classification_logs l left join public.jobs j on j.id=l.job_id order by l.created_at desc limit 30",
      )
    ).rows;
    const topRoles = (
      await pool.query(
        "select r.name,count(*)::int jobs from public.job_role_mappings m join public.job_roles r on r.id=m.role_id join public.jobs j on j.id=m.job_id where j.source_status='active' group by r.id order by jobs desc limit 10",
      )
    ).rows;
    const topSkills = (
      await pool.query(
        "select s.name,count(*)::int jobs from public.job_skills m join public.skills s on s.id=m.skill_id join public.jobs j on j.id=m.job_id where j.source_status='active' group by s.id order by jobs desc limit 10",
      )
    ).rows;
    return {
      metrics: {
        ...metrics,
        coverage: metrics.active_jobs
          ? Math.round(
              (metrics.classified_jobs * 10000) / metrics.active_jobs,
            ) / 100
          : 0,
      },
      recent,
      top_roles: topRoles,
      top_skills: topSkills,
      batches: await batches(),
    };
  }
  async function review(params: URLSearchParams) {
    const page = pageNumber(params.get("page")),
      q = (params.get("q") ?? "").slice(0, 160),
      status = params.get("status") ?? "";
    const jobId = params.get("job_id");
    if (
      jobId &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        jobId,
      )
    )
      invalid("Choose a valid job.");
    const values = [q, status, ...(jobId ? [jobId] : [])];
    const where = `where ${jobId ? "j.id=$3" : "(cl.status in ('review','unclassified','error') or cl.job_id is null or t.status='failed')"} and ($1='' or strpos(lower(j.title_original),lower($1))>0) and ($2='' or cl.status=$2 or ($2='error' and t.status='failed'))`;
    const from =
      "from public.jobs j join public.companies c on c.id=j.company_id left join public.job_classifications cl on cl.job_id=j.id left join public.classification_tasks t on t.job_id=j.id";
    const total = Number(
      (await pool.query(`select count(*) n ${from} ${where}`, values)).rows[0]
        .n,
    );
    const rows = (
      await pool.query(
        `select j.id,j.title_original,left(j.description_text,16000) description,c.name company_name,coalesce(cl.status,'unclassified') status,cl.result,cl.last_classified_at,t.error_code ${from} ${where} order by j.first_seen_at desc,j.id limit 25 offset $${values.length + 1}`,
        [...values, (page - 1) * 25],
      )
    ).rows;
    return { rows, total, page, page_size: 25 };
  }
  async function override(
    jobIds: string[],
    body: Record<string, unknown>,
    actor: string,
  ) {
    if (
      !Array.isArray(body.role_ids) ||
      body.role_ids.length > 10 ||
      !body.role_ids.every((v) => typeof v === "string") ||
      new Set(body.role_ids).size !== body.role_ids.length
    )
      invalid("Choose up to ten distinct roles; the first is primary.");
    if (
      typeof body.reason !== "string" ||
      !body.reason.trim() ||
      body.reason.length > 2000
    )
      invalid("Enter a reason for the correction.");
    const roles = body.role_ids as string[],
      skillIds = body.skill_ids as string[] | undefined;
    if (
      skillIds !== undefined &&
      (!Array.isArray(skillIds) ||
        skillIds.length > 200 ||
        skillIds.some((s) => typeof s !== "string") ||
        new Set(skillIds).size !== skillIds.length)
    )
      invalid("Choose distinct skills from the library.");
    return transaction(pool, actor, async (db) => {
      const config = await loadConfiguration(db);
      if (
        roles.some(
          (id) => !config.roles.some((r) => r.id === id && r.is_enabled),
        )
      )
        invalid("Choose active standardized roles.");
      if (
        skillIds?.some(
          (id) => !config.skills.some((s) => s.id === id && s.is_enabled),
        )
      )
        invalid("Choose active library skills.");
      for (const jobId of [...jobIds].sort()) {
        await db.query(
          "select pg_advisory_xact_lock(hashtextextended($1,13))",
          [jobId],
        );
        if (
          !(
            await db.query("select 1 from public.jobs where id=$1 for update", [
              jobId,
            ])
          ).rowCount
        )
          invalid("Job not found.", 404);
        await db.query(
          "insert into public.classification_overrides(job_id,role_ids,skill_ids,reason,actor_id) values($1,$2,$3,$4,$5) on conflict(job_id) do update set role_ids=excluded.role_ids,skill_ids=excluded.skill_ids,reason=excluded.reason,actor_id=excluded.actor_id,updated_at=clock_timestamp()",
          [jobId, roles, skillIds ?? null, body.reason, actor],
        );
        await processJob(db, jobId, config, true);
        await intelligenceAudit(
          db,
          actor,
          "classification.override",
          null,
          body,
          jobId,
        );
      }
      return { updated: jobIds.length };
    });
  }
  async function reprocess(ids: string[], actor: string) {
    return transaction(pool, actor, async (db) => {
      for (const id of ids) await enqueue(db, id);
      await intelligenceAudit(db, actor, "classification.reprocess", null, {
        count: ids.length,
      });
      return { queued: ids.length };
    });
  }
  function scopeWhere(scope: Record<string, unknown>) {
    if (!scope || typeof scope !== "object" || Array.isArray(scope))
      invalid("Choose a backfill scope.");
    if (
      !["unclassified", "all", "role", "rules", "skills"].includes(
        String(scope.type),
      )
    )
      invalid("Choose a supported backfill scope.");
    if (scope.type === "role" && typeof scope.role_id !== "string")
      invalid("Choose a role.");
    return scope.type === "unclassified"
      ? "not exists(select 1 from public.job_classifications c where c.job_id=j.id and c.status in ('classified','manual'))"
      : scope.type === "role"
        ? "exists(select 1 from public.job_role_mappings m where m.job_id=j.id and m.role_id=$1)"
        : scope.type === "rules" || scope.type === "skills"
          ? "exists(select 1 from public.job_classifications c where c.job_id=j.id and c.taxonomy_version<(select version from public.classification_settings where id))"
          : "true";
  }
  async function impact(scope: Record<string, unknown>, db: Queryable = pool) {
    const where = scopeWhere(scope),
      values = scope.type === "role" ? [scope.role_id] : [];
    return (
      await db.query(
        `select count(*)::int total,count(*) filter(where exists(select 1 from public.classification_overrides o where o.job_id=j.id))::int protected_overrides from public.jobs j where ${where}`,
        values,
      )
    ).rows[0];
  }
  async function backfill(
    scope: Record<string, unknown>,
    expected: unknown,
    actor: string,
  ) {
    return transaction(pool, actor, async (db) => {
      const count = await impact(scope, db);
      if (count.total !== expected)
        invalid("Impact changed. Preview the operation again.", 409);
      if (!count.total) invalid("No jobs match this scope.");
      const batch = (
        await db.query(
          "insert into public.classification_batches(scope,total,requested_by) values($1,$2,$3) returning *",
          [JSON.stringify(scope), count.total, actor],
        )
      ).rows[0];
      const where = scopeWhere(scope);
      await db.query(
        `insert into public.classification_batch_jobs(batch_id,job_id) select $${scope.type === "role" ? 2 : 1},j.id from public.jobs j where ${where}`,
        [...(scope.type === "role" ? [scope.role_id] : []), batch.id],
      );
      await db.query(
        "insert into public.classification_tasks(job_id) select job_id from public.classification_batch_jobs where batch_id=$1 on conflict(job_id) do update set generation=classification_tasks.generation+1,status='pending',attempts=0,error_code=null,requested_at=clock_timestamp()",
        [batch.id],
      );
      await intelligenceAudit(db, actor, "classification.backfill", batch.id, {
        scope,
        ...count,
      });
      return batch;
    });
  }
  async function batches() {
    return (
      await pool.query(
        `select b.*,count(m.job_id) filter(where m.status<>'pending')::int processed,count(m.job_id) filter(where m.status in ('classified','manual'))::int successful,count(m.job_id) filter(where m.status in ('unclassified','review'))::int unclassified,count(m.job_id) filter(where m.status='failed')::int failed,extract(epoch from coalesce(b.completed_at,clock_timestamp())-b.created_at) duration_seconds from public.classification_batches b left join public.classification_batch_jobs m on m.batch_id=b.id group by b.id order by b.created_at desc limit 20`,
      )
    ).rows;
  }
  return {
    configuration,
    write,
    list,
    detail,
    remove,
    overview,
    review,
    override,
    reprocess,
    impact,
    backfill,
    batches,
  };
}
export async function enqueue(db: Queryable, id: string) {
  await db.query(
    "insert into public.classification_tasks(job_id) values($1) on conflict(job_id) do update set generation=classification_tasks.generation+1,status='pending',attempts=0,error_code=null,requested_at=clock_timestamp()",
    [id],
  );
}
export async function processJob(
  db: PoolClient,
  jobId: string,
  config: IntelligenceConfig,
  force = false,
) {
  await db.query("select pg_advisory_xact_lock_shared(681430118)");
  await db.query("select pg_advisory_xact_lock(hashtextextended($1,13))", [
    jobId,
  ]);
  const row = (
    await db.query(
      `select j.title_original,j.description_text,j.source_provider,c.name company_name,(select string_agg(normalized_name,' ') from public.job_departments where job_id=j.id) department from public.jobs j join public.companies c on c.id=j.company_id where j.id=$1 for share of j`,
      [jobId],
    )
  ).rows[0];
  if (!row) invalid("Job not found.", 404);
  const legacyOverrides = (
    await db.query(
      "select field_name,override_value,reason,updated_at from public.job_overrides where job_id=$1 and is_active and field_name in ('title_normalized','description_html_sanitized','normalized_role_id','departments_normalized') order by field_name",
      [jobId],
    )
  ).rows;
  const effective = Object.fromEntries(
    legacyOverrides.map((o) => [o.field_name, o.override_value]),
  );
  const override = (
    await db.query(
      "select * from public.classification_overrides where job_id=$1",
      [jobId],
    )
  ).rows[0];
  const input: ClassificationInput = {
      title: effective.title_normalized ?? row.title_original,
      description:
        effective.description_html_sanitized ?? row.description_text ?? "",
      department: Array.isArray(effective.departments_normalized)
        ? effective.departments_normalized.join(" ")
        : (row.department ?? ""),
      company: row.company_name,
      provider: row.source_provider,
    },
    hash = fingerprint({
      ...input,
      company:
        input.company +
        "|" +
        JSON.stringify([override ?? null, legacyOverrides]),
    });
  const previous = (
    await db.query("select * from public.job_classifications where job_id=$1", [
      jobId,
    ])
  ).rows[0];
  if (
    !force &&
    previous?.fingerprint === hash &&
    previous.taxonomy_version === config.version
  )
    return previous.status as string;
  const result = classify(input, config);
  if (override) applyOverride(result, override, config);
  else if (Object.hasOwn(effective, "normalized_role_id"))
    applyOverride(
      result,
      {
        role_ids: effective.normalized_role_id
          ? [effective.normalized_role_id]
          : [],
        skill_ids: null,
        reason:
          legacyOverrides.find((o) => o.field_name === "normalized_role_id")
            ?.reason ?? "Existing job management override.",
      },
      config,
    );
  await db.query("delete from public.job_role_mappings where job_id=$1", [
    jobId,
  ]);
  await db.query("delete from public.job_skills where job_id=$1", [jobId]);
  for (const role of result.assigned)
    await db.query(
      "insert into public.job_role_mappings(job_id,role_id,is_primary,score,method,evidence,taxonomy_version) values($1,$2,$3,$4,$5,$6,$7)",
      [
        jobId,
        role.role_id,
        role.is_primary,
        role.score,
        result.method,
        JSON.stringify(role),
        config.version,
      ],
    );
  for (const skill of result.skills)
    await db.query(
      "insert into public.job_skills(job_id,skill_id,confidence,requirement,evidence,method) values($1,$2,$3,$4,$5,$6)",
      [
        jobId,
        skill.skill_id,
        skill.confidence,
        skill.requirement,
        JSON.stringify(skill.evidence),
        override?.skill_ids ? "manual" : "dictionary",
      ],
    );
  await db.query(
    "insert into public.job_classifications(job_id,fingerprint,taxonomy_version,status,result) values($1,$2,$3,$4,$5) on conflict(job_id) do update set fingerprint=excluded.fingerprint,taxonomy_version=excluded.taxonomy_version,status=excluded.status,result=excluded.result,last_classified_at=clock_timestamp()",
    [jobId, hash, config.version, result.status, JSON.stringify(result)],
  );
  // The job's live role comes from this mapping; refresh it when it changed.
  const primaryRole =
    result.assigned.find((r) => r.is_primary)?.role_id ?? null;
  const current = (
    await db.query(
      "select normalized_role_id from public.job_effective_values where job_id=$1",
      [jobId],
    )
  ).rows[0];
  if (current && primaryRole && current.normalized_role_id !== primaryRole)
    await refreshEffectiveJobs(db, [jobId]);
  await intelligenceAudit(
    db,
    null,
    "classification." + result.status,
    null,
    { roles: result.assigned.map((r) => r.role_id), version: config.version },
    jobId,
  );
  return result.status;
}
function applyOverride(
  result: ClassificationResult,
  override: Record<string, any>,
  config: IntelligenceConfig,
) {
  result.assigned = (override.role_ids as string[]).map((id, i) => ({
    role_id: id,
    name: String(config.roles.find((r) => r.id === id)?.name ?? id),
    score: 100,
    title_score: 100,
    rule_adjustment: 0,
    aliases: [],
    rules: [],
    positive: [],
    negative: [],
    excluded: false,
    mandatory_missing: [],
    explanation: ["Administrator override: " + override.reason],
    is_primary: i === 0,
  }));
  if (override.skill_ids !== null)
    result.skills = (override.skill_ids as string[]).map((id) => ({
      skill_id: id,
      name: String(config.skills.find((s) => s.id === id)?.name ?? id),
      confidence: 100,
      requirement: "unspecified",
      evidence: [
        {
          source: "administrator",
          alias: "manual correction",
          excerpt: override.reason,
        },
      ],
    }));
  result.status = "manual";
  result.method = "administrator";
  result.explanation = "Protected administrator correction.";
}
