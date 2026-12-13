import type { Pool } from "pg";
import { randomUUID } from "node:crypto";
import { normalizeTitle, normalizedText } from "./engine.ts";
import {
  transaction,
  bumpVersion,
  intelligenceAudit,
  invalid,
} from "./repository.ts";
export async function mergeIntelligence(
  pool: Pool,
  kind: "roles" | "skills",
  source: string,
  target: string,
  actor: string,
  version: unknown,
) {
  if (!Number.isInteger(version))
    invalid("Supply the current configuration version.");
  if (source === target) invalid("Choose a different merge destination.");
  return transaction(
    pool,
    actor,
    async (db) => {
      const table = kind === "roles" ? "job_roles" : "skills",
        foreign = kind === "roles" ? "role_id" : "skill_id";
      const records = (
        await db.query(
          `select * from public.${table} where id=any($1::text[]) order by id for update`,
          [[source, target]],
        )
      ).rows;
      if (
        records.length !== 2 ||
        !records.find((r) => r.id === target)?.is_enabled
      )
        invalid("Choose an existing active merge destination.");
      const affected = (
        await db.query(
          `select job_id from public.${kind === "roles" ? "job_role_mappings" : "job_skills"} where ${foreign}=$1`,
          [source],
        )
      ).rows.map((r) => r.job_id);
      const sourceName = String(records.find((r) => r.id === source).name);
      if (kind === "roles")
        await db.query(
          "insert into public.role_aliases(id,role_id,title,normalized_title,created_by) values($1,$2,$3,$4,$5) on conflict do nothing",
          [
            randomUUID(),
            target,
            sourceName,
            normalizeTitle(sourceName).title,
            actor,
          ],
        );
      else
        await db.query(
          "insert into public.skill_aliases(id,skill_id,name,normalized_name,created_by) values($1,$2,$3,$4,$5) on conflict do nothing",
          [randomUUID(), target, sourceName, normalizedText(sourceName), actor],
        );
      // Reassign junctions without violating uniqueness or introducing self edges.
      if (kind === "roles") {
        const rows = (
          await db.query(
            "select * from public.job_role_mappings where role_id=$1 order by job_id for update",
            [source],
          )
        ).rows;
        for (const row of rows) {
          await db.query(
            "delete from public.job_role_mappings where job_id=$1 and role_id=$2",
            [row.job_id, source],
          );
          await db.query(
            "insert into public.job_role_mappings(job_id,role_id,is_primary,score,method,evidence,taxonomy_version) values($1,$2,$3,$4,$5,$6,$7) on conflict(job_id,role_id) do update set is_primary=job_role_mappings.is_primary or excluded.is_primary",
            [
              row.job_id,
              target,
              row.is_primary,
              row.score,
              row.method,
              row.evidence,
              row.taxonomy_version,
            ],
          );
        }
        const relations = (
          await db.query(
            "select * from public.role_relationships where role_id=$1 or related_role_id=$1",
            [source],
          )
        ).rows;
        await db.query(
          "delete from public.role_relationships where role_id=$1 or related_role_id=$1",
          [source],
        );
        for (const row of relations) {
          const from = row.role_id === source ? target : row.role_id,
            to = row.related_role_id === source ? target : row.related_role_id;
          if (from !== to)
            await db.query(
              "insert into public.role_relationships(id,role_id,related_role_id,weight,is_enabled,description,created_by) values($1,$2,$3,$4,$5,$6,$7) on conflict(role_id,related_role_id) do nothing",
              [
                row.id,
                from,
                to,
                row.weight,
                row.is_enabled,
                row.description,
                actor,
              ],
            );
        }
        const aliases = (
          await db.query("select * from public.role_aliases where role_id=$1", [
            source,
          ])
        ).rows;
        await db.query("delete from public.role_aliases where role_id=$1", [
          source,
        ]);
        for (const a of aliases)
          await db.query(
            "insert into public.role_aliases(id,role_id,title,normalized_title,match_type,context,priority,is_enabled,created_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict do nothing",
            [
              a.id,
              target,
              a.title,
              a.normalized_title,
              a.match_type,
              a.context,
              a.priority,
              a.is_enabled,
              actor,
            ],
          );
        await db.query(
          "update public.classification_rules set role_id=$2 where role_id=$1",
          [source, target],
        );
      } else {
        await db.query(
          "insert into public.job_skills(job_id,skill_id,confidence,requirement,evidence,method) select job_id,$2,confidence,requirement,evidence,method from public.job_skills where skill_id=$1 on conflict do nothing",
          [source, target],
        );
        await db.query("delete from public.job_skills where skill_id=$1", [
          source,
        ]);
        const aliases = (
          await db.query(
            "select * from public.skill_aliases where skill_id=$1",
            [source],
          )
        ).rows;
        await db.query("delete from public.skill_aliases where skill_id=$1", [
          source,
        ]);
        for (const a of aliases)
          await db.query(
            "insert into public.skill_aliases(id,skill_id,name,normalized_name,context,is_enabled,created_by) values($1,$2,$3,$4,$5,$6,$7) on conflict do nothing",
            [
              a.id,
              target,
              a.name,
              a.normalized_name,
              a.context,
              a.is_enabled,
              actor,
            ],
          );
        // Explicit skill IDs in rules must follow the merge, including nested groups.
        const rules = (
          await db.query(
            "select id,conditions from public.classification_rules",
          )
        ).rows;
        const replace = (value: unknown): unknown =>
          Array.isArray(value)
            ? value.map(replace)
            : value && typeof value === "object"
              ? Object.fromEntries(
                  Object.entries(value).map(([k, v]) => [
                    k,
                    k === "value" &&
                    (value as Record<string, unknown>).field === "skills"
                      ? Array.isArray(v)
                        ? v.map((x) => (x === source ? target : x))
                        : v === source
                          ? target
                          : v
                      : replace(v),
                  ]),
                )
              : value;
        for (const rule of rules) {
          const next = replace(rule.conditions);
          if (JSON.stringify(next) !== JSON.stringify(rule.conditions))
            await db.query(
              "update public.classification_rules set conditions=$2,version=version+1 where id=$1",
              [rule.id, JSON.stringify(next)],
            );
        }
      }
      const profile = (
        await db.query(`select * from public.role_skills where ${foreign}=$1`, [
          source,
        ])
      ).rows;
      await db.query(`delete from public.role_skills where ${foreign}=$1`, [
        source,
      ]);
      for (const row of profile)
        await db.query(
          "insert into public.role_skills(id,role_id,skill_id,indicator,weight,mandatory,is_enabled,created_by) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict(role_id,skill_id) do nothing",
          [
            row.id,
            kind === "roles" ? target : row.role_id,
            kind === "skills" ? target : row.skill_id,
            row.indicator,
            row.weight,
            row.mandatory,
            row.is_enabled,
            actor,
          ],
        );
      const overrideCol = kind === "roles" ? "role_ids" : "skill_ids";
      await db.query(
        `update public.classification_overrides set ${overrideCol}=array(select x from unnest(array_replace(${overrideCol},$1,$2)) with ordinality a(x,n) group by x order by min(n)) where $1=any(${overrideCol})`,
        [source, target],
      );
      await db.query(
        `update public.${table} set is_enabled=false where id=$1`,
        [source],
      );
      if (affected.length)
        await db.query(
          "insert into public.classification_tasks(job_id) select unnest($1::uuid[]) on conflict(job_id) do update set generation=classification_tasks.generation+1,status='pending',attempts=0,error_code=null",
          [affected],
        );
      await bumpVersion(db, actor);
      await intelligenceAudit(db, actor, kind + ".merged", source, {
        target,
        affected_jobs: affected.length,
      });
      return { source, target, affected_jobs: affected.length };
    },
    version,
  );
}
