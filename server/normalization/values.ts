import type {
  NormalizationInput,
  SalaryRange,
} from "../../src/shared/normalization.ts";
export function validateUrl(value: unknown) {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    !/^https?:\/\//i.test(value) ||
    /[\s\\\u0000-\u001f\u007f]/.test(value)
  )
    return null;
  try {
    const url = new URL(value);
    return !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
export function validateTimestamp(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/i.test(
      value,
    )
  )
    return null;
  const day = value.slice(0, 10),
    date = new Date(day + "T00:00:00Z"),
    ms = Date.parse(value);
  return Number.isFinite(ms) &&
    Number.isFinite(+date) &&
    date.toISOString().startsWith(day)
    ? new Date(ms).toISOString()
    : null;
}
export function publicationTimestamp(value: unknown) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim()))
    return validateTimestamp(value.trim() + "T00:00:00Z");
  return validateTimestamp(value);
}
const periods: Record<string, SalaryRange["period"]> = {
  hour: "hourly",
  hourly: "hourly",
  day: "daily",
  daily: "daily",
  week: "weekly",
  weekly: "weekly",
  month: "monthly",
  monthly: "monthly",
  year: "annual",
  yearly: "annual",
  annual: "annual",
  annually: "annual",
  annum: "annual",
  lpa: "annual",
};
const currencies = new Set([
  "USD",
  "GBP",
  "INR",
  "EUR",
  "CAD",
  "AUD",
  "NZD",
  "JPY",
  "CHF",
  "SGD",
  "HKD",
  "CNY",
  "AED",
  "BRL",
  "MXN",
  "ZAR",
  "SEK",
  "NOK",
  "DKK",
  "PLN",
  "KRW",
]);
export function normalizeSalary(input: NormalizationInput) {
  const ranges: SalaryRange[] = [],
    warnings: string[] = [];
  for (const range of input.salary_ranges_raw ?? []) {
    if (
      !currencies.has(range.currency) ||
      !periods[range.period] ||
      (range.min !== null && (!Number.isFinite(range.min) || range.min < 0)) ||
      (range.max !== null && (!Number.isFinite(range.max) || range.max < 0)) ||
      (range.min !== null && range.max !== null && range.min > range.max)
    ) {
      warnings.push("Invalid structured salary range.");
      continue;
    }
    ranges.push({
      ...range,
      currency: range.currency,
      period: periods[range.period],
      location: range.location ?? null,
    });
  }
  const raw = input.salary_raw;
  if (!ranges.length && raw) {
    // Only parse a complete explicit compensation value; never mine descriptions for ambiguous amounts.
    const match =
      /^\s*([A-Z]{3})\s+(\d[\d,]*(?:\.\d+)?)\s*(?:[-–—]\s*(\d[\d,]*(?:\.\d+)?))?\s*(?:per\s+)?(hour|hourly|day|daily|week|weekly|month|monthly|year|yearly|annual|annually|annum|LPA)\s*$/i.exec(
        raw,
      );
    if (match && currencies.has(match[1].toUpperCase())) {
      const multiplier = match[4].toLowerCase() === "lpa" ? 100000 : 1,
        min = Number(match[2].replaceAll(",", "")) * multiplier,
        max = Number((match[3] ?? match[2]).replaceAll(",", "")) * multiplier;
      if (Number.isFinite(min) && Number.isFinite(max) && min <= max)
        ranges.push({
          min,
          max,
          currency: match[1].toUpperCase(),
          period: periods[match[4].toLowerCase()],
          location: null,
        });
    }
    if (!ranges.length)
      warnings.push(
        "Salary is ambiguous or unsupported; original value preserved.",
      );
  }
  const single = ranges.length === 1 ? ranges[0] : null;
  return {
    ranges,
    min: single?.min ?? null,
    max: single?.max ?? null,
    currency: single?.currency ?? null,
    period: single?.period ?? ("unknown" as SalaryRange["period"]),
    warnings,
  };
}
