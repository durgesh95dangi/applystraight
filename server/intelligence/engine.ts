import { createHash } from "node:crypto";
import { sanitizeDescription } from "../normalization/description.ts";
import type {
  ClassificationInput,
  ClassificationResult,
  IntelligenceConfig,
  IntelligenceRow,
  Candidate,
  SkillEvidence,
} from "../../src/shared/intelligence.ts";
export function normalizedText(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#.]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function normalizeTitle(title: string) {
  let seniority: string | null = null;
  let value = normalizedText(title)
    .replace(/\bsr\.?(?=\s|$)/g, "senior")
    .replace(/\bjr\.?(?=\s|$)/g, "junior");
  if (!/^(lead generation|principal investigator|staff nurse)\b/.test(value))
    value = value.replace(
      /^(junior|senior|staff|principal|lead)\s+/,
      (match, level: string) => {
        seniority = level;
        return match ? "" : match;
      },
    );
  value = value.replace(
    /\s+(?:level\s+)?(i{1,3}|iv|[1-6])$/i,
    (_, level: string) => {
      seniority ??= "level " + level.toUpperCase();
      return "";
    },
  );
  return { title: value.trim(), seniority };
}
export function phrase(text: string, term: string) {
  return phraseNormalized(
    " " + normalizedText(text) + " ",
    normalizedText(term),
  );
}
function phraseNormalized(hay: string, needle: string) {
  if (!needle) return false;
  let pos = hay.indexOf(needle);
  while (pos >= 0) {
    const before = hay[pos - 1] ?? " ",
      after = hay[pos + needle.length] ?? " ";
    if (!/[\p{L}\p{N}+#]/u.test(before) && !/[\p{L}\p{N}+#]/u.test(after))
      return true;
    pos = hay.indexOf(needle, pos + 1);
  }
  return false;
}
export function cleanInput(input: ClassificationInput): ClassificationInput {
  return {
    ...input,
    description: sanitizeDescription(input.description ?? "").text ?? "",
  };
}
export function fingerprint(input: ClassificationInput) {
  return createHash("sha256")
    .update(JSON.stringify(cleanInput(input)))
    .digest("hex");
}
function contextMatches(text: string, context: unknown) {
  return (
    !context ||
    String(context)
      .split("|")
      .some((term) => phrase(text, term))
  );
}
export function extractSkills(
  input: ClassificationInput,
  config: IntelligenceConfig,
): SkillEvidence[] {
  const fields = [
    ["title", input.title],
    ["description", input.description ?? ""],
    ["department", input.department ?? ""],
  ].map(([source, text]) => ({
    source,
    text,
    hay: " " + normalizedText(text) + " ",
  }));
  const evidence: SkillEvidence[] = [];
  for (const skill of config.skills.filter((s) => s.is_enabled)) {
    const aliases = [
      { name: skill.name, context: skill.context },
      ...config.skill_aliases.filter(
        (a) => a.is_enabled && a.skill_id === skill.id,
      ),
    ];
    const found: SkillEvidence["evidence"] = [];
    let requirement: SkillEvidence["requirement"] = "unspecified";
    for (const { source, text, hay } of fields)
      for (const alias of aliases) {
        const term = String(alias.name),
          ambiguous = /^(go|r|react|js)$/i.test(term);
        if (
          !phraseNormalized(hay, normalizedText(term)) ||
          !contextMatches(text, alias.context || skill.context)
        )
          continue;
        if (
          /^go$/i.test(term) &&
          !/\bgo\s+(programming|language|developer|engineer)\b|\b(programming|languages?|experience|proficiency|written|coding|knowledge)\s+(?:in\s+|with\s+|of\s+)?go\b|\b(golang|python\s*[,/]\s*go|go\s*[,/]\s*(python|java|rust))\b/i.test(
            text,
          )
        )
          continue;
        if (
          /^r$/i.test(term) &&
          !/\br\s+(programming|language|statistics|statistical)\b|\b(programming|statistics|proficiency|coding)\s+(?:in\s+|with\s+)?r\b|\b(python\s*[,/]\s*r|r\s*[,/]\s*python)\b/i.test(
            text,
          )
        )
          continue;
        if (
          /^react$/i.test(term) &&
          /\breact\s+(to|when|quickly|accordingly)\b/i.test(text)
        )
          continue;
        if (
          ambiguous &&
          !phrase(text, "programming") &&
          !phrase(text, "developer") &&
          !phrase(text, "software") &&
          !phrase(text, "framework") &&
          !phrase(text, "statistics") &&
          !phrase(text, "javascript") &&
          !phrase(text, "golang")
        )
          continue;
        const index = text.toLowerCase().indexOf(term.toLowerCase()),
          excerpt = text.slice(
            Math.max(0, index - 100),
            Math.max(0, index) + term.length + 120,
          );
        // A section heading applies only until the next requirement heading.
        const before = text.slice(0, Math.max(0, index)).toLowerCase(),
          headings = [
            ...before.matchAll(
              /\b(required|requirements|must have|preferred|nice to have|bonus)\b/g,
            ),
          ],
          last = headings.at(-1)?.[1];
        const lineStart = text.lastIndexOf("\n", Math.max(0, index)) + 1,
          lineEnd = text.indexOf("\n", Math.max(0, index));
        const line = text.slice(lineStart, lineEnd < 0 ? text.length : lineEnd);
        const local = /\b(preferred|nice to have|bonus)\b/i.test(line)
          ? "preferred"
          : /\b(required|must have)\b/i.test(line)
            ? "required"
            : last && /preferred|nice|bonus/.test(last)
              ? "preferred"
              : last
                ? "required"
                : "unspecified";
        if (local === "required" || requirement === "unspecified")
          requirement = local;
        found.push({ source, alias: term, excerpt });
        break;
      }
    if (found.length)
      evidence.push({
        skill_id: skill.id,
        name: String(skill.name),
        confidence: 95,
        requirement,
        evidence: found,
      });
  }
  return evidence;
}
type Condition = {
  field?: string;
  operator?: string;
  value?: unknown;
  all?: Condition[];
  any?: Condition[];
};
export function validateConditions(
  raw: unknown,
  depth = 0,
): asserts raw is Condition {
  if (depth > 5 || !raw || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("Use condition groups up to five levels.");
  const c = raw as Condition;
  if (c.all || c.any) {
    const entries = c.all ?? c.any;
    if (
      (c.all && c.any) ||
      !Array.isArray(entries) ||
      !entries.length ||
      entries.length > 20
    )
      throw new Error("Choose one nonempty AND or OR group (maximum 20).");
    entries.forEach((v) => validateConditions(v, depth + 1));
    return;
  }
  if (
    ![
      "title",
      "normalized_title",
      "description",
      "department",
      "company",
      "provider",
      "skills",
    ].includes(c.field ?? "") ||
    ![
      "exact",
      "phrase",
      "any",
      "all",
      "not",
      "skill_present",
      "skill_absent",
    ].includes(c.operator ?? "")
  )
    throw new Error("Choose a supported field and operator.");
  if (c.operator?.startsWith("skill_") !== (c.field === "skills"))
    throw new Error("Skill operators require the skills field.");
  const values = Array.isArray(c.value) ? c.value : [c.value];
  if (
    !values.length ||
    values.length > 30 ||
    values.some((v) => typeof v !== "string" || !v.trim() || v.length > 200)
  )
    throw new Error("Supply bounded nonempty condition values.");
}
function condition(
  c: Condition,
  input: ClassificationInput,
  title: string,
  skills: SkillEvidence[],
  availableSkills: Set<string>,
): boolean {
  if (c.all)
    return c.all.every((v) =>
      condition(v, input, title, skills, availableSkills),
    );
  if (c.any)
    return c.any.some((v) =>
      condition(v, input, title, skills, availableSkills),
    );
  const values = (Array.isArray(c.value) ? c.value : [c.value]).map(String),
    text =
      c.field === "normalized_title"
        ? title
        : String(input[c.field as keyof ClassificationInput] ?? "");
  if (c.field === "skills" && values.some((v) => !availableSkills.has(v)))
    return false;
  if (c.operator === "skill_present")
    return values.every((v) => skills.some((s) => s.skill_id === v));
  if (c.operator === "skill_absent")
    return (
      Boolean(input.description && input.description.length >= 200) &&
      values.every((v) => !skills.some((s) => s.skill_id === v))
    );
  if (c.operator === "exact")
    return values.some((v) => normalizedText(text) === normalizedText(v));
  if (c.operator === "not")
    return text.trim().length > 0 && values.every((v) => !phrase(text, v));
  if (c.operator === "all") return values.every((v) => phrase(text, v));
  return values.some((v) => phrase(text, v));
}
export function classify(
  raw: ClassificationInput,
  config: IntelligenceConfig,
): ClassificationResult {
  const input = cleanInput(raw),
    title = normalizeTitle(input.title),
    skills = extractSkills(input, config),
    ids = new Set(skills.map((s) => s.skill_id));
  const candidates: Candidate[] = [];
  let forceReview = false;
  for (const role of config.roles.filter(
    (r) =>
      r.is_enabled &&
      config.categories.some((c) => c.id === r.category_id && c.is_enabled) &&
      (!r.family_id ||
        config.families.some((f) => f.id === r.family_id && f.is_enabled)),
  )) {
    const matches = config.aliases.filter(
      (a) =>
        a.is_enabled &&
        a.role_id === role.id &&
        contextMatches(
          [input.description, input.department].join(" "),
          a.context,
        ) &&
        (a.match_type === "exact"
          ? input.title.toLocaleLowerCase().trim() ===
            String(a.title).toLocaleLowerCase().trim()
          : a.match_type === "phrase"
            ? phrase(title.title, String(a.normalized_title))
            : title.title === a.normalized_title),
    );
    const canonical = normalizeTitle(String(role.name)).title;
    const direct = title.title === canonical,
      canonicalPhrase = !direct && phrase(title.title, canonical);
    let titleScore = direct
        ? 100
        : matches.length
          ? Math.max(
              ...matches.map((a) => (a.match_type === "phrase" ? 85 : 100)),
            )
          : canonicalPhrase
            ? 95
            : 0,
      boost = 0,
      excluded = false,
      assignedRule = false;
    const rules: string[] = [],
      explanation: string[] = [];
    for (const rule of config.rules
      .filter((r) => r.is_enabled && r.role_id === role.id)
      .sort(
        (a, b) =>
          Number(b.priority) - Number(a.priority) || a.id.localeCompare(b.id),
      )) {
      if (
        !condition(
          rule.conditions as Condition,
          input,
          title.title,
          skills,
          new Set(config.skills.filter((s) => s.is_enabled).map((s) => s.id)),
        )
      )
        continue;
      rules.push(rule.id);
      for (const action of rule.actions as { type: string; value?: number }[]) {
        if (action.type === "assign") {
          titleScore = Math.max(titleScore, 100);
          assignedRule = true;
        }
        if (action.type === "increase") boost += action.value ?? 0;
        if (action.type === "reduce") boost -= action.value ?? 0;
        if (action.type === "exclude") excluded = true;
        if (action.type === "review") forceReview = true;
      }
    }
    // Shared skills never create a role candidate without title or explicit rule evidence.
    if (!titleScore && !rules.length) continue;
    const profile = config.role_skills.filter(
        (s) => s.is_enabled && s.role_id === role.id,
      ),
      positive = profile.filter(
        (s) => s.indicator !== "negative" && ids.has(String(s.skill_id)),
      ),
      negative = profile.filter(
        (s) => s.indicator === "negative" && ids.has(String(s.skill_id)),
      );
    const positiveWeight = positive.reduce(
        (sum, s) =>
          sum + Number(s.weight) * (s.indicator === "supporting" ? 0.5 : 1),
        0,
      ),
      negativeWeight = negative.reduce((sum, s) => sum + Number(s.weight), 0);
    const missing = profile
      .filter(
        (s) =>
          s.mandatory &&
          s.indicator !== "negative" &&
          !ids.has(String(s.skill_id)) &&
          Boolean(input.description) &&
          input.description!.length >= 200,
      )
      .map((s) => String(s.skill_id));
    const cfg = { ...config.settings, ...((role.settings as object) ?? {}) },
      skillScore = Math.min(100, positiveWeight / 2);
    let score =
      (titleScore * cfg.title_weight) / 100 +
      (skillScore * cfg.skill_weight) / 100 -
      negativeWeight * 0.3;
    if (titleScore === 100 && !negative.length && !missing.length)
      score = Math.max(score, cfg.review_threshold + 5);
    score += boost;
    if (missing.length) {
      score -= 20;
      forceReview = true;
    }
    score = Math.max(0, Math.min(100, Math.round(score)));
    if (direct || canonicalPhrase || matches.length)
      explanation.push("Title supports this profession.");
    if (assignedRule)
      explanation.push("An administrator rule assigns this role.");
    if (negative.length)
      explanation.push("Negative skill evidence reduces confidence.");
    if (excluded) explanation.push("An explicit rule excludes this role.");
    candidates.push({
      role_id: role.id,
      name: String(role.name),
      score,
      title_score: titleScore,
      rule_adjustment: boost,
      aliases: matches
        .sort(
          (a, b) =>
            Number(b.priority) - Number(a.priority) || a.id.localeCompare(b.id),
        )
        .map((a) => a.id),
      rules,
      positive: positive.map((s) => String(s.skill_id)),
      negative: negative.map((s) => String(s.skill_id)),
      excluded,
      mandatory_missing: missing,
      explanation,
    });
  }
  const strong = candidates.filter((c) => !c.excluded && c.title_score >= 95);
  if (
    strong.length === 1 &&
    !strong[0].negative.length &&
    !strong[0].mandatory_missing.length
  )
    strong[0].score = Math.max(
      0,
      Math.min(
        100,
        Math.max(
          strong[0].score - strong[0].rule_adjustment,
          Math.min(
            100,
            Number(
              (
                config.roles.find((r) => r.id === strong[0].role_id)
                  ?.settings as IntelligenceRow
              )?.review_threshold ?? config.settings.review_threshold,
            ) + 5,
          ),
        ) + strong[0].rule_adjustment,
      ),
    );
  candidates.sort(
    (a, b) => b.score - a.score || a.role_id.localeCompare(b.role_id),
  );
  const eligible = candidates.filter(
      (c) =>
        !c.excluded &&
        c.title_score > 0 &&
        c.score >=
          Number(
            (
              config.roles.find((r) => r.id === c.role_id)
                ?.settings as IntelligenceRow
            )?.assign_threshold ?? config.settings.assign_threshold,
          ),
    ),
    first = eligible[0];
  const ambiguous =
    eligible.length > 1 &&
    first.score - eligible[1].score < config.settings.ambiguity_margin;
  const assigned = eligible
    .filter(
      (c, i) =>
        i === 0 ||
        (c.score >= config.settings.secondary_threshold &&
          c.title_score === 100),
    )
    .map((c, i) => ({ ...c, is_primary: i === 0 }));
  const status = !first
    ? "unclassified"
    : ambiguous ||
        forceReview ||
        first.score <
          Number(
            (
              config.roles.find((r) => r.id === first.role_id)
                ?.settings as IntelligenceRow
            )?.review_threshold ?? config.settings.review_threshold,
          )
      ? "review"
      : "classified";
  return {
    normalized_title: title.title,
    seniority: title.seniority,
    skills,
    candidates,
    assigned,
    status,
    explanation:
      status === "classified"
        ? "Supported title and contextual evidence."
        : ambiguous
          ? "Competing professions need administrator review."
          : !first
            ? "No supported profession met the assignment threshold."
            : "Evidence requires administrator review.",
    taxonomy_version: config.version,
    rule_versions: Object.fromEntries(
      config.rules
        .filter((r) => candidates.some((c) => c.rules.includes(r.id)))
        .map((r) => [r.id, Number(r.version)]),
    ),
    method: "deterministic-v1",
  };
}
export function eligibleRoles(
  config: IntelligenceConfig,
  preferences: string[],
) {
  const result = new Map<string, number>();
  const active = (role: IntelligenceRow) =>
    role.is_enabled &&
    config.categories.some((c) => c.id === role.category_id && c.is_enabled) &&
    (!role.family_id ||
      config.families.some((f) => f.id === role.family_id && f.is_enabled));
  for (const id of preferences) {
    const role = config.roles.find(
      (r) => r.id === id && active(r) && r.onboarding_enabled,
    );
    if (!role) continue;
    result.set(id, 100);
    const threshold = Number(
      (role.settings as IntelligenceRow)?.related_threshold ?? 70,
    );
    for (const rel of config.relationships.filter(
      (r) =>
        r.role_id === id &&
        r.is_enabled &&
        Number(r.weight) >= threshold &&
        config.roles.some((t) => t.id === r.related_role_id && active(t)),
    ))
      result.set(
        String(rel.related_role_id),
        Math.max(
          result.get(String(rel.related_role_id)) ?? 0,
          Number(rel.weight),
        ),
      );
  }
  return result;
}
