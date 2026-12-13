import { RE2JS } from "re2js";
import {
  ruleCategories,
  seniorities,
  employmentTypes,
  NormalizationError,
  type NormalizationRule,
  type RuleCategory,
  type RuleSnapshot,
} from "../../src/shared/normalization.ts";
export const fold = (text: string) =>
  text.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
export function restrictedRegex(pattern: string) {
  if (
    !pattern ||
    pattern.length > 200 ||
    /\(\?|\\[1-9]|\{\d{4}|(?:\*|\+|\})\s*(?:\*|\+|\{)|\([^)]*[*+][^)]*\)[*+{]/.test(
      pattern,
    )
  )
    throw new NormalizationError(
      400,
      "UNSAFE_PATTERN",
      "Use a short RE2 pattern without lookarounds, backreferences or nested repetitions.",
    );
  // RE2JS is a non-backtracking engine; never compile administrator regex with native RegExp.
  try {
    return RE2JS.compile(pattern, RE2JS.CASE_INSENSITIVE);
  } catch {
    throw new NormalizationError(
      400,
      "INVALID_PATTERN",
      "This pattern is not supported by the restricted RE2 engine.",
    );
  }
}
export function validateRule(rule: NormalizationRule, snapshot: RuleSnapshot) {
  if (
    !ruleCategories.includes(rule.category) ||
    !["exact", "phrase", "word", "regex"].includes(rule.match_type) ||
    !Number.isInteger(rule.priority) ||
    rule.priority < 0 ||
    rule.priority > 10000 ||
    !rule.input_pattern?.trim() ||
    rule.input_pattern.length > 200 ||
    !rule.name?.trim() ||
    rule.name.length > 160 ||
    typeof rule.is_enabled !== "boolean"
  )
    throw new NormalizationError(
      400,
      "INVALID_RULE",
      "Check the rule category, name, match type, pattern, priority and enabled status.",
    );
  const output = rule.normalized_output;
  if (
    !output ||
    typeof output !== "object" ||
    Array.isArray(output) ||
    JSON.stringify(output).length > 2048
  )
    throw new NormalizationError(
      400,
      "INVALID_OUTPUT",
      "Submit a bounded output object.",
    );
  const allowed =
    rule.category === "city_alias"
      ? ["city", "state_or_region", "country_code"]
      : rule.category === "remote_eligibility"
        ? ["value", "countries", "regions"]
        : rule.category === "role"
          ? ["value", "department"]
          : ["value"];
  if (Object.keys(output).some((key) => !allowed.includes(key)))
    throw new NormalizationError(
      400,
      "INVALID_OUTPUT",
      "Remove unsupported output fields.",
    );
  if (rule.match_type === "regex") restrictedRegex(rule.input_pattern);
  const value = output.value;
  const values: Partial<Record<RuleCategory, readonly string[]>> = {
    seniority: seniorities,
    employment: employmentTypes,
    contract: ["permanent", "fixed_term", "independent", "unknown"],
    workplace: ["remote", "hybrid", "onsite", "unknown"],
    remote_eligibility: [
      "worldwide",
      "country_restricted",
      "region_restricted",
      "location_restricted",
      "unknown",
    ],
  };
  if (rule.category === "city_alias") {
    if (
      typeof output.city !== "string" ||
      !output.city.trim() ||
      output.city.length > 120 ||
      typeof output.country_code !== "string" ||
      !/^[A-Z]{2}$/.test(output.country_code) ||
      (output.state_or_region != null &&
        (typeof output.state_or_region !== "string" ||
          output.state_or_region.length > 120))
    )
      throw new NormalizationError(
        400,
        "INVALID_OUTPUT",
        "City rules need a city, ISO country code and optional state/region.",
      );
  } else if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 160 ||
    (values[rule.category] && !values[rule.category]!.includes(value))
  )
    throw new NormalizationError(
      400,
      "INVALID_OUTPUT",
      "Choose a valid output for this rule category.",
    );
  if (rule.category === "role") {
    const role = snapshot.roles.find((role) => role.id === value);
    if (!role)
      throw new NormalizationError(
        400,
        "INVALID_OUTPUT",
        "Choose an existing role ID.",
      );
    if (
      output.department !== undefined &&
      (typeof output.department !== "string" || output.department.length > 160)
    )
      throw new NormalizationError(
        400,
        "INVALID_OUTPUT",
        "Supporting department must be bounded text.",
      );
    if (
      !/\s/.test(rule.input_pattern.trim()) &&
      [
        "engineer",
        "designer",
        "manager",
        "product",
        "sales",
        "design",
        "data",
        "support",
      ].includes(fold(rule.input_pattern))
    )
      throw new NormalizationError(
        400,
        "AMBIGUOUS_ROLE",
        "A single ambiguous keyword cannot classify a role. Use a specific phrase.",
      );
  }
  for (const field of ["countries", "regions"])
    if (
      output[field] !== undefined &&
      (!Array.isArray(output[field]) ||
        (output[field] as unknown[]).length > 30 ||
        !(output[field] as unknown[]).every(
          (v) => typeof v === "string" && v.length <= 80,
        ))
    )
      throw new NormalizationError(
        400,
        "INVALID_OUTPUT",
        "Eligibility lists must contain bounded text values.",
      );
  if (rule.category === "remote_eligibility") {
    const countries = (output.countries ?? []) as unknown[],
      regions = (output.regions ?? []) as unknown[];
    if (
      (value === "country_restricted" && !countries.length) ||
      (value === "region_restricted" && !regions.length) ||
      (value === "worldwide" && (countries.length || regions.length))
    )
      throw new NormalizationError(
        400,
        "INVALID_OUTPUT",
        "Restricted eligibility needs explicit countries or regions; worldwide cannot include restrictions.",
      );
  }
  const duplicate = snapshot.rules.find(
    (other) =>
      other.id !== rule.id &&
      other.category === rule.category &&
      other.match_type === rule.match_type &&
      fold(other.input_pattern) === fold(rule.input_pattern),
  );
  if (duplicate)
    throw new NormalizationError(
      409,
      "DUPLICATE_RULE",
      "This matching pattern already exists. Edit the existing rule.",
    );
  if (rule.is_enabled) {
    const candidates = new RuleEngine({
      ...snapshot,
      rules: [...snapshot.rules.filter((r) => r.id !== rule.id), rule],
    }).matches(rule.category, rule.input_pattern);
    if (
      candidates.some(
        (other) =>
          other.id !== rule.id &&
          other.priority === rule.priority &&
          JSON.stringify(other.normalized_output) !==
            JSON.stringify(rule.normalized_output),
      )
    )
      throw new NormalizationError(
        409,
        "RULE_CONFLICT",
        "Overlapping rules with different outputs need distinct priorities.",
      );
  }
}
type Matcher = { rule: NormalizationRule; test: (input: string) => boolean };
export class RuleEngine {
  readonly snapshot: RuleSnapshot;
  private exact = new Map<string, NormalizationRule[]>();
  private matchers = new Map<RuleCategory, Matcher[]>();
  private expressions = new Map<string, ReturnType<typeof restrictedRegex>>();
  constructor(snapshot: RuleSnapshot) {
    this.snapshot = snapshot;
    if (snapshot.rules.length > 2000)
      throw new NormalizationError(
        413,
        "RULE_LIMIT",
        "A configuration supports at most 2,000 rules.",
      );
    for (const rule of snapshot.rules.filter((r) => r.is_enabled)) {
      const pattern = fold(rule.input_pattern);
      if (rule.match_type === "exact") {
        const key = rule.category + ":" + pattern;
        this.exact.set(key, [...(this.exact.get(key) ?? []), rule]);
        continue;
      }
      const re =
        rule.match_type === "regex"
          ? restrictedRegex(rule.input_pattern)
          : null;
      if (re) this.expressions.set(rule.id, re);
      const test = re
        ? (input: string) => re.test(input)
        : (input: string) => {
            let index = input.indexOf(pattern);
            while (index >= 0) {
              const before = input[index - 1],
                after = input[index + pattern.length];
              if (
                (!before || !/[\p{L}\p{N}_]/u.test(before)) &&
                (!after || !/[\p{L}\p{N}_]/u.test(after))
              )
                return true;
              index = input.indexOf(pattern, index + 1);
            }
            return false;
          };
      this.matchers.set(rule.category, [
        ...(this.matchers.get(rule.category) ?? []),
        { rule, test },
      ]);
    }
  }
  replace(rule: NormalizationRule, text: string) {
    const value = String(rule.normalized_output.value);
    if (rule.match_type === "regex")
      return this.expressions
        .get(rule.id)!
        .matcher(text)
        .replaceAll(() => value);
    const index = fold(text).indexOf(fold(rule.input_pattern));
    return index < 0
      ? text
      : text.slice(0, index) +
          value +
          text.slice(index + rule.input_pattern.length);
  }
  matches(category: RuleCategory, input: string) {
    const text = fold(input.slice(0, 4000));
    return [
      ...(this.exact.get(category + ":" + text) ?? []),
      ...(this.matchers.get(category) ?? [])
        .filter((m) => m.test(text))
        .map((m) => m.rule),
    ].sort(
      (a, b) =>
        b.priority - a.priority ||
        (a.match_type === "exact" ? -1 : 0) -
          (b.match_type === "exact" ? -1 : 0) ||
        b.input_pattern.length - a.input_pattern.length ||
        a.id.localeCompare(b.id, "en"),
    );
  }
  resolve(category: RuleCategory, input: string) {
    const matches = this.matches(category, input),
      top = matches[0];
    const conflict =
      !!top &&
      matches.some(
        (other) =>
          other.priority === top.priority &&
          (top.match_type !== "exact" || other.match_type === "exact") &&
          JSON.stringify(other.normalized_output) !==
            JSON.stringify(top.normalized_output),
      );
    return { rule: conflict ? null : (top ?? null), matches, conflict };
  }
}
