/**
 * Job titles and places as people read them (Durga, 2 Jan 2027: no street
 * addresses, job numbers or messy text on a card). Companies' own wording is
 * kept in the database; only what we show is tidied. One file, so the card,
 * and the job page say the same.
 */
import type { CustomerPublicJob } from "./customer.ts";

type JobPlace = CustomerPublicJob["locations"][number];

/** One city written in several ways: the first name is the one we show. */
const CITY_SPELLINGS: readonly (readonly string[])[] = [
  ["Bengaluru", "Bangalore", "Bengalooru"],
  ["Mumbai", "Bombay"],
  ["Gurugram", "Gurgaon"],
  ["Chennai", "Madras"],
  ["Kolkata", "Calcutta"],
  ["Thiruvananthapuram", "Trivandrum"],
  ["Kochi", "Cochin"],
  ["Visakhapatnam", "Vizag"],
  ["Delhi", "New Delhi"],
  ["New York", "New York City", "NYC"],
  ["Munich", "München"],
  ["Cologne", "Köln"],
  ["Vienna", "Wien"],
  ["Zurich", "Zürich"],
  ["Prague", "Praha"],
  ["Warsaw", "Warszawa"],
  ["Lisbon", "Lisboa"],
  ["Milan", "Milano"],
  ["Rome", "Roma"],
  ["Copenhagen", "København"],
  ["Tel Aviv", "Tel Aviv-Yafo"],
];
const SHOWN_CITY = new Map(
  CITY_SPELLINGS.flatMap((names) =>
    names.map((name) => [name.toLowerCase(), names[0]] as const),
  ),
);

/** Cities looked for inside an address or a line without commas. */
const KNOWN_CITIES = [
  ...CITY_SPELLINGS.flat(),
  "Pune",
  "Hyderabad",
  "Noida",
  "Greater Noida",
  "Ahmedabad",
  "Jaipur",
  "Coimbatore",
  "Indore",
  "Chandigarh",
  "Mohali",
  "Nagpur",
  "Mysuru",
  "Vadodara",
  "Bhubaneswar",
  "Navi Mumbai",
  "Thane",
  "San Francisco",
  "Los Angeles",
  "San Diego",
  "San Jose",
  "Seattle",
  "Austin",
  "Dallas",
  "Houston",
  "San Antonio",
  "Chicago",
  "Boston",
  "Atlanta",
  "Denver",
  "Miami",
  "Philadelphia",
  "Phoenix",
  "Toronto",
  "Vancouver",
  "Montreal",
  "London",
  "Dublin",
  "Berlin",
  "Paris",
  "Amsterdam",
  "Singapore",
  "Sydney",
  "Melbourne",
];

const ADDRESS_WORDS =
  /\b(floor|tower|plot|block|street|road|avenue|ave|blvd|boulevard|highway|hwy|drive|suite|building|bldg|campus|tech park|it park|business park|plaza|sector|phase|corp|corporate|headquarters|hq|office|sez|unit|lane)\b/i;
const WORK_WORDS =
  /^(remote|hybrid|on-?site|office|in office|anywhere|flexible|multiple locations?)$/i;
const SEVERAL = /^\s*(\d+|multiple|various|several)\s+locations?\s*$/i;

const isMessy = (text: string) =>
  /[\d:#]/.test(text) || text.length > 40 || ADDRESS_WORDS.test(text);

/** "Bangalore" and "bengaluru" are both "Bengaluru". */
export function shownCity(city: string): string {
  const clean = city.replace(/\s+/g, " ").trim();
  return SHOWN_CITY.get(clean.toLowerCase()) ?? clean;
}

const SHORT_COUNTRY: Record<string, string> = {
  US: "USA",
  GB: "UK",
  AE: "UAE",
  KR: "South Korea",
  RU: "Russia",
  VN: "Vietnam",
  TW: "Taiwan",
};
/** The everyday name of a country: "USA", not "United States of America". */
export function shortCountry(
  code: string | null | undefined,
  name?: string | null,
): string {
  const known = code ? SHORT_COUNTRY[code.toUpperCase()] : undefined;
  return known ?? (name ?? "").trim();
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const KNOWN_CITY_TESTS = KNOWN_CITIES.map(
  (city) =>
    [
      shownCity(city),
      new RegExp(`(^|[^\\p{L}])${escape(city)}($|[^\\p{L}])`, "iu"),
    ] as const,
);

/** The first city we know in a text: "IN - Bangalore" is Bengaluru. */
export function knownCityIn(text: string): string | null {
  return KNOWN_CITY_TESTS.find(([, test]) => test.test(text))?.[0] ?? null;
}

/** The city inside an address: "22832 US Highway 281 N, San Antonio,TX 78258". */
function cityFromAddress(place: JobPlace): string | null {
  const original = place.original_location ?? "";
  const known = knownCityIn(original);
  if (known) return known;
  const notACity = new Set(
    [
      place.country,
      place.country_code,
      place.state_or_region,
      "US",
      "USA",
      "United States",
      "India",
      "UK",
      "United Kingdom",
    ]
      .filter(Boolean)
      .map((value) => String(value).toLowerCase()),
  );
  for (const raw of original.split(/[,;|]|\s[-–]\s/)) {
    const part = raw.replace(/\b\d{5}(-\d{4})?\b/g, "").trim();
    if (
      part.length < 3 ||
      isMessy(part) ||
      WORK_WORDS.test(part) ||
      /^[A-Z]{2,3}$/.test(part) ||
      notACity.has(part.toLowerCase())
    )
      continue;
    return shownCity(part);
  }
  return null;
}

function cleanPlace(place: JobPlace): JobPlace {
  const original = (place.original_location ?? "").replace(/\s+/g, " ").trim();
  const city = (place.city ?? "").trim();
  const state = (place.state_or_region ?? "").trim();
  const cleanState =
    state && state !== "-" && !isMessy(state) && state.length > 1
      ? state
      : null;
  const cleanCity =
    city && !isMessy(city)
      ? shownCity(city)
      : city
        ? cityFromAddress(place)
        : knownCityIn(original);
  const country = (place.country ?? "").trim();
  const label = [cleanCity, cleanState, country].filter(Boolean).join(", ");
  return {
    ...place,
    city: cleanCity,
    state_or_region: cleanState,
    original_location: SEVERAL.test(original)
      ? label || "Several locations"
      : isMessy(original)
        ? label || "Location not given"
        : original,
  };
}

/** A job's places without addresses, each place once. */
export function cleanLocations(places: unknown): JobPlace[] {
  const seen = new Set<string>();
  return (Array.isArray(places) ? (places as JobPlace[]) : [])
    .map(cleanPlace)
    .filter((place) => {
      const key = [
        place.city ?? "",
        place.city ? "" : (place.state_or_region ?? ""),
        place.country_code ?? "",
        place.city || place.state_or_region || place.country_code
          ? ""
          : place.original_location,
        WORK_WORDS.test(place.original_location) ? "work" : "",
      ]
        .join("|")
        .toLowerCase();
      return !seen.has(key) && seen.add(key);
    });
}

/** "San Antonio, TX" or "Bengaluru, India"; the country when that is all. */
export function placeName(place: JobPlace): string {
  const country = shortCountry(place.country_code, place.country);
  if (place.city)
    return country && country.toLowerCase() !== place.city.toLowerCase()
      ? `${place.city}, ${country}`
      : place.city;
  if (place.state_or_region)
    return country &&
      country.toLowerCase() !== place.state_or_region.toLowerCase()
      ? `${place.state_or_region}, ${country}`
      : place.state_or_region;
  return country;
}

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
/** "USA", "India": a country code the way people say it. */
export function countryFromCode(code: string): string {
  try {
    return shortCountry(code, countryNames.of(code.toUpperCase()) ?? code);
  } catch {
    return code;
  }
}

type RemoteJob = Pick<CustomerPublicJob, "workplace_type" | "locations"> & {
  remote_eligibility?: string;
  remote_eligible_countries?: string[];
  remote_eligible_regions?: string[];
};

/**
 * From where a remote job can be done, in the company's own facts: "Remote,
 * USA only", "Remote, India allowed (+3 more)", "Remote, from any country".
 * Null for a job that is not remote. home: the reader's countries.
 */
export function remoteText(job: RemoteJob, home: string[] = []): string | null {
  if (job.workplace_type !== "remote") return null;
  if (job.remote_eligibility === "worldwide") return "Remote, from any country";
  const countries = [...new Set(job.remote_eligible_countries ?? [])];
  const regions = [...new Set(job.remote_eligible_regions ?? [])];
  const list = (names: string[], noun: string) =>
    names.length <= 3
      ? names.join(", ")
      : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more ${noun}`;
  if (countries.length) {
    const mine = countries.find((code) => home.includes(code));
    if (countries.length === 1)
      return `Remote, ${countryFromCode(countries[0])} only`;
    if (mine)
      return `Remote, ${countryFromCode(mine)} allowed (+${countries.length - 1} more)`;
    return `Remote, only ${list(countries.map(countryFromCode), "countries")}`;
  }
  if (regions.length)
    return `Remote, only ${list(
      regions.map((name) => name.replace(/^./, (first) => first.toUpperCase())),
      "regions",
    )}`;
  const listed = [
    ...new Set(
      job.locations
        .map((place) => place.country_code)
        .filter((code): code is string => Boolean(code)),
    ),
  ];
  if (!listed.length) return "Remote, country not given";
  const mine = listed.find((code) => home.includes(code));
  return `Remote, listed in ${
    mine && listed.length > 3
      ? `${countryFromCode(mine)} and ${listed.length - 1} more countries`
      : list(listed.map(countryFromCode), "countries")
  }`;
}

const JOB_NUMBER_START = /^\s*(?:#?\d{3,}|[A-Z]{1,4}-?\d{4,})\s*[|:–-]+\s*/;
const JOB_NUMBER_END =
  /[\s,|–-]*[([]?\s*(?:req(?:uisition)?\.?\s*(?:id)?\s*[#:]?\s*|job\s*id\s*[#:]?\s*|id\s*[#:]\s*|#\s*|[A-Z]{1,4}-?)?\d{5,}\s*[)\]]?\s*$/i;

/**
 * "^Senior Angular Developer - 6681230" is "Senior Angular Developer", and
 * "Team Leader (Frontend)- Kingston, MA" is "Team Leader (Frontend)": the
 * place is on the card already.
 */
export function cleanJobTitle(title: string, places: JobPlace[] = []): string {
  const raw = title.replace(/\s+/g, " ").trim();
  let text = raw
    .replace(/^[\^*#•~_\s-]+/, "")
    .replace(JOB_NUMBER_START, "")
    .replace(JOB_NUMBER_END, "")
    .replace(/(\p{L})\((?!s\))/gu, "$1 (")
    .replace(/\)\s*-\s*/g, ") - ");
  const names = new Set<string>();
  for (const place of places) {
    for (const name of [place.city, place.state_or_region, place.country]) {
      if (!name || name.length < 3) continue;
      names.add(name);
      for (const group of CITY_SPELLINGS)
        if (group[0] === name) for (const other of group) names.add(other);
    }
  }
  for (const name of [...names].sort((a, b) => b.length - a.length)) {
    const shorter = text.replace(
      new RegExp(
        `[\\s,|–(-]+(?:in |at )?${escape(name)}(?:\\s*,\\s*(?:[A-Z]{2}|USA|India|UK))?\\s*\\)?\\s*$`,
        "i",
      ),
      "",
    );
    // "Head of India" keeps its place: it is part of the job's name.
    if (
      shorter.length >= 4 &&
      !/\b(of|for|the|and|in|at|to|with)$/i.test(shorter) &&
      (shorter.match(/\(/g)?.length ?? 0) ===
        (shorter.match(/\)/g)?.length ?? 0)
    )
      text = shorter;
  }
  text = text.replace(/[\s,|–-]+$/, "").trim();
  return text.length >= 3 ? text : raw;
}

const WORK_LABELS: Record<string, string> = {
  hybrid: "Hybrid",
  onsite: "Office",
};

type PlacedJob = Parameters<typeof remoteText>[0] & {
  locations: Parameters<typeof placeName>[0][];
  workplace_type: string;
  location_count?: number;
};

/** A job's places by name, each once: "Bengaluru, India". */
export const jobPlaceNames = (job: Pick<PlacedJob, "locations">): string[] => [
  ...new Set(job.locations.map(placeName).filter(Boolean)),
];

/**
 * Where the work is done, as on every job card. Remote jobs say from which
 * country ("Remote, USA only"); others name the place and how many more
 * ("Bengaluru, India · 4 locations · Hybrid").
 */
export function jobWhere(job: PlacedJob, home?: string[]): string {
  const remote = remoteText(job, home);
  if (remote) return remote;
  const names = jobPlaceNames(job);
  const count = Math.max(names.length, job.location_count ?? 1);
  return [
    names[0],
    count > 1 ? `${count} locations` : null,
    WORK_LABELS[job.workplace_type],
  ]
    .filter(Boolean)
    .join(" · ");
}
