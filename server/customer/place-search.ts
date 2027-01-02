import english from "i18n-iso-countries/langs/en.json" with { type: "json" };
import type { Pool } from "pg";
import { knownCityIn, shownCity } from "../../src/shared/job-text.ts";
import { getPublicDiscoveryCache, setPublicDiscoveryCache } from "./cache.ts";
import { CUSTOMER_ELIGIBLE_SQL } from "./eligibility.ts";

/**
 * Places typed in the search box (Dec 23 test: "designer bengaluru" listed US
 * and Dubai jobs). A country, city or state at the start or end of the search
 * becomes a place to filter by, "remote" becomes the remote filter, and only
 * the rest is searched as words.
 */

/** Spellings of one city; the first is the usual one. */
export const CITY_NAMES: ReadonlyArray<readonly string[]> = [
  ["bengaluru", "bangalore"],
  ["mumbai", "navi mumbai", "bombay"],
  [
    "delhi",
    "new delhi",
    "delhi ncr",
    "gurugram",
    "gurgaon",
    "noida",
    "greater noida",
    "faridabad",
    "ghaziabad",
  ],
  ["london", "city of london", "greater london"],
  ["new york", "new york city", "nyc", "manhattan", "brooklyn"],
  [
    "san francisco",
    "san francisco bay area",
    "sf bay area",
    "south san francisco",
  ],
  ["gurugram", "gurgaon"],
  ["chennai", "madras"],
  ["kolkata", "calcutta"],
  ["munich", "münchen"],
  ["cologne", "köln"],
  ["vienna", "wien"],
  ["zurich", "zürich"],
  ["prague", "praha"],
  ["warsaw", "warszawa"],
  ["lisbon", "lisboa"],
  ["milan", "milano"],
  ["rome", "roma"],
  ["copenhagen", "københavn"],
  ["tel aviv", "tel aviv-yafo"],
];
/** Short forms people type, never a company's own spelling. */
const CITY_SHORT: Record<string, string> = {
  blr: "bengaluru",
  ncr: "delhi",
  sf: "san francisco",
  "bay area": "san francisco",
};
const COUNTRY_SHORT: Record<string, string> = {
  us: "US",
  usa: "US",
  america: "US",
  uk: "GB",
  britain: "GB",
  england: "GB",
  uae: "AE",
  holland: "NL",
  "south korea": "KR",
  russia: "RU",
  vietnam: "VN",
};

const plain = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const COUNTRIES = new Map<string, string>([
  ...Object.entries(english.countries)
    .filter(([code]) => code !== "XK")
    .flatMap(([code, names]) =>
      (Array.isArray(names) ? names : [names]).map(
        (name) => [plain(String(name)), code] as const,
      ),
    ),
  ...Object.entries(COUNTRY_SHORT),
]);

/** Every spelling of the city a person typed. */
function citySpellings(name: string): string[] {
  const full = CITY_SHORT[name] ?? name;
  // "gurgaon" means that city; "delhi" means the whole Delhi area.
  const group =
    CITY_NAMES.find((names) => plain(names[0]) === full) ??
    CITY_NAMES.find(
      (names) =>
        names[0] !== "delhi" && names.some((item) => plain(item) === full),
    );
  return group ? group.map(plain) : [full];
}

export type PlaceBook = {
  /** Plain city name -> how companies write it (lower case) and its jobs. */
  cities: Map<string, { stored: string[]; jobs: number }>;
  states: Map<string, { stored: string[]; jobs: number }>;
  /** " title words " of every listed job. */
  titles: string[];
  /**
   * For the city filter: the city as we show it, lower case ("bengaluru"),
   * with every stored spelling ("bangalore", "in - bangalore") and the
   * countries it is in.
   */
  shown: Map<string, { stored: Set<string>; countries: Map<string, number> }>;
  /** State or region, lower case, with its countries. */
  stateCountries: Map<string, Map<string, number>>;
};

export type TypedPlace = {
  /** Stored spellings, lower case. */
  cities: string[];
  states: string[];
  countries: string[];
};

export type PlaceSearch = {
  /** What is left to search as words; may be empty. */
  words: string;
  place: TypedPlace | null;
  remote: boolean;
};

export function buildPlaceBook(
  places: Array<{
    city: string | null;
    state: string | null;
    country?: string | null;
    jobs: number;
  }>,
  titles: string[],
): PlaceBook {
  const book: PlaceBook = {
    cities: new Map(),
    states: new Map(),
    titles: titles.map((title) => ` ${plain(title)} `),
    shown: new Map(),
    stateCountries: new Map(),
  };
  const addCountry = (
    countries: Map<string, number>,
    code: string | null | undefined,
    jobs: number,
  ) => {
    if (code) countries.set(code, (countries.get(code) ?? 0) + jobs);
  };
  const add = (
    map: PlaceBook["cities"],
    name: string,
    stored: string,
    jobs: number,
  ) => {
    if (!name) return;
    const entry = map.get(name) ?? { stored: [], jobs: 0 };
    if (!entry.stored.includes(stored)) entry.stored.push(stored);
    entry.jobs += jobs;
    map.set(name, entry);
  };
  for (const row of places) {
    if (row.city) {
      const name = shownCity(
        knownCityIn(row.city) ?? row.city.split(/[,/]/)[0],
      ).toLowerCase();
      const entry = book.shown.get(name) ?? {
        stored: new Set<string>(),
        countries: new Map<string, number>(),
      };
      entry.stored.add(row.city.toLowerCase());
      addCountry(entry.countries, row.country, row.jobs);
      book.shown.set(name, entry);
    }
    if (row.state) {
      const name = row.state.toLowerCase();
      const countries =
        book.stateCountries.get(name) ?? new Map<string, number>();
      addCountry(countries, row.country, row.jobs);
      book.stateCountries.set(name, countries);
    }
    // "Bengaluru, Karnataka" and "Berlin/Remote" count for their first part.
    if (row.city)
      add(
        book.cities,
        plain(row.city.split(/[,/]/)[0]),
        row.city.toLowerCase(),
        row.jobs,
      );
    if (row.state)
      add(book.states, plain(row.state), row.state.toLowerCase(), row.jobs);
  }
  return book;
}

const mainCountry = (countries: Map<string, number> | undefined) =>
  [...(countries ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0];

/** Picked cities: every stored spelling, and the country each one is in. */
export function pickedCities(names: string[], book: PlaceBook) {
  const stored = new Set<string>();
  const countries = new Set<string>();
  for (const name of names) {
    const shown = shownCity(name).toLowerCase();
    stored.add(shown).add(name.toLowerCase());
    const entry = book.shown.get(shown);
    for (const spelling of entry?.stored ?? []) stored.add(spelling);
    const country = mainCountry(entry?.countries);
    if (country) countries.add(country);
  }
  return { stored: [...stored], countries: [...countries] };
}

/** The countries of picked states ("Texas" is in the US). */
export const pickedStateCountries = (names: string[], book: PlaceBook) =>
  names
    .map((name) => mainCountry(book.stateCountries.get(name.toLowerCase())))
    .filter((code): code is string => Boolean(code));

function findPlace(name: string, book: PlaceBook): TypedPlace | null {
  const country = COUNTRIES.get(name);
  const spellings = citySpellings(name);
  const cities = spellings
    .map((item) => book.cities.get(item))
    .filter((item) => item !== undefined);
  const knownCity = spellings.length > 1 || cities.length > 0;
  // "california" is the state, though a few jobs give it as the city.
  const inCities = cities.reduce((sum, item) => sum + item.jobs, 0);
  const named = name.length > 3 ? book.states.get(name) : undefined;
  const state =
    named && spellings.length === 1 && named.jobs > inCities ? named : null;
  if (!country && !knownCity && !state) return null;
  if (!country && spellings.length === 1) {
    // "mobile engineer" is not a search in Mobile, Alabama: a word that is in
    // more job titles than places stays a word.
    const jobs = inCities + (state?.jobs ?? 0);
    const inTitles = book.titles.filter((title) =>
      title.includes(` ${name} `),
    ).length;
    if (inTitles > jobs) return null;
  }
  return {
    // A known city with no jobs still has to match nothing, not everything.
    cities: knownCity
      ? [...new Set([...spellings, ...cities.flatMap((item) => item.stored)])]
      : [],
    states: state?.stored ?? [],
    countries: country ? [country] : [],
  };
}

const LONGEST_PLACE = 5;
const JOINING = new Set(["in", "at", "near", "from", "based"]);

/** Splits "remote designer jobs in Bangalore" into words, place and remote. */
export function readPlaceSearch(query: string, book: PlaceBook): PlaceSearch {
  const typed = query.replace(/\s+/g, " ").trim();
  let words = typed.split(" ").filter(Boolean);
  const nothing: PlaceSearch = { words: typed, place: null, remote: false };
  if (!words.length) return nothing;

  let remote = false;
  const takeRemote = () => {
    for (const at of [words.length - 1, 0])
      if (words[at] && plain(words[at]) === "remote") {
        words = words.filter((_, index) => index !== at);
        remote = true;
      }
  };
  const dropEnd = () => {
    while (words.length && JOINING.has(plain(words[words.length - 1])))
      words = words.slice(0, -1);
  };

  takeRemote();
  let place: TypedPlace | null = null;
  for (let size = Math.min(LONGEST_PLACE, words.length); size; size--) {
    place = findPlace(plain(words.slice(-size).join(" ")), book);
    if (place) {
      words = words.slice(0, -size);
      dropEnd();
      break;
    }
  }
  if (!place)
    for (
      let size = Math.min(LONGEST_PLACE, words.length - 1);
      size > 0;
      size--
    ) {
      place = findPlace(plain(words.slice(0, size).join(" ")), book);
      if (place) {
        words = words.slice(size);
        break;
      }
    }
  if (place) takeRemote();
  if (!place && !remote) return nothing;
  dropEnd();
  // "designer jobs in Berlin": every result is a job, so the word adds nothing.
  words = words.filter((word) => !/^jobs?$/i.test(word));
  return { words: words.join(" "), place, remote };
}

const BOOK_KEY = "place-book";
const BOOK_TTL_MS = 5 * 60_000;
const loading = new WeakMap<Pool, Promise<PlaceBook>>();

/** Cities, states and titles of the jobs customers can see. */
export async function getPlaceBook(pool: Pool): Promise<PlaceBook> {
  const cached = getPublicDiscoveryCache<PlaceBook>(BOOK_KEY);
  if (cached) return cached;
  const running = loading.get(pool);
  if (running) return running;
  const from = `
    from public.jobs j
    join public.companies c on c.id = j.company_id
    join public.job_effective_values e on e.job_id = j.id`;
  const load = Promise.all([
    pool.query(
      `select l.city, l.state_or_region as state, l.country_code as country, count(distinct j.id)::int as jobs
       ${from}
       join public.job_effective_locations l on l.job_id = j.id
       where ${CUSTOMER_ELIGIBLE_SQL}
         and (l.city is not null or l.state_or_region is not null)
       group by l.city, l.state_or_region, l.country_code`,
    ),
    pool.query(
      `select e.title_normalized as title ${from} where ${CUSTOMER_ELIGIBLE_SQL}`,
    ),
  ])
    .then(([places, titles]) => {
      const book = buildPlaceBook(
        places.rows,
        titles.rows.map((row) => String(row.title)),
      );
      setPublicDiscoveryCache(BOOK_KEY, book, BOOK_TTL_MS);
      return book;
    })
    .finally(() => loading.delete(pool));
  loading.set(pool, load);
  return load;
}

/** SQL for jobs located in the typed place, or remote and open to it. */
export function typedPlaceCondition(
  place: TypedPlace,
  remote: boolean,
  push: (value: unknown) => string,
): string {
  const located: string[] = [];
  const parts: string[] = [];
  if (place.cities.length)
    located.push(`lower(l.city) = any(${push(place.cities)}::text[])`);
  if (place.states.length)
    located.push(
      `lower(l.state_or_region) = any(${push(place.states)}::text[])`,
    );
  if (place.countries.length) {
    const pCountries = push(place.countries);
    located.push(`l.country_code = any(${pCountries}::text[])`);
    parts.push(`(e.workplace_type = 'remote' and (
      case when jsonb_typeof(e.data->'remote_eligible_countries') = 'array'
           then e.data->'remote_eligible_countries'
           else to_jsonb(j.remote_eligible_countries)
      end
    ) ?| ${pCountries}::text[])`);
    // "remote india" also means remote jobs open to the whole world.
    if (remote)
      parts.push(
        `coalesce(e.remote_eligibility, j.remote_eligibility) = 'worldwide'`,
      );
  }
  parts.push(`exists (
    select 1 from public.job_effective_locations l
    where l.job_id = j.id and (${located.join(" or ")})
  )`);
  return `(${parts.join(" or ")})`;
}
