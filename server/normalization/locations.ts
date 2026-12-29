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
// Country names as career sites often write them in their own language.
for (const [name, code] of Object.entries({
  Deutschland: "DE",
  Nederland: "NL",
  España: "ES",
  Italia: "IT",
  Brasil: "BR",
  Österreich: "AT",
  Schweiz: "CH",
  Suisse: "CH",
  Polska: "PL",
  Sverige: "SE",
  Norge: "NO",
  Danmark: "DK",
  Suomi: "FI",
  Belgique: "BE",
  België: "BE",
  Türkiye: "TR",
  Česko: "CZ",
  Magyarország: "HU",
  România: "RO",
  Éire: "IE",
  UK: "GB",
  "Great Britain": "GB",
  England: "GB",
  Scotland: "GB",
  Wales: "GB",
  USA: "US",
  "U.S.": "US",
  "U.S.A.": "US",
  America: "US",
}))
  countries.set(fold(name), countries.get(fold(code))!);
const plain = (text: string) =>
  fold(text)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
for (const [key, value] of [...countries])
  if (!countries.has(plain(key))) countries.set(plain(key), value);
export function country(input: string, rules?: RuleEngine) {
  const mapped = rules?.resolve("country_alias", input).rule?.normalized_output
    .value;
  const text = typeof mapped === "string" ? mapped : input;
  return countries.get(fold(text)) ?? countries.get(plain(text)) ?? null;
}
// US states and Canadian provinces, by code and by name. In "City, ST" form the
// last part is read as a state or province, not a country (VA is Virginia, not
// the Vatican; CA is California). 29 Dec 2026: a known country is enough to
// publish, so "Rollins Fork, VA" must give the United States.
const US_STATES: Record<string, string> = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
  DC: "District of Columbia",
  PR: "Puerto Rico",
};
const CA_PROVINCES: Record<string, string> = {
  AB: "Alberta",
  BC: "British Columbia",
  MB: "Manitoba",
  NB: "New Brunswick",
  NL: "Newfoundland and Labrador",
  NS: "Nova Scotia",
  NT: "Northwest Territories",
  NU: "Nunavut",
  ON: "Ontario",
  PE: "Prince Edward Island",
  QC: "Quebec",
  SK: "Saskatchewan",
  YT: "Yukon",
};
const subdivisions = new Map<string, { state: string; code: "US" | "CA" }>();
for (const [table, code] of [
  [US_STATES, "US"],
  [CA_PROVINCES, "CA"],
] as const)
  for (const [abbr, name] of Object.entries(table)) {
    subdivisions.set(fold(name), { state: name, code });
    // Codes only where they can't be read as a US code first (CA stays California).
    if (!subdivisions.has(fold(abbr)) || code === "US")
      subdivisions.set(fold(abbr), { state: name, code });
  }
/** "Austin, Texas", "New York, NY 10001", "Toronto, ON": state or province of the last part. */
export function subdivision(part: string) {
  const cleaned = part
    .replace(/\s+\d{5}(?:-\d{4})?$/, "")
    .replace(/\s+[A-Z]\d[A-Z]\s?\d[A-Z]\d$/i, "")
    .trim();
  return subdivisions.get(fold(cleaned)) ?? null;
}
// "Remote", "Anywhere", "Work from home", "WFH", "Virtual", "Distributed".
const REMOTE_ONLY =
  /^(?:(?:fully\s+|100%\s+)?remote|anywhere|worldwide|global|work\s+from\s+home|wfh|virtual|distributed|home[- ]?based)$/i;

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
      // "Denver, CO - Hybrid", "New York (On-site)", "Madrid Office": the work
      // style is not part of the place.
      .replace(
        /\s*(?:[-–—(]\s*)?(?:hybrid|on[- ]?site|in[- ]office|office)\)?\s*$/i,
        "",
      )
      // Extra fields some feeds append: "Exeter, RI 02822 | 41.56 | -71.58".
      .replace(/\s*\|.*$/, "")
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
    if (!stripped || REMOTE_ONLY.test(stripped)) {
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
      // "Georgia" after a city is read as the US state ("Atlanta, Georgia"),
      // far more common in job listings than the country.
      stateNotCountry = parts.length > 1 && fold(parts.at(-1)!) === "georgia",
      context =
        (!ambiguousSubdivision && !stateNotCountry && parts.length > 1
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
    // A known country is enough (29 Dec 2026, Durga: "remove city strict
    // rule"). The city list only helps find the country; a city that is not in
    // it is kept as written and the location still counts as known.
    if (context) {
      // A city the list places in another country is not kept ("Bangalore, US").
      const place = parts.length > 1 && !cityRule ? parts.slice(0, -1) : [];
      const region = place.length > 1 ? place.at(-1)! : null;
      locations.push({
        ...base,
        city: place[0] || null,
        state_or_region: region,
        country: context.name,
        country_code: context.code,
        location_type: place[0] ? "city" : "country",
        normalization_status: "normalized",
      });
      continue;
    }
    // "Austin, Texas", "Rollins Fork, VA", "New York, NY 10001", "Toronto, ON",
    // or a bare "Texas": the state or province gives the country.
    // DE, IN and ID are as often Germany, India and Indonesia as Delaware,
    // Indiana and Idaho: those need a ZIP code (or the city list) to count.
    // ("Indianapolis, IN 46204" is Indiana; "Pune, IN" stays held.)
    const state =
      parts.length === 2 && /^(?:DE|IN|ID)$/.test(parts[1])
        ? null
        : subdivision(parts.at(-1)!);
    const stateCountry = state ? country(state.code, rules) : null;
    if (state && stateCountry) {
      const city = parts.length > 1 ? parts[0] : null;
      locations.push({
        ...base,
        city,
        state_or_region: state.state,
        country: stateCountry.name,
        country_code: stateCountry.code,
        location_type: city ? "city" : "region",
        normalization_status: "normalized",
      });
      continue;
    }
    // Other ways sites write it: "Munich (Germany)", "India - Pune",
    // "India (Bengaluru)", "San Francisco, CA • New York, NY • United States".
    // A whole part that is a country, or a US state or province by name.
    const pieces = stripped
      .split(/\s*(?:[,()/•·|]|\s[-–—]\s)\s*/)
      .map((piece) => piece.trim())
      .filter(Boolean);
    let found: {
      country: { code: string; name: string };
      state: string | null;
    } | null = null;
    for (const piece of pieces) {
      // A two-letter US state code (CA, IN, DE...) is not read as a country here.
      const nation = Object.hasOwn(US_STATES, piece)
        ? null
        : country(piece, rules);
      if (nation) {
        found = { country: nation, state: null };
        break;
      }
      const named = piece.length > 2 ? subdivision(piece) : null;
      const home = named ? country(named.code, rules) : null;
      if (named && home) found ??= { country: home, state: named.state };
    }
    if (found) {
      const city = pieces.find(
        (piece) =>
          !country(piece, rules) &&
          !(piece.length > 2 && subdivision(piece)) &&
          piece.length > 2 &&
          /\p{L}/u.test(piece) &&
          !/^(?:hybrid|remote|on[- ]?site|office)$/i.test(piece),
      );
      locations.push({
        ...base,
        city: city ?? null,
        state_or_region: found.state,
        country: found.country.name,
        country_code: found.country.code,
        location_type: city ? "city" : found.state ? "region" : "country",
        normalization_status: "normalized",
      });
      continue;
    }
    {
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
