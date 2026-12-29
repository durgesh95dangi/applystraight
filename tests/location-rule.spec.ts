import { test, expect } from "@playwright/test";
import { normalizeLocations } from "../server/normalization/locations.ts";
import { RuleEngine } from "../server/normalization/rules.ts";
import { publicationRequirementSql } from "../server/jobs/publication-rules.ts";

// 29 Dec 2026, Durga: remote, or a known country, is enough to publish; the
// city list is never required. A city only helps find the country.
const empty = new RuleEngine({ version: 1, rules: [] } as never);
const withBerlin = new RuleEngine({
  version: 1,
  rules: [
    {
      id: "berlin",
      category: "city_alias",
      input_pattern: "Berlin",
      match_type: "exact",
      priority: 0,
      is_enabled: true,
      normalized_output: { city: "Berlin", country_code: "DE" },
    },
  ],
} as never);
const one = (value: string, rules = empty) =>
  normalizeLocations([value], rules).locations[0];
// The publish rule: remote, or any location with a country.
const passes = (values: string[], remote = false, rules = empty) =>
  remote ||
  normalizeLocations(values, rules).locations.some(
    (l) => l.location_type === "remote" || !!l.country_code,
  );

test("remote needs no country or city", () => {
  for (const text of [
    "Remote",
    "Anywhere",
    "Work from home",
    "Worldwide",
    "Fully remote",
  ])
    expect(one(text)).toMatchObject({ location_type: "remote" });
  expect(one("Remote - US")).toMatchObject({ country_code: "US" });
  // A job marked remote passes whatever its location says.
  expect(passes(["Somewhere odd"], true)).toBe(true);
});

test("a known country is enough; the city list is not needed", () => {
  expect(one("Austin, Texas")).toMatchObject({
    city: "Austin",
    state_or_region: "Texas",
    country_code: "US",
  });
  expect(one("New York, NY 10001")).toMatchObject({
    city: "New York",
    country_code: "US",
  });
  // VA is Virginia here, not the Vatican.
  expect(one("Rollins Fork, VA")).toMatchObject({
    state_or_region: "Virginia",
    country_code: "US",
  });
  expect(one("Exeter, RI 02822 | 41.56 | -71.58")).toMatchObject({
    country_code: "US",
  });
  expect(one("Bengaluru, India")).toMatchObject({
    city: "Bengaluru",
    country_code: "IN",
  });
  expect(one("London, UK")).toMatchObject({
    city: "London",
    country_code: "GB",
  });
  expect(one("Toronto, ON")).toMatchObject({
    state_or_region: "Ontario",
    country_code: "CA",
  });
  expect(one("New York, New York, United States")).toMatchObject({
    city: "New York",
    country_code: "US",
  });
  expect(one("Germany")).toMatchObject({
    location_type: "country",
    country_code: "DE",
  });
  for (const text of [
    "Austin, Texas",
    "Rollins Fork, VA",
    "Bengaluru, India",
    "London, UK",
    "Toronto, ON",
  ])
    expect(passes([text]), text).toBe(true);
});

test("a city only helps find the country", () => {
  // Berlin alone: known through the city list.
  expect(one("Berlin", withBerlin)).toMatchObject({ country_code: "DE" });
  expect(passes(["Berlin"], false, withBerlin)).toBe(true);
  // A lone city we can't place, or garbage, is held.
  expect(passes(["Berlin"])).toBe(false);
  expect(passes(["???"])).toBe(false);
  expect(passes(["Kansas City"])).toBe(false);
  expect(passes([])).toBe(false);
  // DE, IN and ID can be a country or a US state: a ZIP code or the city list decides.
  expect(passes(["Pune, IN"])).toBe(false);
  expect(one("Indianapolis, IN 46204")).toMatchObject({
    state_or_region: "Indiana",
    country_code: "US",
  });
  expect(one("Berlin, DE", withBerlin)).toMatchObject({ country_code: "DE" });
  // CA is California in "City, CA"; a Canadian province code gives Canada.
  expect(one("San Jose, CA")).toMatchObject({ country_code: "US" });
  expect(one("Vancouver, BC")).toMatchObject({ country_code: "CA" });
});

test("other ways sites write a place", () => {
  expect(one("Munich (Germany)")).toMatchObject({
    city: "Munich",
    country_code: "DE",
  });
  expect(one("India - Pune")).toMatchObject({
    city: "Pune",
    country_code: "IN",
  });
  expect(one("India (Bengaluru)")).toMatchObject({ country_code: "IN" });
  expect(one("New York, NY (Hybrid)")).toMatchObject({ country_code: "US" });
  expect(one("San Francisco, CA • New York, NY • United States")).toMatchObject(
    { country_code: "US" },
  );
  expect(one("Amsterdam, Noord-Holland, Nederland")).toMatchObject({
    country_code: "NL",
  });
  expect(one("México")).toMatchObject({ country_code: "MX" });
  expect(one("Atlanta, Georgia")).toMatchObject({ country_code: "US" });
  expect(one("Denver, CO - Hybrid")).toMatchObject({
    city: "Denver",
    state_or_region: "Colorado",
    country_code: "US",
  });
  expect(one("Madrid Office, Spain")).toMatchObject({ country_code: "ES" });
  // A lone city the list doesn't know stays held.
  expect(passes(["Dublin"])).toBe(false);
});

test("several locations pass when any one passes", () => {
  expect(passes(["Kansas City", "Austin, TX"])).toBe(true);
  expect(passes(["???", "Kansas City"])).toBe(false);
});

test("jobs of inactive companies stay out of the review count", async () => {
  const sql: string[] = [];
  const pool = {
    query: async (text: string) => {
      sql.push(text);
      return { rows: [{}], rowCount: 0 };
    },
  } as never;
  const { createManagementQueries } =
    await import("../server/jobs/management-queries.ts");
  await createManagementQueries(pool)
    .statistics()
    .catch(() => {});
  const counts = sql.find((s) => s.includes("needs_review"))!;
  expect(counts).toContain("c.status='active' and e.needs_review");
});

test("the publish rule checks remote or a country, not the city list", () => {
  const sql = publicationRequirementSql({ location: true });
  expect(sql).toContain("country_code");
  expect(sql).toContain("'remote'");
  expect(sql).not.toContain("normalization_status");
});
