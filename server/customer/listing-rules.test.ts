// Unit tests for near copies in lists and places typed in the search box.
// Run: npm run test:listing
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  findDuplicateIds,
  findSameJobs,
  type DuplicateCandidate,
  type SameJobCandidate,
} from "./duplicates.ts";
import { buildPlaceBook, readPlaceSearch } from "./place-search.ts";

const text = Array.from({ length: 120 }, (_, i) => `word${i}`).join(" ");
const job = (
  id: string,
  changes: Partial<DuplicateCandidate> = {},
): DuplicateCandidate => ({
  id,
  company_id: "babylist",
  title: "Staff Product Designer, E-Commerce",
  places: ["us|new york|new york"],
  workplace_type: "remote",
  employment_type: "full_time",
  remote_eligibility: "country_restricted",
  has_salary: true,
  description: text,
  first_seen_at: new Date("2026-12-01"),
  ...changes,
});

describe("findDuplicateIds", () => {
  it("hides the newer copy of one opening", () => {
    const newer = job("b", { first_seen_at: new Date("2026-12-10") });
    assert.deepEqual(findDuplicateIds([newer, job("a")]), ["b"]);
  });

  it("keeps the copy with more places, even when it is newer", () => {
    const wider = job("b", {
      places: ["us|new york|new york", "ca|ontario|toronto"],
      first_seen_at: new Date("2026-12-10"),
    });
    assert.deepEqual(findDuplicateIds([job("a"), wider]), ["a"]);
  });

  it("still matches after a small edit to the description", () => {
    const edited = job("b", {
      description: text.replace("word60", "changed"),
      first_seen_at: new Date("2026-12-10"),
    });
    assert.deepEqual(findDuplicateIds([job("a"), edited]), ["b"]);
  });

  const different: Array<[string, Partial<DuplicateCandidate>]> = [
    ["another city", { places: ["gb||london"] }],
    ["another company", { company_id: "other" }],
    ["another title", { title: "Staff Product Designer, Growth" }],
    ["another employment type", { employment_type: "contract" }],
    ["another workplace", { workplace_type: "onsite" }],
    ["another text", { description: text.replaceAll("word", "other") }],
    ["no place", { places: [] }],
    ["no description", { description: " " }],
  ];
  for (const [name, changes] of different)
    it(`keeps both: ${name}`, () => {
      assert.deepEqual(findDuplicateIds([job("a"), job("b", changes)]), []);
    });

  it("keeps both when an admin said they are different jobs", () => {
    assert.deepEqual(
      findDuplicateIds([job("a"), job("b")], new Set(["a:b"])),
      [],
    );
  });
});

describe("findSameJobs", () => {
  const posting = (
    id: string,
    place: string,
    changes: Partial<SameJobCandidate> = {},
  ): SameJobCandidate => ({
    id,
    key: "target|assistant manager|mid|onsite",
    title: "Assistant Manager",
    company_name: "Target",
    places: [place],
    first_seen_at: new Date("2027-01-01"),
    description: text,
    ...changes,
  });
  const ids = (jobs: SameJobCandidate[], apart?: Set<string>) =>
    findSameJobs(jobs, apart).map((group) => group.map((item) => item.id));

  it("puts one opening in four cities on one card, newest first", () => {
    const four = ["Austin", "Boston", "Dallas", "Denver"].map((city, i) =>
      posting(city, city, { first_seen_at: new Date(2027, 0, i + 1) }),
    );
    assert.deepEqual(ids(four), [["Denver", "Dallas", "Boston", "Austin"]]);
  });

  it("keeps another opening, another text and dismissed pairs apart", () => {
    const first = posting("a", "Austin");
    assert.deepEqual(ids([first, posting("b", "Boston", { key: "x" })]), []);
    const other = text.replaceAll("word", "other");
    assert.deepEqual(
      ids([first, posting("b", "Boston", { description: other })]),
      [],
    );
    assert.deepEqual(
      ids([first, posting("b", "Boston")], new Set(["a:b"])),
      [],
    );
  });
});

describe("readPlaceSearch", () => {
  const book = buildPlaceBook(
    [
      { city: "Bengaluru", state: "Karnataka", jobs: 40 },
      { city: "Bangalore", state: null, jobs: 12 },
      { city: "Dubai", state: null, jobs: 3 },
      { city: "New York City", state: "New York", jobs: 30 },
      { city: "Mobile", state: "Alabama", jobs: 1 },
      { city: "California", state: null, jobs: 1 },
      { city: "San Diego", state: "California", jobs: 9 },
    ],
    ["Mobile Engineer", "Senior Mobile Developer", "Product Designer"],
  );
  const read = (query: string) => readPlaceSearch(query, book);

  it("takes a city off the end, in every spelling", () => {
    for (const city of ["bengaluru", "Bangalore", "BLR"]) {
      const { words, place } = read(`designer ${city}`);
      assert.equal(words, "designer");
      assert.ok(place?.cities.includes("bengaluru"), city);
      assert.ok(place?.cities.includes("bangalore"), city);
    }
  });

  it("knows a big city even when no job is there", () => {
    const { words, place } = read("designer mumbai");
    assert.equal(words, "designer");
    assert.ok(place?.cities.includes("mumbai"));
  });

  it("reads countries, short forms and small joining words", () => {
    assert.deepEqual(read("software engineer in india").place?.countries, [
      "IN",
    ]);
    assert.equal(read("software engineer in india").words, "software engineer");
    assert.deepEqual(read("designer us").place?.countries, ["US"]);
    assert.equal(read("designer jobs in dubai").words, "designer");
  });

  it("reads a place at the start", () => {
    const { words, place } = read("dubai designer");
    assert.equal(words, "designer");
    assert.deepEqual(place?.cities, ["dubai"]);
  });

  it("reads remote on either side", () => {
    assert.deepEqual(read("remote designer"), {
      words: "designer",
      place: null,
      remote: true,
    });
    const both = read("remote india designer");
    assert.equal(both.remote, true);
    assert.equal(both.words, "designer");
    assert.deepEqual(both.place?.countries, ["IN"]);
  });

  it("prefers the state over a few jobs with it as the city", () => {
    assert.deepEqual(read("designer california").place?.states, ["california"]);
  });

  it("leaves job words alone", () => {
    for (const query of ["mobile engineer", "product designer", "babylist"])
      assert.deepEqual(read(query), {
        words: query,
        place: null,
        remote: false,
      });
  });
});
