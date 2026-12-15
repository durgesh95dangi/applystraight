import type {
  NormalizationInput,
  Workplace,
  Eligibility,
  NormalizedLocation,
  NormalizedJob,
} from "../../src/shared/normalization.ts";
import type { RuleEngine } from "./rules.ts";
export function normalizeEmploymentType(
  raw: string | null | undefined,
  rules: RuleEngine,
) {
  const text = (raw ?? "").replace(/([a-z])([A-Z])/g, "$1 $2");
  const result = rules.resolve("employment", text),
    contract = rules.resolve("contract", text);
  const type = (result.rule?.normalized_output.value ??
    "unknown") as NormalizedJob["employment_type"];
  return {
    employment_type: type,
    working_hours_type: (type === "full_time" || type === "part_time"
      ? type
      : "unknown") as NormalizedJob["working_hours_type"],
    contract_type: (contract.rule?.normalized_output.value ??
      "unknown") as NormalizedJob["contract_type"],
    ids: [result.rule?.id, contract.rule?.id].filter(
      (id): id is string => !!id,
    ),
    conflict: result.conflict || contract.conflict,
  };
}
const TITLE_REMOTE =
  /(?:^|[\s([{\-–—,/|:])(?:100\s*%\s*|fully\s+|full\s+|all\s+)?remote\b/i;
const TITLE_NOT_REMOTE =
  /\b(?:non|not|no)[\s-]+remote\b|\bremote[\s-]+(?:option|options|possible|eligible|friendly)\b|\bhybrid\b|\bon[\s-]?site\b|\bremote[\s-]+(?:sensing|monitoring|patient|pilot|piloted|operated|control|access|surgery|desktop)\b/i;
const DESCRIPTION_REMOTE =
  /\b(?:100\s*%\s*remote|this\s+(?:position|role|job|opportunity)\s+(?:is|will\s+be)\s+(?:100\s*%\s+|fully\s+)?remote)\b/i;
const DESCRIPTION_NOT_REMOTE =
  /\b(?:not\s+(?:a\s+)?remote|non[\s-]remote|remote\s+work\s+is\s+not\s+(?:permitted|allowed)|no\s+remote\s+work)\b/i;

/** A clear "this job is remote" statement in the title or description. */
export function remoteStatement(
  title: string | null | undefined,
  description: string,
): { source: string; evidence: string } | null {
  const t = title ?? "";
  if (TITLE_REMOTE.test(t) && !TITLE_NOT_REMOTE.test(t))
    return { source: "title", evidence: t };
  if (
    DESCRIPTION_REMOTE.test(description) &&
    !DESCRIPTION_NOT_REMOTE.test(description)
  ) {
    const match = description.match(DESCRIPTION_REMOTE);
    return { source: "explicit description", evidence: match?.[0] ?? "remote" };
  }
  return null;
}
export function normalizeWorkplaceType(
  input: NormalizationInput,
  description: string,
  rules: RuleEngine,
) {
  const metadata = (input.source_metadata ?? [])
    .filter(
      (m) =>
        typeof m.name === "string" &&
        /^(workplace|workplace type|workplace_type)$/i.test(m.name),
    )
    .map((m) => (typeof m.value === "string" ? m.value : ""))
    .join(" ");
  const titleHint =
    /^(?:fully )?remote\b|\((?:fully )?remote\)|\bremote\s*$/i.test(input.title)
      ? input.title
      : "";
  const evidence = [
    input.workplace_type_raw ?? "",
    metadata,
    [titleHint, input.location_raw].filter(Boolean).join(" "),
  ];
  const explicit =
    /\b(?:this (?:position|role|job) (?:is|will be) (?:fully )?remote|fully remote position|work from home position)\b/i.test(
      description,
    )
      ? "Remote"
      : /\bthis (?:position|role|job) is hybrid\b/i.test(description)
        ? "Hybrid"
        : /\bthis (?:position|role|job) is on[- ]?site\b/i.test(description)
          ? "Onsite"
          : "";
  evidence.push(explicit);
  const matches = evidence.map((text, index) => ({
    text,
    index,
    ...rules.resolve("workplace", text),
  }));
  const first = matches.find((match) => match.rule || match.conflict);
  const negative =
    /\b(?:not remote|remote work is not (?:permitted|allowed)|no remote work)\b/i.test(
      [description, ...evidence].join(" "),
    );
  const conflicts =
    !!first &&
    (first.conflict ||
      matches.some(
        (match) =>
          match.rule &&
          match.rule.normalized_output.value !==
            first.rule?.normalized_output.value,
      ));
  const value: Workplace =
    !first || conflicts || negative
      ? "unknown"
      : (first.rule!.normalized_output.value as Workplace);
  // Dec 14 site review: "Staff Product Designer (100% Remote within Spain)"
  // came through as Hybrid because Ashby's own field said Hybrid. A clear
  // remote statement in the title, or "100% remote" / "this role is remote" in
  // the description, wins over the source field when they disagree and fills
  // a blank workplace. Generic mentions of "remote" in a description do not.
  const textRemote = remoteStatement(input.title, description);
  if (textRemote && value !== "remote")
    return {
      value: "remote" as Workplace,
      ids: [],
      evidence: textRemote.evidence,
      source: textRemote.source,
      conflict: false,
    };
  return {
    value,
    ids: first?.rule ? [first.rule.id] : [],
    evidence: first?.text ?? null,
    source: first
      ? [
          "structured workplace",
          "job metadata",
          "title/location",
          "explicit description",
        ][first.index]
      : "unknown",
    conflict: conflicts || negative,
  };
}
export function normalizeRemoteEligibility(
  input: NormalizationInput,
  workplace: Workplace,
  locations: NormalizedLocation[],
  rules: RuleEngine,
) {
  const text = [input.location_raw, input.workplace_type_raw]
    .filter(Boolean)
    .join(" ");
  const matched = rules.resolve("remote_eligibility", text),
    output = matched.rule?.normalized_output;
  let value: Eligibility = "unknown",
    countries: string[] = [],
    regions: string[] = [];
  if (workplace === "remote") {
    if (matched.rule) {
      value = String(output!.value) as Eligibility;
      countries = (output!.countries ?? []) as string[];
      regions = (output!.regions ?? []) as string[];
    }
    if (value === "unknown") {
      countries = [
        ...new Set(
          locations.map((l) => l.country_code).filter((v): v is string => !!v),
        ),
      ];
      regions = [
        ...new Set(
          locations
            .filter((l) => l.location_type === "region")
            .map((l) => l.state_or_region!)
            .filter(Boolean),
        ),
      ];
      if (/\barea only\b/i.test(text)) value = "location_restricted";
      else if (countries.length) value = "country_restricted";
      else if (regions.length) value = "region_restricted";
    }
    if (
      value === "worldwide" &&
      (locations.some((l) => l.country_code) || regions.length)
    ) {
      value = "unknown";
      countries = [];
      regions = [];
    }
  }
  return {
    value,
    countries,
    regions,
    ids: matched.rule ? [matched.rule.id] : [],
    evidence: text,
  };
}
