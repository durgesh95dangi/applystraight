import { createHash } from "node:crypto";
import type { IntelligenceConfig } from "../../src/shared/intelligence.ts";
import {
  compileRules,
  tagTitle,
  type CompiledRules,
  type MatchSource,
  type RoleSource,
} from "./title-tagging.ts";

type Queryable = {
  query: (
    text: string,
    values?: unknown[],
  ) => Promise<{ rows: any[]; rowCount: number | null }>;
};

/** Characters of the description the AI step reads. */
export const AI_DESCRIPTION_CHARS = 500;

/** The AI step runs once per distinct (title, description start). */
export function aiInputHash(title: string, description: string | null) {
  return createHash("sha256")
    .update(`${title}\n${(description ?? "").slice(0, AI_DESCRIPTION_CHARS)}`)
    .digest("hex");
}

function withVersion(rules: CompiledRules, taxonomyVersion: unknown) {
  return { ...rules, version: `${rules.version}:${taxonomyVersion ?? 0}` };
}

/** Rules for the enabled roles in a loaded Job Intelligence configuration. */
export function rulesFromIntelligence(config: IntelligenceConfig) {
  const roles: RoleSource[] = config.roles
    .filter(
      (role) =>
        role.is_enabled &&
        config.categories.some(
          (c) => c.id === role.category_id && c.is_enabled,
        ) &&
        (!role.family_id ||
          config.families.some((f) => f.id === role.family_id && f.is_enabled)),
    )
    .map((role) => ({
      id: String(role.id),
      name: String(role.name),
      aliases: config.aliases
        .filter((a) => a.is_enabled && a.role_id === role.id)
        .map((a) => String(a.title)),
    }));
  return withVersion(compileRules(roles), config.version);
}

/** Rules for the enabled roles, read straight from the database. */
export async function loadRoleRules(db: Queryable) {
  const roles = (
    await db.query(
      `select r.id, r.name,
              coalesce(array_agg(a.title) filter (where a.id is not null), '{}') aliases
         from public.job_roles r
         join public.job_categories c on c.id = r.category_id and c.is_enabled
         left join public.role_families f on f.id = r.family_id
         left join public.role_aliases a on a.role_id = r.id and a.is_enabled
        where r.is_enabled and (r.family_id is null or f.is_enabled)
        group by r.id, r.name
        order by r.id`,
    )
  ).rows as RoleSource[];
  const version = (
    await db.query(
      "select version from public.classification_settings where id",
    )
  ).rows[0]?.version;
  return withVersion(compileRules(roles), version);
}

export type TagInput = {
  job_id: string;
  title: string;
  description: string | null;
};

export type SavedTag = {
  job_id: string;
  title: string;
  title_clean: string;
  rule_status: "matched" | "none" | "multiple";
  rule_role_id: string | null;
  rule_candidates: string[];
  role_id: string | null;
  match_source: MatchSource;
};

/**
 * Tag jobs with the rules and store one role per job. A rule match wins; with
 * no single rule match, a cached AI answer for the same input is kept;
 * otherwise the job has no role (match_source 'none').
 */
export async function saveRoleTags(
  db: Queryable,
  items: TagInput[],
  rules: CompiledRules,
): Promise<SavedTag[]> {
  if (!items.length) return [];
  const existing = new Map(
    (
      await db.query(
        "select job_id, ai_input_hash, ai_role_id from public.job_role_tags where job_id = any($1::uuid[])",
        [items.map((i) => i.job_id)],
      )
    ).rows.map((row) => [String(row.job_id), row]),
  );
  const tags = items.map((item): SavedTag => {
    const tag = tagTitle(item.title, rules);
    const old = existing.get(item.job_id);
    const aiRole =
      old?.ai_role_id &&
      old.ai_input_hash === aiInputHash(item.title, item.description) &&
      rules.byId.has(String(old.ai_role_id)) &&
      // The rules said this title is not that role ("Front End Supervisor").
      !tag.excluded.includes(String(old.ai_role_id))
        ? String(old.ai_role_id)
        : null;
    const role_id = tag.role_id ?? aiRole;
    return {
      job_id: item.job_id,
      title: item.title,
      title_clean: tag.title_clean.slice(0, 2000) || "-",
      rule_status: tag.status,
      rule_role_id: tag.role_id,
      rule_candidates:
        tag.status === "multiple"
          ? tag.tied
          : tag.candidates.map((c) => c.role_id),
      role_id,
      match_source: tag.role_id ? "rule" : aiRole ? "ai" : "none",
    };
  });
  await db.query(
    `insert into public.job_role_tags(job_id,title_clean,rule_status,rule_role_id,rule_candidates,rules_version,role_id,match_source,tagged_at)
     select x.job_id,x.title_clean,x.rule_status,x.rule_role_id,x.rule_candidates,$2,x.role_id,x.match_source,clock_timestamp()
       from jsonb_to_recordset($1::jsonb) x(job_id uuid,title_clean text,rule_status text,rule_role_id text,rule_candidates text[],role_id text,match_source text)
     on conflict (job_id) do update set
       title_clean=excluded.title_clean, rule_status=excluded.rule_status,
       rule_role_id=excluded.rule_role_id, rule_candidates=excluded.rule_candidates,
       rules_version=excluded.rules_version, role_id=excluded.role_id,
       match_source=excluded.match_source, tagged_at=excluded.tagged_at`,
    [JSON.stringify(tags), rules.version],
  );
  return tags;
}

/** Tag active jobs that have no tag yet or were tagged with older rules. */
export async function tagStaleJobs(db: Queryable, limit = 500) {
  const rules = await loadRoleRules(db);
  const rows = (
    await db.query(
      `select j.id job_id, j.title_original title, left(j.description_text, $2) description
         from public.jobs j
         left join public.job_role_tags t on t.job_id = j.id
        where j.source_status = 'active'
          and (t.job_id is null or t.rules_version <> $1)
        order by j.first_seen_at desc, j.id
        limit $3`,
      [rules.version, AI_DESCRIPTION_CHARS, limit],
    )
  ).rows as TagInput[];
  await saveRoleTags(db, rows, rules);
  return rows.length;
}

export type BackfillReport = {
  rules_version: string;
  total: number;
  by_role: { role_id: string; name: string; jobs: number }[];
  by_source: Record<MatchSource, number>;
  no_role: number;
  multiple: { title: string; roles: string[] }[];
  multiple_count: number;
  /** Several roles matched but the longest term picked one. */
  overlap_resolved: number;
};

/** Re-tag every stored job (open and closed). Never deletes anything. */
export async function backfillRoleTags(
  db: Queryable,
  options: { batch?: number; onProgress?: (done: number) => void } = {},
): Promise<BackfillReport> {
  const rules = await loadRoleRules(db);
  const batch = options.batch ?? 1000;
  const counts = new Map<string, number>();
  const bySource: Record<MatchSource, number> = { rule: 0, ai: 0, none: 0 };
  const multiple: { title: string; roles: string[] }[] = [];
  let multipleCount = 0;
  let overlapResolved = 0;
  let total = 0;
  let after = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    const rows = (
      await db.query(
        `select id job_id, title_original title, left(description_text, $3) description
           from public.jobs where id > $1::uuid order by id limit $2`,
        [after, batch, AI_DESCRIPTION_CHARS],
      )
    ).rows as TagInput[];
    if (!rows.length) break;
    const tags = await saveRoleTags(db, rows, rules);
    for (const tag of tags) {
      bySource[tag.match_source]++;
      if (tag.role_id)
        counts.set(tag.role_id, (counts.get(tag.role_id) ?? 0) + 1);
      if (tag.rule_status === "matched" && tag.rule_candidates.length > 1)
        overlapResolved++;
      if (tag.rule_status === "multiple" && !tag.role_id) {
        multipleCount++;
        if (multiple.length < 200)
          multiple.push({ title: tag.title, roles: tag.rule_candidates });
      }
    }
    total += rows.length;
    after = rows[rows.length - 1].job_id;
    options.onProgress?.(total);
  }
  return {
    rules_version: rules.version,
    total,
    by_role: [...counts.entries()]
      .map(([role_id, jobs]) => ({
        role_id,
        name: rules.byId.get(role_id)?.name ?? role_id,
        jobs,
      }))
      .sort((a, b) => b.jobs - a.jobs || a.role_id.localeCompare(b.role_id)),
    by_source: bySource,
    no_role: bySource.none,
    multiple,
    multiple_count: multipleCount,
    overlap_resolved: overlapResolved,
  };
}

/** Up to perRole random jobs for each role, for spotting wrong matches. */
export async function sampleTaggedJobs(db: Queryable, perRole = 20) {
  return (
    await db.query(
      `select role_id, title, match_source from (
         select t.role_id, j.title_original title, t.match_source,
                row_number() over (partition by t.role_id order by random()) n
           from public.job_role_tags t join public.jobs j on j.id = t.job_id
          where t.role_id is not null) s
        where n <= $1
        order by role_id, title`,
      [perRole],
    )
  ).rows as { role_id: string; title: string; match_source: MatchSource }[];
}

/** Most-flagged ("Not relevant") job titles per browsing role. */
export async function mostFlaggedTitles(
  db: Queryable,
  options: { perRole?: number; days?: number } = {},
) {
  return (
    await db.query(
      `select role_id, role_name, title, job_role_id, flags, users, last_flagged_at from (
         select f.role_id, r.name role_name, lower(btrim(f.title_snapshot)) title,
                max(f.job_role_id) job_role_id, count(*)::int flags,
                count(distinct f.user_id)::int users, max(f.created_at) last_flagged_at,
                row_number() over (partition by f.role_id order by count(*) desc, max(f.created_at) desc) n
           from public.job_relevance_flags f
           left join public.job_roles r on r.id = f.role_id
          where f.created_at > clock_timestamp() - make_interval(days => $2)
          group by f.role_id, r.name, lower(btrim(f.title_snapshot))) s
        where n <= $1
        order by role_name nulls last, flags desc, title`,
      [options.perRole ?? 20, options.days ?? 90],
    )
  ).rows as {
    role_id: string | null;
    role_name: string | null;
    title: string;
    job_role_id: string | null;
    flags: number;
    users: number;
    last_flagged_at: string;
  }[];
}
