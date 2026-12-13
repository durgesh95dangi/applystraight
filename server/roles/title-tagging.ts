import { createHash } from "node:crypto";
import english from "i18n-iso-countries/langs/en.json" with { type: "json" };
import { decodeEntities } from "../normalization/description.ts";
import {
  adjacentRoles,
  roleGroups,
  roleRules,
  type RoleRule,
} from "./role-rules.config.ts";

/**
 * Title cleanup and rule-based role tagging (role-rules.config.ts).
 * Pure functions: no database access, so they run at scrape time, in the
 * backfill script and in unit tests alike.
 */

export type MatchSource = "rule" | "ai" | "none";
export type RuleStatus = "matched" | "none" | "multiple";

/** Version of the rule file; stored with each tag so edits trigger a re-tag. */
export const RULES_VERSION = createHash("sha256")
  .update(JSON.stringify({ roleRules, roleGroups }))
  .digest("hex")
  .slice(0, 16);

/** Lowercase, NFKC, and turn every symbol except + and # into a space. */
export function normalizeText(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const PLACE_WORDS = new Set(
  [
    "remote",
    "hybrid",
    "onsite",
    "on site",
    "in office",
    "office",
    "wfh",
    "work from home",
    "anywhere",
    "worldwide",
    "global",
    "emea",
    "apac",
    "latam",
    "americas",
    "europe",
    "asia",
    "north america",
    "south america",
    "middle east",
    "africa",
    "usa",
    "us",
    "uk",
    "uae",
    "eu",
    "ksa",
    "anz",
    "nordics",
    "dach",
    "benelux",
    // Cities and states that often follow a job title.
    "bengaluru",
    "bangalore",
    "mumbai",
    "pune",
    "hyderabad",
    "chennai",
    "delhi",
    "new delhi",
    "gurgaon",
    "gurugram",
    "noida",
    "kolkata",
    "ahmedabad",
    "jaipur",
    "kochi",
    "trivandrum",
    "thiruvananthapuram",
    "coimbatore",
    "indore",
    "chandigarh",
    "mohali",
    "ncr",
    "london",
    "manchester",
    "edinburgh",
    "dublin",
    "berlin",
    "munich",
    "hamburg",
    "amsterdam",
    "paris",
    "madrid",
    "barcelona",
    "lisbon",
    "warsaw",
    "krakow",
    "prague",
    "stockholm",
    "copenhagen",
    "oslo",
    "helsinki",
    "zurich",
    "vienna",
    "milan",
    "new york",
    "nyc",
    "san francisco",
    "sf",
    "bay area",
    "seattle",
    "austin",
    "boston",
    "chicago",
    "los angeles",
    "la",
    "denver",
    "atlanta",
    "miami",
    "toronto",
    "vancouver",
    "montreal",
    "singapore",
    "tokyo",
    "sydney",
    "melbourne",
    "dubai",
    "abu dhabi",
    "riyadh",
    "tel aviv",
    "sao paulo",
    "mexico city",
    "manila",
    "jakarta",
    "kuala lumpur",
    "bangkok",
    "ho chi minh city",
    "hong kong",
    "shanghai",
    "beijing",
    "seoul",
    "karnataka",
    "maharashtra",
    "telangana",
    "tamil nadu",
    "haryana",
    "california",
    "texas",
    "washington",
    "ny",
    "ca",
    "tx",
    "wa",
  ].map(normalizeText),
);
for (const names of Object.values(english.countries))
  for (const name of Array.isArray(names) ? names : [names])
    PLACE_WORDS.add(normalizeText(name));

const PLACE_FILLER =
  /\b(based|in|or|and|only|first|friendly|location|locations|multiple|any|from|of|the)\b/g;

/** True when a title fragment is only a place or a work mode ("Remote, India"). */
export function isPlaceLike(fragment: string) {
  const text = normalizeText(fragment);
  if (!text) return true;
  if (/^(remote|hybrid|onsite|on site|wfh)\b/.test(text)) return true;
  const rest = text.replace(PLACE_FILLER, " ").replace(/\s+/g, " ").trim();
  if (!rest) return true;
  if (PLACE_WORDS.has(rest)) return true;
  // "Bengaluru India", "London UK": every word belongs to a known place name.
  const words = rest.split(" ");
  let i = 0;
  while (i < words.length) {
    let found = false;
    for (let len = Math.min(4, words.length - i); len >= 1; len--)
      if (PLACE_WORDS.has(words.slice(i, i + len).join(" "))) {
        i += len;
        found = true;
        break;
      }
    if (!found) return false;
  }
  return true;
}

/** Bracket notes that never carry the role: work mode, contract, gender marker. */
function isNoiseNote(inner: string) {
  const text = normalizeText(inner);
  return (
    isPlaceLike(inner) ||
    /^(m f d|f m d|m w d|w m d|f m x|m f x|all genders|h f|f h)$/.test(text) ||
    /\b(contract|temporary|temp|fixed term|full time|part time|permanent|freelance|internship|months?|maternity|cover|req|requisition|job id|ref)\b/.test(
      text,
    ) ||
    /^[a-z]*\d{3,}[a-z\d ]*$/.test(text) ||
    SENIORITY_ONLY.test(text)
  );
}

const SENIORITY_WORDS =
  "senior|sr|snr|junior|jr|principal|staff|lead|mid|entry|ii|iii|iv|vi";
const SENIORITY_ONLY = new RegExp(`^((${SENIORITY_WORDS}|i|v|[1-6])\\s*)+$`);
/** Phrases whose seniority-looking word is part of the job name. */
const PROTECTED = [
  "lead generation",
  "lead gen",
  "principal investigator",
  "staff nurse",
  "staff accountant",
];

/** Remove seniority from normalized text (also applied to rule terms). */
export function stripSeniority(text: string) {
  let value = ` ${text} `;
  const kept: string[] = [];
  PROTECTED.forEach((phrase, index) => {
    if (value.includes(` ${phrase} `)) {
      kept.push(phrase);
      value = value.replaceAll(` ${phrase} `, ` \u0001${index} `);
    }
  });
  value = value
    .replace(new RegExp(` (?:${SENIORITY_WORDS})(?= )`, "g"), " ")
    .replace(/ level [1-6](?= )/g, " ")
    // "Designer I", "Engineer 2": a lone numeral only at the end.
    .replace(/ (?:i|v|[1-6])\s*$/g, " ")
    .replace(/^ associate (?=\S+ \S)/, " ");
  PROTECTED.forEach((phrase, index) => {
    value = value.replaceAll(`\u0001${index}`, phrase);
  });
  return value.replace(/\s+/g, " ").trim();
}

/**
 * Normalise a job title for matching: decode entities, lowercase, drop
 * seniority (Sr, Senior, Lead, II, III...), locations, work mode and bracket
 * notes, requisition numbers and extra symbols. A bracket that names the job
 * ("Designer (UI/UX)") is kept as plain words.
 */
export function cleanTitle(raw: string) {
  let title = decodeEntities(String(raw ?? ""))
    .normalize("NFKC")
    .replace(/<[^>]*>/g, " ")
    .toLowerCase();
  // Requisition ids and similar codes ("R-10234", "JR12345", "#4821").
  title = title.replace(
    /(?:^|\s)#?[a-z]{0,4}[-_]?\d{3,}[a-z\d-]*(?=\s|$|[,)\]])/g,
    " ",
  );
  title = title.replace(/[([{]([^)\]}]*)[)\]}]/g, (_, inner: string) =>
    isNoiseNote(inner) ? " " : ` ${inner} `,
  );
  // Fragments after a separator are dropped when they are only a place.
  const parts = title
    .split(/\s+[-–—|@:•·]\s+|\s*[|•·]\s*|\s*,\s*|\s+\/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const kept = parts.filter(
    (part, index) => index === 0 || (!isPlaceLike(part) && !isNoiseNote(part)),
  );
  return stripSeniority(normalizeText(kept.join(" ")));
}

/** A rule term prepared exactly like a cleaned title. */
export function prepareTerm(term: string) {
  return stripSeniority(normalizeText(term));
}

export type CompiledRole = {
  id: string;
  name: string;
  include: string[];
  exclude: string[];
  group: string | null;
};
export type CompiledRules = {
  roles: CompiledRole[];
  byId: Map<string, CompiledRole>;
  version: string;
};

export type RoleSource = {
  id: string;
  name: string;
  aliases?: string[];
};

const groupOf = new Map<string, string>();
for (const [group, ids] of Object.entries(roleGroups))
  for (const id of ids) groupOf.set(id, group);

/**
 * Build the matcher. roles: the enabled roles in the database (or, in tests,
 * the config itself). Config roles add the database aliases to their include
 * terms; roles missing from the config fall back to their name and aliases;
 * config roles missing from the database are ignored.
 */
export function compileRules(
  roles?: RoleSource[],
  config: Record<string, RoleRule> = roleRules,
): CompiledRules {
  const source: RoleSource[] =
    roles ??
    Object.entries(config).map(([id, rule]) => ({ id, name: rule.name }));
  const compiled = source.map((role) => {
    const rule = config[role.id];
    // Config roles use their curated terms plus any job titles an admin
    // attached in Job Intelligence (role_aliases); the config's exclude terms
    // still rule matches out. Other roles use their name and those titles.
    // Attached titles are whole job titles, so they are cleaned exactly like
    // incoming titles (codes, places, seniority removed); curated terms are
    // phrases and only get prepareTerm.
    const terms = (rule ? rule.include : [role.name]).map(prepareTerm);
    const titles = (role.aliases ?? []).map(cleanTitle);
    return {
      id: role.id,
      name: rule?.name ?? role.name,
      include: [...new Set([...terms, ...titles].filter(Boolean))],
      exclude: [
        ...new Set((rule?.exclude ?? []).map(prepareTerm).filter(Boolean)),
      ],
      group: groupOf.get(role.id) ?? null,
    };
  });
  return {
    roles: compiled,
    byId: new Map(compiled.map((role) => [role.id, role])),
    version: RULES_VERSION,
  };
}

function hasPhrase(padded: string, term: string) {
  return padded.includes(` ${term} `);
}

export type RuleCandidate = { role_id: string; term: string; score: number };
export type RuleMatch = {
  status: RuleStatus;
  role_id: string | null;
  /** Roles tied at the best score (status "multiple"), or the one match. */
  tied: string[];
  /** Every role whose include matched and no exclude blocked it. */
  candidates: RuleCandidate[];
  /** Roles whose include matched but an exclude term ruled out. */
  excluded: string[];
};

/** Match an already cleaned title. Exclude wins; the longest term wins. */
export function matchCleanTitle(
  clean: string,
  rules: CompiledRules,
): RuleMatch {
  const padded = ` ${clean} `;
  const candidates: RuleCandidate[] = [];
  const excluded: string[] = [];
  for (const role of rules.roles) {
    let best: RuleCandidate | null = null;
    for (const term of role.include)
      if (hasPhrase(padded, term) && (!best || term.length > best.score))
        best = { role_id: role.id, term, score: term.length };
    if (!best) continue;
    if (role.exclude.some((term) => hasPhrase(padded, term))) {
      excluded.push(role.id);
      continue;
    }
    candidates.push(best);
  }
  candidates.sort(
    (a, b) => b.score - a.score || a.role_id.localeCompare(b.role_id),
  );
  if (!candidates.length)
    return { status: "none", role_id: null, tied: [], candidates, excluded };
  const top = candidates.filter((c) => c.score === candidates[0].score);
  const groups = new Set(
    top.map((c) => rules.byId.get(c.role_id)?.group ?? `role:${c.role_id}`),
  );
  if (groups.size > 1)
    return {
      status: "multiple",
      role_id: null,
      tied: top.map((c) => c.role_id),
      candidates,
      excluded,
    };
  // Same group (or one role): keep the role order from the group definition.
  const group = rules.byId.get(top[0].role_id)?.group;
  const order = group ? roleGroups[group] : [];
  const own = (c: RuleCandidate) =>
    c.term === prepareTerm(rules.byId.get(c.role_id)?.name ?? "") ? 0 : 1;
  const chosen = [...top].sort(
    (a, b) =>
      own(a) - own(b) ||
      (order.indexOf(a.role_id) + 1 || 99) -
        (order.indexOf(b.role_id) + 1 || 99) ||
      a.role_id.localeCompare(b.role_id),
  )[0];
  return {
    status: "matched",
    role_id: chosen.role_id,
    tied: [chosen.role_id],
    candidates,
    excluded,
  };
}

export type TitleTag = RuleMatch & { title_clean: string };

/** Clean a raw title and match it against the role rules. */
export function tagTitle(raw: string, rules: CompiledRules): TitleTag {
  const title_clean = cleanTitle(raw);
  return { title_clean, ...matchCleanTitle(title_clean, rules) };
}

/** Roles shown by default for a chosen role: the role plus its group. */
export function sameRoleIds(roleIds: Iterable<string>) {
  const result = new Set<string>();
  for (const id of roleIds) {
    result.add(id);
    const group = groupOf.get(id);
    if (group) for (const member of roleGroups[group]) result.add(member);
  }
  return result;
}

/**
 * Opt-in adjacent roles for chosen roles: config adjacentRoles for each
 * chosen role, plus extra pairs (enabled role_relationships rows). Never
 * includes a role that is already shown by default.
 */
export function adjacentRoleIds(
  roleIds: string[],
  extra: { role_id: string; related_role_id: string }[] = [],
) {
  const same = sameRoleIds(roleIds);
  const result = new Set<string>();
  for (const id of roleIds) {
    for (const adjacent of adjacentRoles[id] ?? []) result.add(adjacent);
    for (const row of extra)
      if (row.role_id === id) result.add(row.related_role_id);
  }
  for (const id of same) result.delete(id);
  return result;
}
