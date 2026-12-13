import { IngestionError } from "../../src/shared/jobs.ts";
import {
  overrideFields,
  type OverrideField,
} from "../../src/shared/job-management.ts";
import {
  seniorities,
  employmentTypes,
  type RuleSnapshot,
  type NormalizationInput,
} from "../../src/shared/normalization.ts";
import { sanitizeDescription } from "../normalization/description.ts";
import { validateUrl, validateTimestamp } from "../normalization/values.ts";
import { country } from "../normalization/locations.ts";
export const fail = (
  message: string,
  code = "INVALID_INPUT",
  status = 400,
): never => {
  throw new IngestionError(status, code, message);
};
export function text(
  value: unknown,
  max: number,
  required = false,
): string | null {
  if (value == null || value === "") {
    if (required) fail("Enter the required text.");
    return null;
  }
  if (
    typeof value !== "string" ||
    value.length > max ||
    /\u0000/.test(value) ||
    (required && !value.trim())
  )
    fail("Check text length and content.");
  return (value as string).trim();
}
export function reason(value: unknown) {
  const result = text(value, 1000, true)!;
  if (result.length < 3) fail("Provide a reason of at least three characters.");
  return result;
}
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return fail("Submit a JSON object.");
  return value as Record<string, unknown>;
}
export function allow(value: Record<string, unknown>, keys: string[]) {
  if (Object.keys(value).some((key) => !keys.includes(key)))
    fail("Protected or unsupported fields were submitted.", "PROTECTED_FIELDS");
}
function enumeration(value: unknown, values: readonly string[]) {
  if (typeof value !== "string" || !values.includes(value))
    return fail("Choose a supported field value.");
  return value;
}
function strings(value: unknown, max = 30) {
  if (!Array.isArray(value) || value.length > max)
    return fail("Submit a bounded list.");
  return [...new Set(value.map((item) => text(item, 200, true)!))];
}
export function validateSelections(
  value: unknown,
  snapshot: RuleSnapshot,
): Partial<Record<OverrideField, unknown>> {
  const raw = object(value),
    result: Partial<Record<OverrideField, unknown>> = {};
  allow(raw, [...overrideFields]);
  for (const [name, input] of Object.entries(raw)) {
    const field = name as OverrideField;
    let value: unknown = input;
    if (field === "title_normalized") value = text(input, 2000, true);
    else if (field === "normalized_role_id") {
      value = input === null ? null : text(input, 100, true);
      if (
        value &&
        !snapshot.roles.some((role) => role.id === value && role.is_enabled)
      )
        fail("Choose an enabled role.");
    } else if (field === "job_category_id") {
      value = text(input, 100, true);
      if (
        !snapshot.categories.some(
          (category) => category.id === value && category.is_enabled,
        )
      )
        fail("Choose an enabled category.");
    } else if (field === "seniority_level")
      value = enumeration(input, seniorities);
    else if (field === "employment_type")
      value = enumeration(input, employmentTypes);
    else if (field === "workplace_type")
      value = enumeration(input, ["remote", "hybrid", "onsite", "unknown"]);
    else if (field === "remote_eligibility")
      value = enumeration(input, [
        "worldwide",
        "country_restricted",
        "region_restricted",
        "location_restricted",
        "unknown",
      ]);
    else if (field === "contract_type")
      value = enumeration(input, [
        "permanent",
        "fixed_term",
        "independent",
        "unknown",
      ]);
    else if (field === "working_hours_type")
      value = enumeration(input, ["full_time", "part_time", "unknown"]);
    else if (field === "description_html_sanitized")
      value = sanitizeDescription(text(input, 60000)).html;
    else if (field === "apply_url") {
      value = input === null || input === "" ? null : validateUrl(input);
      if (input && !value)
        fail("Enter a valid HTTP(S) application URL without credentials.");
    } else if (field === "locations") {
      if (!Array.isArray(input) || input.length > 30)
        fail("Use at most 30 locations.");
      value = (input as unknown[]).map((item) => {
        const row = object(item);
        allow(row, [
          "original_location",
          "city",
          "state_or_region",
          "country",
          "country_code",
          "location_type",
          "normalization_status",
        ]);
        const code = text(row.country_code, 2);
        if (code && !country(code)) fail("Choose a recognized country code.");
        return {
          original_location: text(row.original_location, 500, true),
          city: text(row.city, 150),
          state_or_region: text(row.state_or_region, 150),
          country: code ? country(code)!.name : text(row.country, 150),
          country_code: code?.toUpperCase() ?? null,
          location_type: enumeration(row.location_type ?? "unknown", [
            "city",
            "country",
            "region",
            "remote",
            "unknown",
          ]),
          normalization_status: enumeration(
            row.normalization_status ?? "needs_review",
            ["normalized", "needs_review"],
          ),
        };
      });
    } else if (field === "salary_ranges") {
      if (!Array.isArray(input) || input.length > 30)
        fail("Use at most 30 salary ranges.");
      value = (input as unknown[]).map((item) => {
        const range = object(item);
        allow(range, ["min", "max", "currency", "period", "location"]);
        for (const key of ["min", "max"])
          if (
            range[key] !== null &&
            (typeof range[key] !== "number" ||
              !Number.isFinite(range[key]) ||
              Number(range[key]) < 0 ||
              Number(range[key]) > 1e12 ||
              !/^\d+(?:\.\d{1,4})?$/.test(String(range[key])))
          )
            fail(
              "Salary amounts must be nonnegative and have at most four decimals.",
            );
        if (
          range.min !== null &&
          range.max !== null &&
          Number(range.min) > Number(range.max)
        )
          fail("Salary minimum exceeds maximum.");
        const currency = text(range.currency, 3);
        if (currency && !/^[A-Z]{3}$/.test(currency))
          fail("Use a three-letter currency code.");
        return {
          min: range.min,
          max: range.max,
          currency,
          period: enumeration(range.period, [
            "hourly",
            "daily",
            "weekly",
            "monthly",
            "annual",
            "unknown",
          ]),
          location: text(range.location, 200),
        };
      });
    } else {
      value = strings(input);
      if (
        field === "remote_eligible_countries" &&
        (value as string[]).some((code) => !country(code))
      )
        fail("Use recognized country codes.");
      if (field === "remote_eligible_countries")
        value = [
          ...new Set((value as string[]).map((code) => country(code)!.code)),
        ];
    }
    result[field] = value;
  }
  const role = result.normalized_role_id
    ? snapshot.roles.find((role) => role.id === result.normalized_role_id)
    : null;
  if (role) {
    if (result.job_category_id && result.job_category_id !== role.category_id)
      fail("The selected role belongs to another category.");
    result.job_category_id = role.category_id;
  }
  return result;
}
export function manualInput(
  value: unknown,
  company: string,
): NormalizationInput {
  const raw = object(value);
  allow(raw, [
    "title",
    "location_raw",
    "locations_raw",
    "teams_raw",
    "source_departments",
    "description_html",
    "description_text",
    "employment_type_raw",
    "workplace_type_raw",
    "salary_raw",
    "salary_ranges_raw",
    "source_job_url",
    "apply_url",
    "source_published_at",
    "requisition_id",
  ]);
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (["locations_raw", "teams_raw"].includes(key))
      result[key] = strings(value);
    else if (key === "source_departments") {
      if (!Array.isArray(value) || value.length > 30)
        fail("Use at most 30 departments.");
      result[key] = (value as unknown[]).map((item) => {
        const row = object(item);
        allow(row, ["name"]);
        return { name: text(row.name, 200, true) };
      });
    } else if (key === "salary_ranges_raw")
      result[key] = validateSelections(
        { salary_ranges: value },
        {
          roles: [],
          categories: [],
          rules: [],
          version: 0,
          engine_version: "",
        },
      ).salary_ranges;
    else if (key === "source_published_at") {
      result[key] = value ? validateTimestamp(value) : null;
      if (value && !result[key])
        fail("Enter a valid source publication timestamp.");
    } else if (["source_job_url", "apply_url"].includes(key)) {
      result[key] = value ? validateUrl(value) : null;
      if (value && !result[key])
        fail("Enter a valid HTTP(S) source/application URL.");
    } else
      result[key] = text(
        value,
        key.startsWith("description") ? 60000 : key === "title" ? 2000 : 2048,
        key === "title",
      );
  }
  if (!result.title) fail("Enter a job title.");
  return {
    ...result,
    company_id: company,
    board_id: null,
    source_provider: "manual",
    external_job_id: null,
  } as NormalizationInput;
}
