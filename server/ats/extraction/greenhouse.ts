import {
  publicationTimestamp,
  validateTimestamp,
} from "../../normalization/values.ts";
import { ProviderError } from "../http.ts";
import type { ExtractionAdapter, SourceObject } from "./types.ts";

function object(value: unknown): value is SourceObject {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function identifier(value: unknown) {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0)
    return String(value);
  return typeof value === "string" && /^[1-9]\d{0,31}$/.test(value)
    ? value
    : null;
}
function sourceLink(value: unknown) {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    !/^https?:\/\//i.test(value) ||
    /[\s\\\u0000-\u001f]/.test(value)
  )
    return null;
  try {
    const url = new URL(value);
    return !url.username && !url.password ? value : null;
  } catch {
    return null;
  }
}
const entities: Readonly<Record<string, string>> = {
  amp: "&",
  quot: '"',
  lt: "<",
  gt: ">",
  apos: "'",
  nbsp: " ",
};
function decode(text: string) {
  return text.replace(
    /&(#x[0-9a-f]{1,6}|#\d{1,7}|amp|quot|lt|gt|apos|nbsp);/gi,
    (original, key: string) => {
      if (key[0] !== "#") return entities[key.toLowerCase()] ?? original;
      const n =
        key[1].toLowerCase() === "x"
          ? parseInt(key.slice(2), 16)
          : Number(key.slice(1));
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff)
        ? String.fromCodePoint(n)
        : "";
    },
  );
}
// This is a plain-text projection. Consumers must render it as a text node.
function descriptionText(html: string) {
  let hidden: string | null = null;
  const visible = decode(html).replace(
    /<\/?[a-z!][^<>]*>|[^<>]+|[<>]/gi,
    (token) => {
      if (!token.startsWith("<") || !token.endsWith(">"))
        return hidden ? "" : token;
      const tag = /^<(\/?)([a-z0-9]+)/i.exec(token);
      const name = tag?.[2].toLowerCase();
      if (hidden) {
        if (tag?.[1] && name === hidden) hidden = null;
        return "";
      }
      if (!tag?.[1] && (name === "script" || name === "style")) {
        hidden = name;
        return "";
      }
      return name &&
        ["br", "p", "li", "div", "h1", "h2", "h3", "tr"].includes(name)
        ? "\n"
        : "";
    },
  );
  return decode(visible)
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n/g, "\n\n")
    .trim();
}
export const greenhouse: ExtractionAdapter = {
  identity: (value) => (object(value) ? identifier(value.id) : null),
  readEnvelope(value, http) {
    if (!object(value) || !Array.isArray(value.jobs))
      throw new ProviderError("INVALID_RESPONSE", http);
    const warnings: string[] = [];
    if (
      value.meta !== undefined &&
      (!object(value.meta) || value.meta.total !== value.jobs.length)
    )
      warnings.push(
        "The provider total could not be reconciled with the returned records.",
      );
    if (value.next || (object(value.meta) && value.meta.next))
      warnings.push(
        "The response indicates that more records may be available.",
      );
    return { records: value.jobs, warnings };
  },
  map(value, board, extractedAt) {
    if (!object(value)) return null;
    const id = identifier(value.id);
    if (!id || typeof value.title !== "string" || !value.title.trim())
      return null;
    const warnings: string[] = [];
    const source = value;
    function optional<T>(field: string, parse: (input: unknown) => T | null) {
      if (source[field] == null) return null;
      const parsed = parse(source[field]);
      if (parsed === null) warnings.push("Invalid " + field + ".");
      return parsed;
    }
    const string = (v: unknown) => (typeof v === "string" ? v : null);
    function list(field: string, validator: (o: SourceObject) => boolean) {
      return optional(field, (v) => {
        if (!Array.isArray(v)) return null;
        const kept = v.filter(
          (item): item is SourceObject => object(item) && validator(item),
        );
        if (kept.length !== v.length)
          warnings.push("Invalid entries in " + field + ".");
        return kept;
      });
    }
    const link = optional("absolute_url", sourceLink),
      html = optional("content", string);
    const job: import("./types.ts").ExtractedJob = {
      company_id: board.company_id,
      board_id: board.id,
      source_provider: board.provider,
      external_job_id: id,
      source_internal_job_id: optional("internal_job_id", identifier),
      requisition_id: optional("requisition_id", string),
      title: value.title,
      location_raw: optional("location", (v) =>
        object(v) ? string(v.name) : null,
      ),
      description_html: html,
      description_text: html === null ? null : descriptionText(html),
      source_departments: list(
        "departments",
        (o) => typeof o.name === "string",
      ),
      source_offices: list("offices", (o) => typeof o.name === "string"),
      source_metadata: list(
        "metadata",
        (o) => typeof o.name === "string" && "value" in o,
      ),
      source_language: optional("language", string),
      source_job_url: link,
      apply_url: link,
      employment_type_raw: null,
      workplace_type_raw: null,
      salary_raw: null,
      source_published_at: optional("first_published", publicationTimestamp),
      source_updated_at: optional("updated_at", validateTimestamp),
      extracted_at: extractedAt,
      raw_source_data: value,
      extraction_warnings: warnings,
    };
    const fields: Record<string, string> = {
      title: "title",
      source_internal_job_id: "internal_job_id",
      requisition_id: "requisition_id",
      location_raw: "location",
      description_html: "content",
      source_departments: "departments",
      source_offices: "offices",
      source_metadata: "metadata",
      source_job_url: "absolute_url",
      apply_url: "absolute_url",
      source_published_at: "first_published",
      source_updated_at: "updated_at",
    };
    const presence: Record<
      string,
      "present" | "removed" | "unavailable" | "invalid"
    > = {
      employment_type_raw: "unavailable",
      workplace_type_raw: "unavailable",
      salary_raw: "unavailable",
    };
    for (const [field, key] of Object.entries(fields))
      presence[field] = !Object.hasOwn(source, key)
        ? "unavailable"
        : source[key] === null
          ? "removed"
          : warnings.some((w) => w.includes(key)) ||
              job[field as keyof typeof job] === null
            ? "invalid"
            : "present";
    job.source_field_presence = presence;
    return job;
  },
};
