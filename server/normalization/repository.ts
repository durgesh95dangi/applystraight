import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import {
  NormalizationError,
  type NormalizationConfiguration,
  type RuleSnapshot,
  type NormalizationRule,
  type TaxonomyCategory,
  type TaxonomyRole,
} from "../../src/shared/normalization.ts";
import { validateRule } from "./rules.ts";
import { country } from "./locations.ts";
import { ENGINE_VERSION, slug } from "./seeds.ts";
type Kind = "categories" | "roles" | "rules";
const tables = {
  categories: "job_categories",
  roles: "job_roles",
  rules: "normalization_rules",
} as const;
async function latest(
  client: Pick<PoolClient, "query">,
): Promise<RuleSnapshot> {
  const { rows } = await client.query(
    "select configuration_snapshot from public.normalization_rule_versions order by version desc limit 1",
  );
  if (!rows[0])
    throw new NormalizationError(
      503,
      "CONFIGURATION_MISSING",
      "Run the normalization migration before using this workspace.",
    );
  return rows[0].configuration_snapshot;
}
function text(value: unknown, max: number, required = true) {
  if (!required && (value == null || value === "")) return null;
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > max ||
    /\u0000/.test(value)
  )
    throw new NormalizationError(
      400,
      "INVALID_INPUT",
      "Enter bounded, non-empty text for required fields.",
    );
  return value.trim();
}
export function createNormalizationRepository(pool: Pool) {
  async function configuration(): Promise<NormalizationConfiguration> {
    const snapshot = await latest(pool),
      versions = (
        await pool.query(
          "select version,created_at from public.normalization_rule_versions order by version desc limit 50",
        )
      ).rows.map((row) => ({
        ...row,
        created_at: row.created_at.toISOString(),
      }));
    return {
      snapshot,
      versions,
      statistics: {
        total_rules: snapshot.rules.length,
        active_rules: snapshot.rules.filter((r) => r.is_enabled).length,
        disabled_rules: snapshot.rules.filter((r) => !r.is_enabled).length,
        categories: snapshot.categories.length,
        roles: snapshot.roles.length,
        location_aliases: snapshot.rules.filter((r) =>
          ["city_alias", "country_alias", "region_alias"].includes(r.category),
        ).length,
      },
    };
  }
  async function version(version: number) {
    if (!Number.isSafeInteger(version) || version < 1)
      throw new NormalizationError(
        400,
        "INVALID_VERSION",
        "Choose a valid rule version.",
      );
    const row = (
      await pool.query(
        "select configuration_snapshot from public.normalization_rule_versions where version=$1",
        [version],
      )
    ).rows[0];
    if (!row)
      throw new NormalizationError(
        404,
        "VERSION_NOT_FOUND",
        "This normalization version does not exist.",
      );
    return row.configuration_snapshot as RuleSnapshot;
  }
  async function write(
    kind: Kind,
    body: Record<string, unknown>,
    actor: string,
    id?: string,
  ) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("select pg_advisory_xact_lock(681430118)");
      const current = await latest(client);
      if (body.expected_version !== current.version)
        throw new NormalizationError(
          409,
          "STALE_VERSION",
          "Configuration changed. Reload before saving.",
        );
      const allowed =
        kind === "rules"
          ? [
              "name",
              "category",
              "match_type",
              "input_pattern",
              "normalized_output",
              "priority",
              "is_enabled",
              "description",
            ]
          : kind === "roles"
            ? [
                "name",
                "category_id",
                "role_family",
                "description",
                "is_enabled",
              ]
            : ["name", "description", "is_enabled"];
      if (
        Object.keys(body).some(
          (key) =>
            ![...allowed, "expected_version", ...(!id ? ["id"] : [])].includes(
              key,
            ),
        )
      )
        throw new NormalizationError(
          400,
          "PROTECTED_FIELDS",
          "Remove unsupported or immutable configuration fields.",
        );
      const collection = current[kind] as (
        TaxonomyCategory | TaxonomyRole | NormalizationRule
      )[];
      const existing = id ? collection.find((row) => row.id === id) : undefined;
      if (id && !existing)
        throw new NormalizationError(
          404,
          "NOT_FOUND",
          "This configuration record does not exist.",
        );
      const key =
        id ??
        (body.id === undefined
          ? slug(String(body.name ?? "")) + "-" + randomUUID().slice(0, 8)
          : String(body.id));
      if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key))
        throw new NormalizationError(
          400,
          "INVALID_ID",
          "Use a stable lowercase ID up to 80 characters.",
        );
      if (!id && collection.some((row) => row.id === key))
        throw new NormalizationError(
          409,
          "DUPLICATE_ID",
          "This stable ID already exists.",
        );
      if (collection.length >= (kind === "rules" ? 2000 : 1000) && !id)
        throw new NormalizationError(
          413,
          "CONFIGURATION_LIMIT",
          "Configuration limit reached. Edit or disable existing entries.",
        );
      const data: Record<string, unknown> = { ...existing };
      for (const field of allowed)
        if (Object.hasOwn(body, field)) data[field] = body[field];
      data.id = key;
      data.name = text(data.name, 160);
      data.description = text(data.description, 2000, false);
      data.is_enabled = data.is_enabled ?? true;
      if (typeof data.is_enabled !== "boolean")
        throw new NormalizationError(
          400,
          "INVALID_INPUT",
          "Enabled must be true or false.",
        );
      if (kind !== "rules") data.slug = key;
      if (key === "unclassified" && data.is_enabled === false)
        throw new NormalizationError(
          400,
          "RESERVED_CATEGORY",
          "The Unclassified fallback category must remain enabled.",
        );
      if (kind === "roles") {
        data.role_family = text(data.role_family, 160);
        if (!current.categories.some((c) => c.id === data.category_id))
          throw new NormalizationError(
            400,
            "INVALID_CATEGORY",
            "Choose an existing category.",
          );
      }
      if (kind === "rules") {
        const rule = data as NormalizationRule;
        validateRule(rule, current);
        if (
          rule.category === "city_alias" &&
          !country(String(rule.normalized_output.country_code))
        )
          throw new NormalizationError(
            400,
            "INVALID_OUTPUT",
            "Choose a valid ISO country code.",
          );
        if (
          rule.category === "country_alias" &&
          country(String(rule.normalized_output.value))?.code !==
            rule.normalized_output.value
        )
          throw new NormalizationError(
            400,
            "INVALID_OUTPUT",
            "Choose a valid ISO country code.",
          );
        if (
          rule.category === "remote_eligibility" &&
          Array.isArray(rule.normalized_output.countries) &&
          !rule.normalized_output.countries.every(
            (code) => typeof code === "string" && country(code)?.code === code,
          )
        )
          throw new NormalizationError(
            400,
            "INVALID_OUTPUT",
            "Eligibility countries require ISO alpha-2 codes.",
          );
      }
      await client.query("select set_config('directapply.actor_id',$1,true)", [
        actor,
      ]);
      const columns = allowed.filter((column) => data[column] !== undefined),
        values = columns.map((column) => data[column]);
      if (id)
        await client.query(
          `update public.${tables[kind]} set ${columns.map((column, i) => `${column}=$${i + 1}`).join(",")} where id=$${columns.length + 1}`,
          [...values, id],
        );
      else {
        const insert = [
          ...columns,
          "id",
          ...(kind !== "rules" ? ["slug"] : []),
          "created_by",
        ];
        await client.query(
          `insert into public.${tables[kind]}(${insert.join(",")}) values(${insert.map((_, i) => `$${i + 1}`).join(",")})`,
          [...values, key, ...(kind !== "rules" ? [key] : []), actor],
        );
      }
      const snapshot: RuleSnapshot = {
        version: current.version + 1,
        engine_version: ENGINE_VERSION,
        categories: (
          await client.query(
            "select id,name,slug,description,is_enabled from public.job_categories order by id",
          )
        ).rows,
        roles: (
          await client.query(
            "select id,name,slug,category_id,role_family,description,is_enabled from public.job_roles order by id",
          )
        ).rows,
        rules: (
          await client.query(
            "select * from public.normalization_rules order by id",
          )
        ).rows,
      };
      await client.query(
        "insert into public.normalization_rule_versions(version,configuration_snapshot,created_by) values($1,$2,$3)",
        [snapshot.version, snapshot, actor],
      );
      await client.query(
        "insert into directapply_auth.security_audit_log(event,outcome,actor_id) values($1,'success',$2)",
        ["normalization." + kind + "_changed", actor],
      );
      if (kind !== "rules")
        await client.query(
          "update public.classification_settings set version=version+1,updated_at=clock_timestamp() where id",
        );
      await client.query("commit");
      return { snapshot, record: snapshot[kind].find((row) => row.id === key) };
    } catch (error) {
      await client.query("rollback");
      if ((error as { code?: string }).code === "23505")
        throw new NormalizationError(
          409,
          "DUPLICATE_RULE",
          "This identity or matching pattern already exists.",
        );
      throw error;
    } finally {
      client.release();
    }
  }
  return { configuration, version, write };
}
