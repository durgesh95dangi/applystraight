export type IntelligenceRow = Record<string, unknown> & {
  id: string;
  name?: string;
  is_enabled?: boolean;
};
export type ClassificationInput = {
  title: string;
  description?: string;
  department?: string;
  company?: string;
  provider?: string;
};
export type SkillEvidence = {
  skill_id: string;
  name: string;
  confidence: number;
  requirement: "required" | "preferred" | "unspecified";
  evidence: { source: string; alias: string; excerpt: string }[];
};
export type Candidate = {
  role_id: string;
  name: string;
  score: number;
  title_score: number;
  rule_adjustment: number;
  aliases: string[];
  rules: string[];
  positive: string[];
  negative: string[];
  excluded: boolean;
  mandatory_missing: string[];
  explanation: string[];
};
export type ClassificationResult = {
  normalized_title: string;
  seniority: string | null;
  skills: SkillEvidence[];
  candidates: Candidate[];
  assigned: (Candidate & { is_primary: boolean })[];
  status: "classified" | "review" | "unclassified" | "manual";
  explanation: string;
  taxonomy_version: number;
  rule_versions: Record<string, number>;
  method: string;
};
export type IntelligenceConfig = {
  version: number;
  settings: {
    title_weight: number;
    skill_weight: number;
    assign_threshold: number;
    review_threshold: number;
    ambiguity_margin: number;
    secondary_threshold: number;
    batch_size: number;
    max_attempts: number;
  };
  categories: IntelligenceRow[];
  families: IntelligenceRow[];
  roles: IntelligenceRow[];
  aliases: IntelligenceRow[];
  relationships: IntelligenceRow[];
  skill_categories: IntelligenceRow[];
  skills: IntelligenceRow[];
  skill_aliases: IntelligenceRow[];
  role_skills: IntelligenceRow[];
  rules: IntelligenceRow[];
};
export const intelligenceKinds = [
  "categories",
  "families",
  "roles",
  "aliases",
  "relationships",
  "skill_categories",
  "skills",
  "skill_aliases",
  "role_skills",
  "rules",
] as const;
export type IntelligenceKind = (typeof intelligenceKinds)[number];
export const intelligenceTables: Record<IntelligenceKind, string> = {
  categories: "job_categories",
  families: "role_families",
  roles: "job_roles",
  aliases: "role_aliases",
  relationships: "role_relationships",
  skill_categories: "skill_categories",
  skills: "skills",
  skill_aliases: "skill_aliases",
  role_skills: "role_skills",
  rules: "classification_rules",
};
export type IntelligenceField = {
  name: string;
  type?: "text" | "number" | "boolean" | "json" | "textarea";
  required?: boolean;
  relation?: IntelligenceKind;
  options?: string[];
};
const name: IntelligenceField = { name: "name", required: true },
  slugField: IntelligenceField = { name: "slug", required: true },
  description: IntelligenceField = { name: "description", type: "textarea" },
  enabled: IntelligenceField = { name: "is_enabled", type: "boolean" };
export const intelligenceFields: Record<IntelligenceKind, IntelligenceField[]> =
  {
    categories: [
      name,
      slugField,
      description,
      enabled,
      { name: "display_order", type: "number" },
    ],
    families: [
      name,
      slugField,
      { name: "category_id", relation: "categories", required: true },
      description,
      enabled,
    ],
    roles: [
      name,
      slugField,
      { name: "category_id", relation: "categories", required: true },
      { name: "family_id", relation: "families", required: true },
      description,
      enabled,
      { name: "onboarding_enabled", type: "boolean" },
      { name: "import_enabled", type: "boolean" },
      { name: "settings", type: "json" },
    ],
    aliases: [
      { name: "role_id", relation: "roles", required: true },
      { name: "title", required: true },
      { name: "match_type", options: ["exact", "normalized", "phrase"] },
      { name: "context" },
      { name: "priority", type: "number" },
      enabled,
    ],
    relationships: [
      { name: "role_id", relation: "roles", required: true },
      { name: "related_role_id", relation: "roles", required: true },
      { name: "weight", type: "number" },
      description,
      enabled,
    ],
    skill_categories: [name, slugField, description, enabled],
    skills: [
      name,
      slugField,
      { name: "category_id", relation: "skill_categories", required: true },
      description,
      {
        name: "skill_type",
        options: ["technical", "method", "tool", "interpersonal", "industry"],
      },
      { name: "context" },
      enabled,
    ],
    skill_aliases: [
      { name: "skill_id", relation: "skills", required: true },
      name,
      { name: "context" },
      enabled,
    ],
    role_skills: [
      { name: "role_id", relation: "roles", required: true },
      { name: "skill_id", relation: "skills", required: true },
      { name: "indicator", options: ["core", "supporting", "negative"] },
      { name: "weight", type: "number" },
      { name: "mandatory", type: "boolean" },
      enabled,
    ],
    rules: [
      name,
      description,
      { name: "role_id", relation: "roles", required: true },
      { name: "priority", type: "number" },
      { name: "conditions", type: "json", required: true },
      { name: "actions", type: "json", required: true },
      enabled,
    ],
  };
