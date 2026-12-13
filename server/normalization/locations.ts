import english from "i18n-iso-countries/langs/en.json" with { type: "json" };
import codes from "i18n-iso-countries/codes.json" with { type: "json" };
import type { NormalizedLocation } from "../../src/shared/normalization.ts";
import { fold, type RuleEngine } from "./rules.ts";
export const GEO_DATASET = {
  source: "i18n-iso-countries",
  version: "7.14.0",
  license: "MIT",
  cities:
    "DirectApply curated city dictionary v1 (CC0); conservative, non-exhaustive aliases",
  url: "https://github.com/michaelwittig/node-i18n-iso-countries",
};
const countries = new Map<string, { code: string; name: string }>();
for (const [code, names] of Object.entries(english.countries)) {
  // Exclude the package's user-assigned XK extension from standardized codes.
  if (code === "XK") continue;
  const aliases = Array.isArray(names) ? names : [names];
  for (const name of [...aliases, code])
    countries.set(fold(name), { code, name: aliases[0] });
}
for (const [alpha2, alpha3] of codes) {
  const country = countries.get(fold(alpha2));
  if (country) countries.set(fold(alpha3), country);
}
export function country(input: string, rules?: RuleEngine) {
  const mapped = rules?.resolve("country_alias", input).rule?.normalized_output
    .value;
  return (
    countries.get(fold(typeof mapped === "string" ? mapped : input)) ?? null
  );
}
export function normalizeLocations(
  values: string[],
  rules: RuleEngine,
  structured: NonNullable<
    import("../../src/shared/normalization.ts").NormalizationInput["structured_locations"]
  > = [],
) {
  const ids: string[] = [],
    warnings: string[] = [],
    locations: NormalizedLocation[] = [];
  if (
    values.flatMap((value) => value.split(/\s*;\s*/)).filter(Boolean).length >
    30
  )
    warnings.push(
      "Location processing is limited to 30 entries; original source locations remain preserved privately.",
    );
  for (const original of values
    .flatMap((value) => value.split(/\s*;\s*/))
    .filter(Boolean)
    .slice(0, 30)) {
    const stripped = original
      .trim()
      .replace(
        /^(?:fully\s+remote|remote|hybrid|on[- ]?site)\s*[-–—:,(]*\s*/i,
        "",
      )
      .replace(/\s*(?:only|\(remote\))\s*$/i, "")
      .trim();
    const base: NormalizedLocation = {
      original_location: original,
      city: null,
      state_or_region: null,
      country: null,
      country_code: null,
      location_type: "unknown",
      normalization_status: "needs_review",
    };
    const address = structured.find(
        (row) => row.original_location === original,
      ),
      addressCountry = address?.country
        ? country(address.country, rules)
        : null;
    if (addressCountry && (address?.city || address?.state_or_region)) {
      locations.push({
        ...base,
        city: address.city?.trim() || null,
        state_or_region: address.state_or_region?.trim() || null,
        country: addressCountry.name,
        country_code: addressCountry.code,
        location_type: address.city ? "city" : "region",
        normalization_status: "normalized",
      });
      continue;
    }
    if (!stripped || /^(worldwide|anywhere)$/i.test(stripped)) {
      locations.push({
        ...base,
        location_type: "remote",
        normalization_status: "normalized",
      });
      continue;
    }
    const region = rules.resolve("region_alias", stripped).rule;
    if (region) {
      ids.push(region.id);
      locations.push({
        ...base,
        state_or_region: String(region.normalized_output.value),
        location_type: "region",
        normalization_status: "normalized",
      });
      continue;
    }
    const direct = rules.resolve("city_alias", stripped).rule;
    const parts = stripped.split(",").map((p) => p.trim()),
      ambiguousSubdivision =
        !direct &&
        !addressCountry &&
        parts.length === 2 &&
        new Set([
          "AL",
          "AR",
          "AZ",
          "CA",
          "CO",
          "DE",
          "FL",
          "GA",
          "ID",
          "IL",
          "IN",
          "LA",
          "MA",
          "MD",
          "ME",
          "MI",
          "MN",
          "MO",
          "MS",
          "MT",
          "NC",
          "ND",
          "NE",
          "NH",
          "NJ",
          "NM",
          "NV",
          "NY",
          "OH",
          "OK",
          "OR",
          "PA",
          "RI",
          "SC",
          "SD",
          "TN",
          "TX",
          "UT",
          "VA",
          "VT",
          "WA",
          "WI",
          "WV",
          "WY",
          "DC",
        ]).has(parts.at(-1)!),
      context =
        (!ambiguousSubdivision && parts.length > 1
          ? country(parts.at(-1)!, rules)
          : null) ?? addressCountry;
    const cityRule =
      direct ??
      rules.resolve(
        "city_alias",
        context || ambiguousSubdivision
          ? parts.slice(0, -1).join(", ")
          : stripped,
      ).rule;
    const ambiguous =
      !context &&
      parts.length === 1 &&
      ["london", "paris", "springfield", "portland", "cambridge"].includes(
        fold(stripped),
      );
    if (cityRule && !ambiguous) {
      const output = cityRule.normalized_output,
        nation = country(String(output.country_code), rules);
      if (
        nation &&
        (!context || direct || context.code === nation.code) &&
        (!ambiguousSubdivision ||
          direct ||
          nation.code === country(parts.at(-1)!, rules)?.code)
      ) {
        ids.push(cityRule.id);
        locations.push({
          ...base,
          city: String(output.city),
          state_or_region:
            typeof output.state_or_region === "string"
              ? output.state_or_region
              : null,
          country: nation.name,
          country_code: nation.code,
          location_type: "city",
          normalization_status: "normalized",
        });
        continue;
      }
    }
    const nation = country(stripped, rules);
    if (nation) {
      const alias = rules.resolve("country_alias", stripped).rule;
      if (alias) ids.push(alias.id);
      locations.push({
        ...base,
        country: nation.name,
        country_code: nation.code,
        location_type: "country",
        normalization_status: "normalized",
      });
      continue;
    }
    if (context) {
      locations.push({
        ...base,
        country: context.name,
        country_code: context.code,
      });
      warnings.push("City or state remains unresolved: " + original);
    } else {
      locations.push(base);
      warnings.push("Ambiguous or unknown location: " + original);
    }
  }
  const unique = new Map<string, NormalizedLocation>();
  for (const location of locations) {
    const key =
      location.normalization_status === "normalized"
        ? JSON.stringify([
            location.city,
            location.state_or_region,
            location.country_code,
            location.location_type,
          ])
        : fold(location.original_location);
    if (!unique.has(key)) unique.set(key, location);
  }
  return { locations: [...unique.values()], ids, warnings };
}
