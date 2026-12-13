import { adjacentRoleIds, sameRoleIds } from "./title-tagging.ts";

type Queryable = {
  query: (text: string, values?: unknown[]) => Promise<{ rows: any[] }>;
};

export type RoleScope = {
  /** Roles shown by default: the chosen roles and their same-role group. */
  same: string[];
  /** Opt-in adjacent roles (enabled, with names), never shown by default. */
  adjacent: { id: string; name: string }[];
};

/**
 * Which stored roles a role filter covers. Adjacent roles come from
 * role-rules.config.ts plus enabled Job Intelligence role relationships.
 */
export async function resolveRoleScope(
  db: Queryable,
  roleIds: string[],
): Promise<RoleScope> {
  if (!roleIds.length) return { same: [], adjacent: [] };
  const same = sameRoleIds(roleIds);
  const relationships = (
    await db.query(
      `select rr.role_id, rr.related_role_id
         from public.role_relationships rr
        where rr.is_enabled and rr.role_id = any($1::text[])`,
      [[...same]],
    )
  ).rows as { role_id: string; related_role_id: string }[];
  const adjacentIds = [...adjacentRoleIds(roleIds, relationships)];
  const named = adjacentIds.length
    ? (
        await db.query(
          `select r.id, r.name from public.job_roles r
             join public.job_categories c on c.id = r.category_id and c.is_enabled
            where r.is_enabled and r.id = any($1::text[])
            order by r.name`,
          [adjacentIds],
        )
      ).rows
    : [];
  return {
    same: [...same],
    adjacent: named.map((r) => ({ id: String(r.id), name: String(r.name) })),
  };
}

/** SQL condition: the job's stored role (job_role_tags) is one of $param. */
export function storedRoleCondition(jobAlias: string, param: string) {
  return `exists (select 1 from public.job_role_tags rt where rt.job_id = ${jobAlias}.id and rt.role_id = any(${param}::text[]))`;
}
