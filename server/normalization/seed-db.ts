import type { PoolClient } from "pg";
import { initialSnapshot } from "./seeds.ts";
export async function seedNormalization(client: PoolClient) {
  // Only initialize a new installation. Reruns preserve all administrator edits.
  if (
    (
      await client.query(
        "select 1 from public.normalization_rule_versions limit 1",
      )
    ).rowCount
  )
    return;
  const snapshot = initialSnapshot();
  for (const category of snapshot.categories)
    await client.query(
      "insert into public.job_categories(id,name,slug,description,is_enabled) values($1,$2,$3,$4,$5) on conflict do nothing",
      [
        category.id,
        category.name,
        category.slug,
        category.description,
        category.is_enabled,
      ],
    );
  for (const role of snapshot.roles)
    await client.query(
      "insert into public.job_roles(id,name,slug,category_id,role_family,description,is_enabled) values($1,$2,$3,$4,$5,$6,$7) on conflict do nothing",
      [
        role.id,
        role.name,
        role.slug,
        role.category_id,
        role.role_family,
        role.description,
        role.is_enabled,
      ],
    );
  for (const rule of snapshot.rules)
    await client.query(
      "insert into public.normalization_rules(id,category,name,match_type,input_pattern,normalized_output,priority,is_enabled,description) values($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict do nothing",
      [
        rule.id,
        rule.category,
        rule.name,
        rule.match_type,
        rule.input_pattern,
        rule.normalized_output,
        rule.priority,
        rule.is_enabled,
        rule.description,
      ],
    );
  await client.query(
    "insert into public.normalization_rule_versions(version,configuration_snapshot) values(1,$1)",
    [snapshot],
  );
  for (const table of ["job_categories", "job_roles", "normalization_rules"])
    await client.query(
      `create trigger normalization_write before insert or update on public.${table} for each row execute function directapply_auth.guard_normalization_write()`,
    );
}
