import { CompanyError } from "./companies.ts";
import { recordInput } from "./admin.ts";
export const importFields = [
  "company_name",
  "website_url",
  "careers_url",
  "ats_provider",
  "ats_board_identifier",
  "ats_board_url",
  "ats_region",
  "board_name",
  "industry",
  "company_size",
  "headquarters_city",
  "headquarters_country",
  "linkedin_url",
  "logo_url",
  "description",
  "internal_notes",
] as const;
export type ImportField = (typeof importFields)[number];
export const importDefaults = {
  existing_companies: "reuse",
  update_fields: [] as string[],
  skip_invalid: true,
  add_boards: true,
  allow_without_ats: true,
  test_connections: true,
  publication_policy: "inherit",
};
export type ImportPreferences = typeof importDefaults;
export function importPreferences(raw: unknown): ImportPreferences {
  const data = recordInput(raw, Object.keys(importDefaults));
  const result = { ...importDefaults, ...data } as ImportPreferences;
  if (
    !["reuse", "skip", "update"].includes(result.existing_companies) ||
    !["inherit", "draft", "auto"].includes(result.publication_policy) ||
    !Array.isArray(result.update_fields) ||
    result.update_fields.length > 12 ||
    result.update_fields.some(
      (field) =>
        ![
          "name",
          "careers_url",
          "industry",
          "company_size",
          "headquarters_city",
          "headquarters_country",
          "linkedin_url",
          "logo_url",
          "description",
          "internal_notes",
        ].includes(field),
    )
  )
    throw new CompanyError(
      400,
      "INVALID_PREFERENCES",
      "Choose valid import preferences.",
    );
  for (const field of [
    "skip_invalid",
    "add_boards",
    "allow_without_ats",
    "test_connections",
  ] as const)
    if (typeof result[field] !== "boolean")
      throw new CompanyError(
        400,
        "INVALID_PREFERENCES",
        "Use boolean import preferences.",
      );
  if (result.existing_companies === "update" && !result.update_fields.length)
    throw new CompanyError(
      400,
      "UPDATE_FIELDS_REQUIRED",
      "Select the company fields to update.",
    );
  return result;
}
export function mappingSuggestions(headers: string[]) {
  const aliases: Record<string, string> = {
    company: "company_name",
    name: "company_name",
    website: "website_url",
    url: "website_url",
    careers: "careers_url",
    ats: "ats_provider",
    provider: "ats_provider",
    country: "headquarters_country",
    city: "headquarters_city",
    region: "ats_region",
    board: "ats_board_identifier",
  };
  const map: Record<string, string> = {};
  for (const header of headers) {
    const key = header
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_"),
      field = aliases[key] ?? key;
    if ((importFields as readonly string[]).includes(field) && !map[field])
      map[field] = header;
  }
  return map;
}
export function importMapping(value: unknown, headers: string[]) {
  const mapping = recordInput(value, [...importFields]);
  for (const [field, header] of Object.entries(mapping))
    if (
      typeof header !== "string" ||
      !headers.includes(header) ||
      !importFields.includes(field as ImportField)
    )
      throw new CompanyError(
        400,
        "INVALID_MAPPING",
        "Map fields only to uploaded headers.",
      );
  if (!mapping.company_name || !mapping.website_url)
    throw new CompanyError(
      400,
      "REQUIRED_MAPPING",
      "Map company name and website URL.",
    );
  return mapping as Record<string, string>;
}
