import type { PoolClient } from "pg";
import {
  starterRoles,
  starterSkills,
  titleAliases,
  profiles,
} from "./seeds.ts";
import { slug } from "../normalization/seeds.ts";
import { normalizedText, normalizeTitle } from "./engine.ts";
export async function seedIntelligence(db: PoolClient) {
  // Migration-owner only. Temporarily remove actor triggers; every insert is
  // ON CONFLICT DO NOTHING, so repeated seeds preserve administrator decisions.
  const tables = [
    "job_categories",
    "job_roles",
    "role_families",
    "role_aliases",
    "role_relationships",
    "skill_categories",
    "skills",
    "skill_aliases",
    "role_skills",
    "classification_rules",
  ];
  const countSql =
    "select " +
    tables.map((t) => `(select count(*) from public.${t})`).join("+") +
    " n";
  const before = Number((await db.query(countSql)).rows[0].n);
  for (const table of tables)
    await db.query(`alter table public.${table} disable trigger user`);
  try {
    for (const [category, [name, roles]] of Object.entries(starterRoles)) {
      const categoryId = category.replaceAll("_", "-");
      await db.query(
        "insert into public.job_categories(id,name,slug) values($1,$2,$1) on conflict do nothing",
        [categoryId, name],
      );
      const family = categoryId + "-family";
      await db.query(
        "insert into public.role_families(id,name,slug,category_id) values($1,$2,$1,$3) on conflict do nothing",
        [family, name, categoryId],
      );
      for (const role of roles.split("|")) {
        const id = slug(role);
        await db.query(
          "insert into public.job_roles(id,name,slug,category_id,role_family,family_id) values($1,$2,$1,$3,$4,$5) on conflict do nothing",
          [id, role, categoryId, name, family],
        );
      }
    }
    for (const [category, skills] of Object.entries(starterSkills)) {
      await db.query(
        "insert into public.skill_categories(id,name,slug) values($1,$2,$1) on conflict do nothing",
        [category, category.replaceAll("-", " ")],
      );
      for (const skill of skills.split("|")) {
        const id =
          skill === "C++" ? "cpp" : skill === "C#" ? "csharp" : slug(skill);
        await db.query(
          "insert into public.skills(id,name,slug,category_id,skill_type) values($1,$2,$1,$3,$4) on conflict do nothing",
          [
            id,
            skill,
            category,
            category === "design-tools"
              ? "tool"
              : category === "communication"
                ? "interpersonal"
                : category === "industry-knowledge"
                  ? "industry"
                  : category === "design-methods"
                    ? "method"
                    : "technical",
          ],
        );
      }
    }
    const roleIds = new Set(
        (await db.query("select id from public.job_roles")).rows.map(
          (r) => r.id,
        ),
      ),
      skillIds = new Set(
        (await db.query("select id from public.skills")).rows.map((s) => s.id),
      );
    for (const [role, aliases] of Object.entries(titleAliases))
      if (roleIds.has(role))
        for (const [i, title] of aliases.entries())
          await db.query(
            "insert into public.role_aliases(id,role_id,title,normalized_title) values($1,$2,$3,$4) on conflict do nothing",
            [
              "seed-alias-" + role + "-" + i,
              role,
              title,
              normalizeTitle(title).title,
            ],
          );
    const aliases: Record<string, string[]> = {
      javascript: ["JS", "ECMAScript"],
      react: ["React.js", "ReactJS"],
      postgresql: ["Postgres"],
      "user-experience-design": ["UX Design"],
      "user-interface-design": ["UI Design"],
      "search-engine-optimization": ["SEO"],
      go: ["Golang"],
      "node-js": ["NodeJS"],
      "amazon-web-services": ["AWS"],
    };
    for (const [skill, names] of Object.entries(aliases))
      if (skillIds.has(skill))
        for (const [i, name] of names.entries())
          await db.query(
            "insert into public.skill_aliases(id,skill_id,name,normalized_name) values($1,$2,$3,$4) on conflict do nothing",
            [
              "seed-skill-alias-" + skill + "-" + i,
              skill,
              name,
              normalizedText(name),
            ],
          );
    for (const [role, groups] of Object.entries(profiles))
      if (roleIds.has(role))
        for (const [index, group] of groups.entries())
          for (const skill of group?.split("|") ?? []) {
            const id = slug(skill);
            if (skillIds.has(id))
              await db.query(
                "insert into public.role_skills(id,role_id,skill_id,indicator,weight) values($1,$2,$3,$4,$5) on conflict do nothing",
                [
                  "seed-profile-" + role.slice(0, 30) + "-" + id.slice(0, 25),
                  role,
                  id,
                  ["core", "supporting", "negative"][index],
                  index === 1 ? 60 : 100,
                ],
              );
          }
    for (const [related, weight, enabled] of [
      ["ux-designer", 100, true],
      ["ui-designer", 100, true],
      ["product-designer", 95, true],
      ["interaction-designer", 85, true],
      ["visual-designer", 70, false],
      ["ux-researcher", 60, false],
      ["graphic-designer", 25, false],
    ] as [string, number, boolean][])
      if (roleIds.has(related))
        await db.query(
          "insert into public.role_relationships(id,role_id,related_role_id,weight,is_enabled,description) values($1,$2,$3,$4,$5,$6) on conflict do nothing",
          [
            "seed-ux-related-" + related,
            "ui-ux-designer",
            related,
            weight,
            enabled,
            "Curated initial UX/UI feed configuration; independently editable.",
          ],
        );
    // Context disambiguates digital and manufactured products using the same title.
    await db.query(
      "insert into public.classification_rules(id,name,role_id,priority,conditions,actions) values($1,$2,$3,$4,$5,$6) on conflict do nothing",
      [
        "seed-industrial-product",
        "Manufactured product design",
        "industrial-designer",
        200,
        JSON.stringify({
          all: [
            {
              field: "normalized_title",
              operator: "phrase",
              value: "Product Designer",
            },
            {
              any: [
                {
                  field: "description",
                  operator: "any",
                  value: [
                    "SolidWorks",
                    "manufacturing",
                    "mechanical engineering",
                  ],
                },
                {
                  field: "title",
                  operator: "any",
                  value: ["industrial", "manufacturing"],
                },
              ],
            },
          ],
        }),
        JSON.stringify([{ type: "assign" }]),
      ],
    );
    // Refresh the original immutable taxonomy snapshot without changing existing records.
    const current = (
      await db.query(
        "select configuration_snapshot from public.normalization_rule_versions order by version desc limit 1",
      )
    ).rows[0].configuration_snapshot;
    const categories = (
        await db.query(
          "select id,name,slug,description,is_enabled from public.job_categories order by id",
        )
      ).rows,
      roles = (
        await db.query(
          "select id,name,slug,category_id,role_family,description,is_enabled from public.job_roles order by id",
        )
      ).rows;
    if (
      !(
        await db.query(
          "select $1::jsonb=$2::jsonb and $3::jsonb=$4::jsonb same",
          [
            JSON.stringify(current.roles),
            JSON.stringify(roles),
            JSON.stringify(current.categories),
            JSON.stringify(categories),
          ],
        )
      ).rows[0].same
    )
      await db.query(
        "insert into public.normalization_rule_versions(version,configuration_snapshot) values($1,$2)",
        [
          current.version + 1,
          JSON.stringify({
            ...current,
            version: current.version + 1,
            categories,
            roles,
          }),
        ],
      );
    const after = Number((await db.query(countSql)).rows[0].n);
    if (after !== before) {
      await db.query(
        "update public.classification_settings set version=version+1,updated_at=clock_timestamp() where id",
      );
      await db.query(
        "insert into public.classification_logs(event,details) values('taxonomy.seed',$1)",
        [JSON.stringify({ inserted_records: after - before })],
      );
    }
  } finally {
    for (const table of tables)
      await db.query(`alter table public.${table} enable trigger user`);
  }
}
