import type { RuleEngine } from "./rules.ts";
import { fold } from "./rules.ts";
import { decodeEntities } from "./description.ts";
export function normalizeTitle(original: string, rules: RuleEngine) {
  let title = decodeEntities(original)
    .normalize("NFKC")
    .replace(/<[^>]*>/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  const ids: string[] = [];
  for (const rule of rules.matches("title_alias", title)) {
    const replaced = rules.replace(rule, title);
    if (replaced !== title) {
      title = replaced;
      ids.push(rule.id);
    }
  }
  return { title, ids };
}
export function classifyRole(
  title: string,
  departments: string[],
  rules: RuleEngine,
) {
  // Department evidence can support a title match, never create one by itself.
  const candidates = rules
    .matches("role", title)
    .filter(
      (rule) =>
        !rule.normalized_output.department ||
        departments.some(
          (department) =>
            fold(department) ===
            fold(String(rule.normalized_output.department)),
        ),
    );
  const first = candidates[0],
    conflict =
      !!first &&
      candidates.some(
        (rule) =>
          rule.priority === first.priority &&
          (first.match_type !== "exact" || rule.match_type === "exact") &&
          rule.normalized_output.value !== first.normalized_output.value,
      );
  const resolved = { rule: conflict ? null : (first ?? null), conflict };
  const role = resolved.rule
    ? rules.snapshot.roles.find(
        (r) => r.id === resolved.rule!.normalized_output.value && r.is_enabled,
      )
    : null;
  const category = role
    ? rules.snapshot.categories.find(
        (c) => c.id === role.category_id && c.is_enabled,
      )
    : null;
  return {
    role: category ? role : null,
    category: category ?? null,
    ids: resolved.rule && category ? [resolved.rule.id] : [],
    conflict: resolved.conflict,
  };
}
export function classifySeniority(title: string, rules: RuleEngine) {
  return rules.resolve("seniority", title);
}
export function normalizeDepartment(
  values: string[],
  rules: RuleEngine,
  team = false,
) {
  const ids: string[] = [];
  const normalized = values.map((value) => {
    const match = rules.resolve(
      team ? "team_alias" : "department_alias",
      value,
    );
    if (match.rule) {
      ids.push(match.rule.id);
      return String(match.rule.normalized_output.value);
    }
    return value.trim().normalize("NFKC").replace(/\s+/g, " ");
  });
  return { values: [...new Set(normalized.filter(Boolean))], ids };
}
