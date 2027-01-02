import type { Pool } from "pg";
import { resolveRoleScope, storedRoleCondition } from "../roles/scope.ts";
import { CustomerError } from "../../src/shared/customer.ts";
import {
  type CustomerFacetOption,
  type CustomerFeedResponse,
  type CustomerFilterFacets,
  type CustomerJobCardItem,
  type CustomerSearchFilters,
  type CustomerSortOption,
  type CustomerSuggestion,
} from "../../src/shared/jobs-discovery.ts";
import { getPublicDiscoveryCache, setPublicDiscoveryCache } from "./cache.ts";
import {
  customerCardsSql,
  customerListedSql,
  placesOf,
  sameJobs,
} from "./duplicates.ts";
import { countryNameFromCode, mapRowToCustomerJobCard } from "./eligibility.ts";
import { matchReasons } from "./match-reasons.ts";
import {
  getPlaceBook,
  pickedCities,
  pickedStateCountries,
  readPlaceSearch,
  typedPlaceCondition,
} from "./place-search.ts";
import {
  KNOWN_REGIONS,
  REGION_COUNTRY_SETS,
  regionsOfCountries,
} from "./regions.ts";
import type { JobSignals } from "./signals.ts";
import { cleanLocations, shownCity } from "../../src/shared/job-text.ts";

const ABBREVIATION_MAP: Record<string, string> = {
  sr: "senior",
  jr: "junior",
  fe: "frontend",
  be: "backend",
  fs: "fullstack",
  ml: "machine learning",
  ai: "artificial intelligence",
  swe: "software engineer",
  sde: "software development engineer",
  qa: "quality assurance",
  dev: "developer",
  eng: "engineer",
  mgr: "manager",
};

const SINGULAR_PLURAL_RULES: [RegExp, string][] = [
  [/ies$/i, "y"],
  [/(sh|ch|x|z|s)es$/i, "$1"],
  [/s$/i, ""],
];

function singularize(word: string): string {
  if (word.length <= 3 || word.endsWith("ss") || word.endsWith("us")) {
    return word;
  }
  for (const [pattern, rep] of SINGULAR_PLURAL_RULES) {
    if (pattern.test(word)) {
      const candidate = word.replace(pattern, rep);
      if (candidate.length >= 2) return candidate;
    }
  }
  return word;
}

export type PreparedSearchQuery = {
  raw: string;
  normalized: string;
  expandedPhrase: string;
  phraseLike: string;
  tokens: string[];
  tokenVariants: string[][];
  tsQueryText: string;
  fuzzyEligible: boolean;
};

export function prepareSearchQuery(
  rawQuery: string,
): PreparedSearchQuery | null {
  const raw = rawQuery.replace(/\s+/g, " ").trim();
  if (!raw) return null;

  const normalized = raw
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#.]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return null;

  const rawTokens = normalized.split(" ").filter(Boolean).slice(0, 8);
  const expandedTokens: string[] = [];
  const tokenVariants: string[][] = [];

  for (const tok of rawTokens) {
    const abbr = ABBREVIATION_MAP[tok];
    const cleanVariants = new Set<string>([tok]);
    if (abbr) {
      for (const part of abbr.split(" ")) {
        cleanVariants.add(part);
        expandedTokens.push(part);
      }
    } else {
      expandedTokens.push(tok);
    }
    const sing = singularize(tok);
    cleanVariants.add(sing);
    if (!tok.endsWith("s") && tok.length >= 3) {
      cleanVariants.add(`${tok}s`);
    }
    tokenVariants.push([...cleanVariants].filter((v) => v.length >= 1));
  }

  const expandedPhrase = expandedTokens.join(" ");
  const escapeLike = (val: string) => val.replace(/[\\%_]/g, "\\$&");

  return {
    raw,
    normalized,
    expandedPhrase,
    phraseLike: `%${escapeLike(expandedPhrase)}%`,
    tokens: expandedTokens,
    tokenVariants,
    tsQueryText: expandedPhrase,
    fuzzyEligible: expandedPhrase.length >= 5,
  };
}

type DecodedCursor = {
  v: 1;
  sort: CustomerSortOption;
  n?: number;
  t: string;
  p?: string;
  str?: string;
  id: string;
};

function encodeCursor(payload: DecodedCursor): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function decodeCursor(
  cursor: string | null,
  expectedSort: CustomerSortOption,
): DecodedCursor | null {
  if (!cursor) return null;
  try {
    const raw = Buffer.from(cursor, "base64url").toString("utf8");
    const parsed = JSON.parse(raw) as DecodedCursor;
    if (
      !parsed ||
      parsed.v !== 1 ||
      parsed.sort !== expectedSort ||
      typeof parsed.id !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(parsed.id) ||
      typeof parsed.t !== "string" ||
      Number.isNaN(Date.parse(parsed.t))
    ) {
      throw new Error("Invalid cursor fields");
    }
    if (parsed.n !== undefined && typeof parsed.n !== "number") {
      throw new Error("Invalid numeric cursor");
    }
    if (parsed.p !== undefined && Number.isNaN(Date.parse(parsed.p))) {
      throw new Error("Invalid published timestamp cursor");
    }
    if (parsed.str !== undefined && typeof parsed.str !== "string") {
      throw new Error("Invalid string cursor");
    }
    return parsed;
  } catch {
    throw new CustomerError(
      400,
      "INVALID_CURSOR",
      "Pagination cursor is invalid or expired.",
    );
  }
}

function formatLabel(value: string): string {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

const DISCOVERED_INTERVALS: Record<string, string | null> = {
  "24h": "24 hours",
  "3d": "3 days",
  "7d": "7 days",
  "14d": "14 days",
  "30d": "30 days",
  any: null,
};

export async function recordCustomerSearchEvent(
  pool: Pool,
  params: {
    eventType:
      | "search_performed"
      | "filters_applied"
      | "no_result_search"
      | "recommendation_viewed"
      | "preference_updated";
    userId?: string | null;
    filterMeta: Record<string, unknown>;
    resultCount: number;
  },
): Promise<void> {
  try {
    await pool.query(
      `insert into public.customer_search_events (event_type, user_id, filter_meta, result_count)
       values ($1, $2, $3::jsonb, $4)`,
      [
        params.eventType,
        params.userId ?? null,
        JSON.stringify(params.filterMeta),
        Math.max(0, Math.floor(params.resultCount)),
      ],
    );
  } catch {
    // Analytics must never interrupt job discovery
  }
}

/** Up to this many words, a search matches titles, roles and companies only. */
export const SHORT_QUERY_MAX_WORDS = 3;

/** How close a mistyped word must be to a word in the title, 0 to 1. */
const FUZZY_WORD_SIMILARITY = 0.4;

/** 'a & (b | c)' -> 'a:A & (b:A | c:A)': match title words only. */
function titleWeighted(tsQuery: string): string {
  return tsQuery.replace(/([a-z0-9]+)/gi, "$1:A");
}

const jsonList = (name: string) =>
  `(case when jsonb_typeof(e.data->'${name}') = 'array'
         then e.data->'${name}'
         else to_jsonb(j.${name}) end)`;
const OPEN_COUNTRIES = jsonList("remote_eligible_countries");
const OPEN_REGIONS = jsonList("remote_eligible_regions");
const REMOTE_RULE =
  "coalesce(e.remote_eligibility, j.remote_eligibility, 'unknown')";
const regionIn = (param: string) =>
  `exists (select 1 from jsonb_array_elements_text(${OPEN_REGIONS}) rr(name)
             where lower(btrim(rr.name)) = any(${param}::text[]))`;
const HAS_COUNTRY = `exists (
  select 1 from public.job_effective_locations l
  where l.job_id = j.id and l.country_code is not null)`;
const locatedIn = (param: string) => `exists (
  select 1 from public.job_effective_locations l
  where l.job_id = j.id and l.country_code = any(${param}::text[]))`;

/** Titles that say more than five years of experience. */
const SENIOR_WORDS = [
  "senior",
  "sr",
  "snr",
  "lead",
  "principal",
  "staff",
  "head",
  "director",
  "vp",
  "chief",
];

async function buildSearchWhere(
  pool: Pool,
  filters: CustomerSearchFilters,
  options: {
    signals?: JobSignals | null;
    /** Only these jobs: a person's saved list. */
    only?: string[];
    /** false: every posting, not one card per opening (place counts). */
    oneCard?: boolean;
  } = {},
) {
  const listedSql = await customerListedSql(pool);
  // Parts of the "match" order, written only when that order is used: an
  // unused $n makes Postgres reject the query.
  const score: (() => string)[] = [];
  // "designer bengaluru": "designer" is searched, Bengaluru is a place.
  const typed = filters.q.trim()
    ? readPlaceSearch(filters.q, await getPlaceBook(pool))
    : null;
  const prepared = prepareSearchQuery(typed?.words ?? "");

  let matchedRoleIds: string[] = [];
  let exactRoleIds: string[] = [];
  let aliasExactRoleIds: string[] = [];
  let aliasLikeRoleIds: string[] = [];
  let matchedCatIds: string[] = [];
  let matchedCompIds: string[] = [];
  let exactCompIds: string[] = [];
  let variantTsQuery: string | null = null;

  if (prepared) {
    const cleanGroups = prepared.tokenVariants
      .map((group) => [
        ...new Set(
          group
            .map((t) => t.replace(/[^a-z0-9]/gi, "").toLowerCase())
            .filter((t) => t.length >= 1),
        ),
      ])
      .filter((g) => g.length > 0);
    if (cleanGroups.length > 0) {
      variantTsQuery = cleanGroups
        .map((g) => (g.length > 1 ? `(${g.join(" | ")})` : g[0]))
        .join(" & ");
    }

    const [roleMatchRes, catMatchRes, compMatchRes] = await Promise.all([
      pool.query(
        `select
           jr.id,
           bool_or(lower(jr.name) = $1) as is_role_exact,
           bool_or(ra.normalized_title = $1 or ra.normalized_title = $3) as is_alias_exact,
           bool_or(ra.normalized_title ilike $2) as is_alias_like
         from public.job_roles jr
         left join public.role_aliases ra on ra.role_id = jr.id and ra.is_enabled
         where jr.is_enabled
           and (
             lower(jr.name) = $1
             or lower(jr.name) ilike $2
             or ra.normalized_title = $1
             or ra.normalized_title = $3
             or ra.normalized_title ilike $2
           )
         group by jr.id`,
        [prepared.expandedPhrase, prepared.phraseLike, prepared.normalized],
      ),
      pool.query(
        `select id from public.job_categories
         where is_enabled and lower(name) ilike $1`,
        [prepared.phraseLike],
      ),
      pool.query(
        `select id, lower(name) = $1 as is_exact
         from public.companies
         where status = 'active' and lower(name) ilike $2
         limit 100`,
        [prepared.expandedPhrase, prepared.phraseLike],
      ),
    ]);
    matchedRoleIds = roleMatchRes.rows.map((r) => String(r.id));
    exactRoleIds = roleMatchRes.rows
      .filter((r) => r.is_role_exact)
      .map((r) => String(r.id));
    aliasExactRoleIds = roleMatchRes.rows
      .filter((r) => r.is_alias_exact)
      .map((r) => String(r.id));
    aliasLikeRoleIds = roleMatchRes.rows
      .filter((r) => r.is_alias_like)
      .map((r) => String(r.id));
    matchedCatIds = catMatchRes.rows.map((r) => String(r.id));
    matchedCompIds = compMatchRes.rows.map((r) => String(r.id));
    exactCompIds = compMatchRes.rows
      .filter((r) => r.is_exact)
      .map((r) => String(r.id));
  }

  const values: unknown[] = [];
  const push = (val: unknown) => {
    values.push(val);
    return `$${values.length}`;
  };

  const whereClauses: string[] = [listedSql];

  let searchSqlRefs: {
    pExp: string;
    pLike: string;
    pOrigLike: string;
    pTs: string | null;
    fuzzyCond: string;
  } | null = null;

  // Everything the typed words ask for; joined with "and" below.
  const typedClauses: string[] = [];
  if (prepared) {
    const pExp = push(prepared.expandedPhrase);
    const pLike = push(prepared.phraseLike);
    const pOrigLike = push(`%${prepared.raw.replace(/[\\%_]/g, "\\$&")}%`);
    const titleWordsOnly = prepared.tokens.length <= SHORT_QUERY_MAX_WORDS;
    const pVarTs = variantTsQuery
      ? push(titleWordsOnly ? titleWeighted(variantTsQuery) : variantTsQuery)
      : null;

    let fuzzyCond = "false";
    if (prepared.fuzzyEligible) {
      const fuzzyThreshold = prepared.expandedPhrase.length >= 10 ? 0.36 : 0.48;
      const maxLenDiff = Math.max(
        4,
        Math.floor(prepared.expandedPhrase.length * 0.25),
      );
      const pLen = push(prepared.expandedPhrase.length);
      const pMaxDiff = push(maxLenDiff);
      // For typing mistakes. Every word still has to look like a word of the
      // title or role, so a similar title never hides that one was ignored.
      const everyWord = prepared.tokens
        .filter((token) => token.length >= 3)
        .map((token) => {
          const pWord = push(token);
          return `greatest(word_similarity(${pWord}, lower(e.title_normalized)), word_similarity(${pWord}, lower(coalesce(r.name, '')))) >= ${FUZZY_WORD_SIMILARITY}`;
        });
      fuzzyCond = `(${[
        `((lower(e.title_normalized) % ${pExp} and similarity(lower(e.title_normalized), ${pExp}) >= ${fuzzyThreshold} and abs(char_length(e.title_normalized) - ${pLen}) <= ${pMaxDiff})
          or (r.id is not null and lower(r.name) % ${pExp} and similarity(lower(r.name), ${pExp}) >= ${fuzzyThreshold} and abs(char_length(r.name) - ${pLen}) <= ${pMaxDiff}))`,
        ...everyWord,
      ].join(" and ")})`;
    }

    // Index-friendly WHERE branches (no unindexed regexp_replace inside WHERE!)
    // Dec 14 review: "designer" returned 401 jobs, mostly with the word only in
    // the description. A short search (up to 3 words) matches the title, the
    // stored role, the category or the company only; description text counts
    // from 4 words up. search_document weights the title "A" (migration
    // 20261215010000), so 'word:A' matches title words only.
    const titleOnly = prepared.tokens.length <= SHORT_QUERY_MAX_WORDS;
    const indexBranches: string[] = [
      `lower(e.title_normalized) ilike ${pLike}`,
      `lower(j.title_original) ilike ${pOrigLike}`,
    ];
    // Pushed only when used: an unused $n makes Postgres reject the query.
    const pTs = titleOnly ? null : push(prepared.tsQueryText);
    if (!titleOnly) {
      indexBranches.push(
        `e.search_document @@ websearch_to_tsquery('simple', ${pTs})`,
        `exists (select 1 from public.job_departments jd where jd.job_id = j.id and lower(jd.normalized_name) ilike ${pLike})`,
      );
    }
    if (pVarTs) {
      indexBranches.push(
        `e.search_document @@ to_tsquery('simple', ${pVarTs})`,
      );
    }
    if (matchedRoleIds.length > 0) {
      // A role named in the search box matches jobs by their stored role tag.
      const pMRoles = push(matchedRoleIds);
      indexBranches.push(storedRoleCondition("j", pMRoles));
    }
    if (matchedCatIds.length > 0) {
      const pMCats = push(matchedCatIds);
      indexBranches.push(`e.job_category_id = any(${pMCats}::text[])`);
    }
    if (matchedCompIds.length > 0) {
      const pMComps = push(matchedCompIds);
      indexBranches.push(`j.company_id = any(${pMComps}::uuid[])`);
    }
    if (prepared.fuzzyEligible) {
      indexBranches.push(fuzzyCond);
    }
    typedClauses.push(`(${indexBranches.join(" or ")})`);
    searchSqlRefs = { pExp, pLike, pOrigLike, pTs, fuzzyCond };
  }
  if (typed?.place)
    typedClauses.push(typedPlaceCondition(typed.place, typed.remote, push));
  if (typed?.remote) typedClauses.push("e.workplace_type = 'remote'");
  if (typed && (typed.place || typed.remote)) {
    // The same words as a title ("Remote Sensing Engineer") or a company
    // ("London Stock Exchange") still match as they were typed.
    const whole = filters.q
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
    const pWhole = push(`% ${whole} %`);
    const asWords = (column: string) =>
      `' ' || regexp_replace(lower(${column}), '[^[:alnum:]]+', ' ', 'g') || ' '`;
    whereClauses.push(
      `((${typedClauses.join(" and ")})
        or ${asWords("e.title_normalized")} like ${pWhole}
        or ${typed.words ? `${asWords("c.name")} like ${pWhole}` : `lower(c.name) = ${push(whole)}`})`,
    );
  } else whereClauses.push(...typedClauses);

  // Filters: OR within category, AND across categories
  // Role filter: the stored role tag only (job_role_tags), never title text.
  // Same-role group by default; adjacent roles only with adjacent=1.
  let roleScope: CustomerFeedResponse["role_scope"] = undefined;
  let roleWords: string[] = [];
  if (filters.roles.length) {
    const scope = await resolveRoleScope(pool, filters.roles);
    const ids = [
      ...scope.same,
      ...(filters.adjacent ? scope.adjacent.map((role) => role.id) : []),
    ];
    whereClauses.push(storedRoleCondition("j", push(ids)));
    const chosen = (
      await pool.query(
        `select id, name from public.job_roles where id = any($1::text[]) order by name`,
        [filters.roles],
      )
    ).rows.map((row) => ({ id: String(row.id), name: String(row.name) }));
    roleWords = chosen.flatMap((role) => role.name.toLowerCase().split(/\W+/));
    score.push(
      () =>
        `(case when ${storedRoleCondition("j", push(filters.roles))} then 40 else 20 end)`,
    );
    roleScope = {
      roles: scope.same,
      chosen,
      adjacent: scope.adjacent,
      adjacent_included: Boolean(filters.adjacent),
    };
  }

  if (filters.categories.length) {
    const pCats = push(filters.categories);
    whereClauses.push(`e.job_category_id = any(${pCats}::text[])`);
  }

  if (filters.countries.length) {
    // The person's own countries. A remote job counts when it is open to one
    // of them; an office or hybrid job when it is there, and in the picked
    // cities or states of a country when there are any.
    const pHome = push(filters.countries);
    const pRegions = push(regionsOfCountries(filters.countries));
    const pKnown = push(KNOWN_REGIONS);
    const openTo = `case
      when ${REMOTE_RULE} = 'worldwide' then true
      when jsonb_array_length(${OPEN_COUNTRIES}) > 0 then ${OPEN_COUNTRIES} ?| ${pHome}::text[]
      when ${regionIn(pRegions)} then true
      when ${regionIn(pKnown)} then false
      else ${locatedIn(pHome)}
        or (not ${HAS_COUNTRY} and coalesce(jsonb_array_length(${OPEN_REGIONS}), 0) = 0)
    end`;
    const places: string[] = [];
    const named = new Set<string>();
    if (filters.cities.length || filters.regions.length) {
      const book = await getPlaceBook(pool);
      if (filters.cities.length) {
        const picked = pickedCities(filters.cities, book);
        for (const code of picked.countries) named.add(code);
        places.push(`lower(l.city) = any(${push(picked.stored)}::text[])`);
      }
      if (filters.regions.length) {
        for (const code of pickedStateCountries(filters.regions, book))
          named.add(code);
        places.push(
          `lower(l.state_or_region) = any(${push(filters.regions.map((r) => r.toLowerCase()))}::text[])`,
        );
      }
    }
    const whole = filters.countries.filter((code) => !named.has(code));
    if (whole.length)
      places.push(`l.country_code = any(${push(whole)}::text[])`);
    whereClauses.push(`(case when e.workplace_type = 'remote'
      then ${openTo}
      else exists (
        select 1 from public.job_effective_locations l
        where l.job_id = j.id and (${places.join(" or ")}))
      end)`);
    // A remote job that says it is open to the person goes above one that
    // only lists their country, and that above one that says nothing.
    score.push(
      () => `(case
        when e.workplace_type is distinct from 'remote' then 12
        when ${REMOTE_RULE} = 'worldwide'
          or ${OPEN_COUNTRIES} ?| ${pHome}::text[]
          or ${regionIn(pRegions)} then 12
        when ${locatedIn(pHome)} then 8
        else 0 end)`,
    );
  } else if (filters.regions.length || filters.cities.length) {
    const places: string[] = [];
    const parts = [
      `(e.workplace_type = 'remote' and ${REMOTE_RULE} = 'worldwide')`,
    ];
    if (filters.regions.length) {
      const pRegions = push(filters.regions.map((r) => r.toLowerCase()));
      places.push(`lower(l.state_or_region) = any(${pRegions}::text[])`);
      parts.push(`(e.workplace_type = 'remote'
        and ${REMOTE_RULE} = 'region_restricted' and ${regionIn(pRegions)})`);
    }
    if (filters.cities.length) {
      const picked = pickedCities(filters.cities, await getPlaceBook(pool));
      places.push(`lower(l.city) = any(${push(picked.stored)}::text[])`);
    }
    parts.push(`exists (
      select 1 from public.job_effective_locations l
      where l.job_id = j.id and (${places.join(" or ")}))`);
    whereClauses.push(`(${parts.join(" or ")})`);
  }

  if (filters.workplaces.length) {
    const pWp = push(filters.workplaces);
    whereClauses.push(`e.workplace_type = any(${pWp}::text[])`);
  }

  if (filters.employments.length) {
    const pEmp = push(filters.employments);
    whereClauses.push(`e.employment_type = any(${pEmp}::text[])`);
  }

  // Experience answer: keep jobs whose level fits. Without a level, or with
  // the level that is part of the picked role itself ("Engineering Manager"),
  // the title must not ask for more ("Sr Data Scientist").
  if (filters.seniorities.length) {
    const levels = filters.seniorities.filter((level) => level !== "unknown");
    const open = ["unknown"];
    if (filters.experience && filters.experience !== "5+")
      for (const level of ["manager", "lead", "director", "staff", "principal"])
        if (roleWords.includes(level)) open.push(level);
    const asksMore =
      filters.experience && filters.experience !== "5+"
        ? ` and e.title_normalized !~* ${push(
            `\\m(${SENIOR_WORDS.filter((word) => !roleWords.includes(word)).join("|")})\\M`,
          )}`
        : "";
    const level = "coalesce(e.seniority_level, 'unknown')";
    const pLevels = push(levels);
    whereClauses.push(
      `(${level} = any(${pLevels}::text[])
        or (${level} = any(${push(open)}::text[])${asksMore}))`,
    );
    score.push(
      () => `(case when ${level} = any(${pLevels}::text[]) then 15 else 5 end)`,
    );
  }

  if (filters.companies.length) {
    // Looked up first: with the names inside the big query the database read
    // every job for one company, 30 seconds on the live site (2 Jan 2027).
    const found = await pool.query(
      `select c.id from public.companies c
        where lower(c.id::text) = any($1::text[]) or lower(c.slug) = any($1::text[])`,
      [filters.companies.map((c) => c.toLowerCase())],
    );
    whereClauses.push(
      `j.company_id = any(${push(found.rows.map((row) => row.id))}::uuid[])`,
    );
  }

  // "24h" is a rolling 24 hours on first_seen_at (was a fixed 9 AM IST day).
  {
    const intervalText = DISCOVERED_INTERVALS[filters.discovered];
    if (intervalText) {
      whereClauses.push(
        `j.first_seen_at >= now() - interval '${intervalText}'`,
      );
    }
  }

  if (
    filters.salaryMin !== null &&
    filters.salaryCurrency &&
    filters.salaryPeriod
  ) {
    const pCur = push(filters.salaryCurrency);
    const pPer = push(filters.salaryPeriod);
    const pMin = push(filters.salaryMin);
    whereClauses.push(`exists (
      select 1 from public.job_salary_ranges sr
      where sr.job_id = j.id
        and sr.currency = ${pCur}
        and sr.period = ${pPer}
        and coalesce(sr.maximum_amount, sr.minimum_amount) is not null
        and coalesce(sr.maximum_amount, sr.minimum_amount) >= ${pMin}::numeric
    )`);
  }

  if (options.only)
    whereClauses.push(`j.id = any(${push(options.only)}::uuid[])`);
  const signals = options.signals;
  if (signals) {
    const same = await sameJobs(pool);
    const gone = signals.hidden.flatMap((id) => [
      id,
      ...(same.get(id) ?? []).map((job) => job.id),
    ]);
    if (gone.length)
      whereClauses.push(`j.id <> all(${push([...new Set(gone)])}::uuid[])`);
    for (const [list, points] of [
      [signals.down, -10],
      [signals.up, 5],
    ] as const)
      if (list.length)
        score.push(
          () => `(${points} * least(2, (
            select count(*) from unnest(${push(list)}::text[]) word
            where ' ' || regexp_replace(lower(e.title_normalized), '[^[:alnum:]+#]+', ' ', 'g') || ' '
              like '% ' || word || ' %')))`,
        );
  }

  const baseFrom = prepared
    ? `
    from public.jobs j
    join public.companies c on c.id = j.company_id
    join public.job_effective_values e on e.job_id = j.id
    join public.job_categories cat on cat.id = e.job_category_id
    left join public.job_roles r on r.id = e.normalized_role_id
  `
    : `
    from public.jobs j
    join public.companies c on c.id = j.company_id
    join public.job_effective_values e on e.job_id = j.id
  `;
  // One opening posted for several places is one card: of the postings that
  // pass the filters, the newest one stays.
  if (options.oneCard !== false) {
    if (whereClauses.length === 1)
      whereClauses[0] = await customerCardsSql(pool);
    else {
      const same = await sameJobs(pool);
      if (same.size) {
        const passed = await pool.query(
          `select j.id ${baseFrom}
           where ${whereClauses.join(" and ")} and j.id = any($${values.length + 1}::uuid[])
           order by j.first_seen_at desc, j.id desc`,
          [...values, [...same.keys()]],
        );
        const shown = new Set<unknown>();
        const others: string[] = [];
        for (const { id } of passed.rows) {
          const group = same.get(String(id));
          if (shown.has(group)) others.push(String(id));
          else shown.add(group);
        }
        if (others.length)
          whereClauses.push(`j.id <> all(${push(others)}::uuid[])`);
      }
    }
  }
  const whereSql = `where ${whereClauses.join(" and ")}`;

  return {
    score,
    prepared,
    values,
    push,
    whereClauses,
    baseFrom,
    whereSql,
    searchSqlRefs,
    exactRoleIds,
    aliasExactRoleIds,
    aliasLikeRoleIds,
    exactCompIds,
    roleScope,
  };
}

/** Jobs matching these filters: the same query the results page counts. */
export async function countPublicJobs(
  pool: Pool,
  filters: CustomerSearchFilters,
): Promise<number> {
  const { baseFrom, whereSql, values } = await buildSearchWhere(pool, filters);
  const result = await pool.query(
    `select count(*)::int as total ${baseFrom} ${whereSql}`,
    values,
  );
  return Number(result.rows[0]?.total ?? 0);
}

/**
 * Every job we ever found for these roles, open or closed, whatever its work
 * type, level or age (Durga, 27 Dec 2026). Each job counts once: a job has one
 * stored role, and linked copies are left out. Jobs our sync found but that
 * are not on the site count too; an admin's own unfinished drafts don't. `titles` are roles typed as
 * free text; they match the words of the job title. No role at all: all jobs.
 */
export async function countJobsEverFound(
  pool: Pool,
  roleIds: string[],
  titles: string[],
): Promise<{ total: number; similar: boolean }> {
  const { same } = await resolveRoleScope(pool, roleIds);
  const any = !roleIds.length && !titles.length;
  const { rows } = await pool.query(
    `select count(*)::int as total
       from public.jobs j
      where not j.duplicate_suppressed
        and not j.admin_blocked
        and not (j.visibility_status = 'draft' and j.source_provider = 'manual')
        and ($3::boolean
          or ${storedRoleCondition("j", "$1")}
          or exists (select 1 from unnest($2::text[]) typed(words)
                      where position(typed.words in lower(j.title_original)) > 0))`,
    [same, titles.map((title) => title.toLowerCase()), any],
  );
  return {
    total: Number(rows[0]?.total ?? 0),
    // The number also covers roles close to the picked ones (same group).
    similar: same.some((id) => !roleIds.includes(id)),
  };
}

export async function searchPublicJobs(
  pool: Pool,
  filters: CustomerSearchFilters,
  options?: {
    userId?: string | null;
    logAnalytics?: boolean;
    /** The signed-in viewer's saved, hidden and "not relevant" jobs. */
    signals?: JobSignals | null;
    only?: string[];
  },
): Promise<CustomerFeedResponse> {
  const cursor = decodeCursor(filters.cursor, filters.sort);
  const {
    prepared,
    values,
    push,
    whereClauses,
    baseFrom,
    whereSql,
    searchSqlRefs,
    exactRoleIds,
    aliasExactRoleIds,
    aliasLikeRoleIds,
    exactCompIds,
    roleScope,
    score,
  } = await buildSearchWhere(pool, filters, {
    signals: options?.signals,
    only: options?.only,
  });

  let total = 0;
  if (whereClauses.length === 1) {
    const cachedTotal =
      getPublicDiscoveryCache<number>("total_eligible_jobs") ??
      getPublicDiscoveryCache<{ total_eligible_jobs: number }>("facets")
        ?.total_eligible_jobs;
    if (cachedTotal !== undefined) {
      total = cachedTotal;
    } else {
      const countResult = await pool.query(
        `select count(*)::int as total ${baseFrom} ${whereSql}`,
        [...values],
      );
      total = Number(countResult.rows[0]?.total ?? 0);
      setPublicDiscoveryCache("total_eligible_jobs", total);
    }
  } else {
    const countResult = await pool.query(
      `select count(*)::int as total ${baseFrom} ${whereSql}`,
      [...values],
    );
    total = Number(countResult.rows[0]?.total ?? 0);
  }

  let relevanceExpr = "0::numeric";
  if (filters.sort === "relevance" && prepared && searchSqlRefs) {
    const { pExp, pLike, pOrigLike, fuzzyCond } = searchSqlRefs;
    const pTs = searchSqlRefs.pTs ?? push(prepared.tsQueryText);
    const pNorm = push(prepared.normalized);

    const tokenTitleConds: string[] = [];
    for (const variants of prepared.tokenVariants) {
      const varPatterns = variants.map(
        (v) => `%${v.replace(/[\\%_]/g, "\\$&")}%`,
      );
      const pVars = push(varPatterns);
      tokenTitleConds.push(
        `(regexp_replace(lower(e.title_normalized), '[^[:alnum:]]+', ' ', 'g') ilike any(${pVars})
          or coalesce(lower(r.name), '') ilike any(${pVars}))`,
      );
    }
    const allTokensMatchExpr = tokenTitleConds.length
      ? `(${tokenTitleConds.join(" and ")})`
      : "false";

    const compExactCond = exactCompIds.length
      ? `j.company_id = any(${push(exactCompIds)}::uuid[])`
      : `lower(c.name) = ${pExp}`;
    const compLikeCond = `lower(c.name) ilike ${pLike}`;

    const roleExactBranch = exactRoleIds.length
      ? `or exists (
           select 1 from public.job_role_mappings rm
           where rm.job_id = j.id and rm.is_primary and rm.role_id = any(${push(exactRoleIds)}::text[])
         )`
      : "";
    const aliasExactBranch = aliasExactRoleIds.length
      ? `when exists (
           select 1 from public.job_role_mappings rm
           where rm.job_id = j.id and rm.role_id = any(${push(aliasExactRoleIds)}::text[])
         ) then 740`
      : "";
    const aliasLikeBranch = aliasLikeRoleIds.length
      ? `when exists (
           select 1 from public.job_role_mappings rm
           where rm.job_id = j.id and rm.role_id = any(${push(aliasLikeRoleIds)}::text[])
         ) then 580`
      : "";

    relevanceExpr = `(
      case when regexp_replace(lower(e.title_normalized), '[^[:alnum:]]+', ' ', 'g') = ${pExp}
             or lower(j.title_original) = ${pNorm} then 1000
           when lower(coalesce(r.name, '')) = ${pExp}
             ${roleExactBranch} then 850
           ${aliasExactBranch}
           when regexp_replace(lower(e.title_normalized), '[^[:alnum:]]+', ' ', 'g') like ${pLike}
             or lower(j.title_original) ilike ${pOrigLike} then 650
           ${aliasLikeBranch}
           when ${allTokensMatchExpr} then 460
           when ${compExactCond} then 430
           when ${compLikeCond} then 400
           when lower(cat.name) ilike ${pLike}
             or exists (
               select 1 from public.job_departments jd
               where jd.job_id = j.id and lower(jd.normalized_name) ilike ${pLike}
             ) then 320
           when ${fuzzyCond} then 220 + round((similarity(${pExp}, lower(e.title_normalized)) * 40)::numeric, 2)
           when e.search_document @@ websearch_to_tsquery('simple', ${pTs})
             then 120 + round((ts_rank(e.search_document, websearch_to_tsquery('simple', ${pTs})) * 40)::numeric, 2)
           else 10
      end
      + (case when j.first_seen_at >= now() - interval '7 days' then 8 else 0 end)
    )::numeric`;
  }

  // Salary comparison expression for salary_desc / salary_asc
  let salarySortExpr = "null::numeric";
  if (filters.sort === "salary_desc" || filters.sort === "salary_asc") {
    const sVals: string[] = [];
    if (filters.salaryCurrency) {
      const pc = push(filters.salaryCurrency);
      sVals.push(`sr.currency = ${pc}`);
    }
    if (filters.salaryPeriod) {
      const pp = push(filters.salaryPeriod);
      sVals.push(`sr.period = ${pp}`);
    } else {
      sVals.push(`sr.period = 'annual'`);
    }
    const sCond = sVals.length ? `and ${sVals.join(" and ")}` : "";
    salarySortExpr = `(
      select max(coalesce(sr.maximum_amount, sr.minimum_amount))
      from public.job_salary_ranges sr
      where sr.job_id = j.id ${sCond}
    )`;
  }

  const sortNumExpr =
    filters.sort === "match" && score.length
      ? `(${score.map((part) => part()).join(" + ")})::numeric`
      : filters.sort === "relevance"
        ? relevanceExpr
        : filters.sort === "salary_desc"
          ? `coalesce(${salarySortExpr}, -1)`
          : filters.sort === "salary_asc"
            ? `coalesce(${salarySortExpr}, 999999999999)`
            : "0::numeric";

  const cursorConditions: string[] = [];
  if (cursor) {
    const pTs = push(cursor.t);
    const pId = push(cursor.id);
    if (filters.sort === "discovered") {
      cursorConditions.push(
        `(j.first_seen_at, j.id) < (${pTs}::timestamptz, ${pId}::uuid)`,
      );
    } else if (filters.sort === "company") {
      const pStr = push(cursor.str ?? "");
      cursorConditions.push(
        `(lower(c.name) > ${pStr} or (lower(c.name) = ${pStr} and (j.first_seen_at, j.id) < (${pTs}::timestamptz, ${pId}::uuid)))`,
      );
    } else if (filters.sort === "salary_asc") {
      const pNum = push(cursor.n ?? 0);
      cursorConditions.push(
        `(${sortNumExpr} > ${pNum}::numeric or (${sortNumExpr} = ${pNum}::numeric and (j.first_seen_at, j.id) < (${pTs}::timestamptz, ${pId}::uuid)))`,
      );
    } else {
      const pNum = push(cursor.n ?? 0);
      cursorConditions.push(
        `(${sortNumExpr}, j.first_seen_at, j.id) < (${pNum}::numeric, ${pTs}::timestamptz, ${pId}::uuid)`,
      );
    }
  }

  const innerOrderBy =
    filters.sort === "discovered"
      ? "order by j.first_seen_at desc, j.id desc"
      : filters.sort === "company"
        ? "order by lower(c.name) asc, j.first_seen_at desc, j.id desc"
        : filters.sort === "salary_asc"
          ? `order by ${sortNumExpr} asc, j.first_seen_at desc, j.id desc`
          : `order by ${sortNumExpr} desc, j.first_seen_at desc, j.id desc`;

  const outerOrderBy =
    filters.sort === "discovered"
      ? "order by s.discovered_at desc, s.job_id desc"
      : filters.sort === "company"
        ? "order by s.sort_company asc, s.discovered_at desc, s.job_id desc"
        : filters.sort === "salary_asc"
          ? "order by s.sort_num asc, s.discovered_at desc, s.job_id desc"
          : "order by s.sort_num desc, s.discovered_at desc, s.job_id desc";

  const pLimit = push(filters.limit + 1);
  const combinedWhere = cursorConditions.length
    ? `${whereSql} and ${cursorConditions.join(" and ")}`
    : whereSql;

  const rowsResult = await pool.query(
    `
    with sliced as (
      select
        j.id as job_id,
        ${sortNumExpr} as sort_num,
        j.first_seen_at as discovered_at,
        coalesce(j.source_published_at, j.first_seen_at) as sort_published,
        lower(c.name) as sort_company
      ${baseFrom}
      ${combinedWhere}
      ${innerOrderBy}
      limit ${pLimit}
    )
    select
      j.id,
      e.title_normalized as title,
      c.id as company_id,
      c.name as company_name,
      c.slug as company_slug,
      c.logo_url as company_logo_url,
      e.normalized_role_id,
      r.name as normalized_role_name,
      e.job_category_id,
      cat.name as job_category_name,
      e.data->'departments_normalized' as departments,
      e.data->'locations' as locations,
      e.workplace_type,
      coalesce(e.remote_eligibility, j.remote_eligibility) as remote_eligibility,
      case when jsonb_typeof(e.data->'remote_eligible_countries') = 'array'
           then e.data->'remote_eligible_countries'
           else to_jsonb(j.remote_eligible_countries)
      end as remote_eligible_countries,
      case when jsonb_typeof(e.data->'remote_eligible_regions') = 'array'
           then e.data->'remote_eligible_regions'
           else to_jsonb(j.remote_eligible_regions)
      end as remote_eligible_regions,
      e.employment_type,
      e.seniority_level,
      e.data->'salary_ranges' as salary_ranges,
      left(nullif(btrim(e.data->>'description_text'), ''), 260) as description_excerpt,
      j.source_published_at,
      j.source_updated_at,
      s.discovered_at,
      to_char(s.discovered_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_discovered_at,
      e.data->>'apply_url' as apply_url,
      (select tr.name from public.job_role_tags rt
         join public.job_roles tr on tr.id = rt.role_id
        where rt.job_id = j.id) as tag_role_name,
      s.sort_num,
      s.sort_published,
      to_char(s.sort_published at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_sort_published,
      s.sort_company
    from sliced s
    join public.jobs j on j.id = s.job_id
    join public.companies c on c.id = j.company_id
    join public.job_effective_values e on e.job_id = j.id
    join public.job_categories cat on cat.id = e.job_category_id
    left join public.job_roles r on r.id = e.normalized_role_id
    ${outerOrderBy}
    `,
    values,
  );

  const hasMore = rowsResult.rows.length > filters.limit;
  const pageRows = hasMore
    ? rowsResult.rows.slice(0, filters.limit)
    : rowsResult.rows;

  const same = await sameJobs(pool);
  const items: CustomerJobCardItem[] = pageRows.map((row) => {
    const card = mapRowToCustomerJobCard(row);
    const group = same.get(card.id);
    const { reasons, gaps } = matchReasons(
      card,
      row.tag_role_name ?? null,
      filters,
    );
    return {
      ...card,
      match_reasons: reasons,
      match_gaps: gaps,
      location_count: group ? Math.max(1, placesOf(group).length) : 1,
      ...(options?.signals
        ? { saved: options.signals.saved.has(card.id) }
        : {}),
    };
  });

  let nextCursor: string | null = null;
  if (hasMore && pageRows.length > 0) {
    const last = pageRows[pageRows.length - 1];
    nextCursor = encodeCursor({
      v: 1,
      sort: filters.sort,
      n: Number(last.sort_num ?? 0),
      t: String(
        last.cursor_discovered_at ?? (last.discovered_at as Date).toISOString(),
      ),
      p: String(
        last.cursor_sort_published ??
          (last.sort_published as Date).toISOString(),
      ),
      str: String(last.sort_company ?? ""),
      id: String(last.id),
    });
  }

  const filtersApplied = (filters.q ? 1 : 0) + countFilters(filters);

  if (options?.logAnalytics) {
    const eventType =
      total === 0
        ? "no_result_search"
        : filtersApplied > 0 && !filters.q
          ? "filters_applied"
          : "search_performed";
    void recordCustomerSearchEvent(pool, {
      eventType,
      userId: options.userId,
      filterMeta: {
        has_q: Boolean(filters.q),
        roles: filters.roles.length,
        categories: filters.categories.length,
        locations:
          filters.countries.length +
          filters.regions.length +
          filters.cities.length,
        workplaces: filters.workplaces,
        employments: filters.employments,
        seniorities: filters.seniorities,
        discovered: filters.discovered,
        sort: filters.sort,
      },
      resultCount: total,
    });
  }

  return {
    items,
    total,
    limit: filters.limit,
    next_cursor: nextCursor,
    has_more: hasMore,
    sort: filters.sort,
    filters_applied: filtersApplied,
    ...(roleScope ? { role_scope: roleScope } : {}),
  };
}

/**
 * Filter options with counts. With a search or filters (Explore), the job type
 * and location counts are for those jobs only: each number is what the list
 * shows after picking that option, with the other filters as they are (Dec 23
 * test: "Full Time (3,634)" next to a search with about 20 jobs).
 */
export async function getPublicFilterFacets(
  pool: Pool,
  filters?: CustomerSearchFilters,
): Promise<CustomerFilterFacets> {
  const base = await getAllJobFacets(pool);
  const context = filters
    ? JSON.stringify([filters.q.toLowerCase(), buildContextKey(filters)])
    : "";
  if (!filters || (!filters.q && !countFilters(filters))) return base;
  const key = `facets:${context}`;
  const cached = getPublicDiscoveryCache<CustomerFilterFacets>(key);
  if (cached) return cached;
  const [forTypes, forWork, forPlaces, same] = await Promise.all([
    buildSearchWhere(pool, { ...filters, employments: [] }),
    buildSearchWhere(pool, { ...filters, workplaces: [] }),
    buildSearchWhere(
      pool,
      { ...filters, countries: [], regions: [], cities: [] },
      { oneCard: false },
    ),
    sameJobs(pool),
  ]);
  const cards = cardIds(same);
  const pJobs = `$${forPlaces.values.length + 1}::uuid[]`;
  const pCards = `$${forPlaces.values.length + 2}::uuid[]`;
  const pRegions = `$${forPlaces.values.length + 3}::jsonb`;
  const [workRes, typesRes, countriesRes] = await Promise.all([
    pool.query(
      `select e.workplace_type as value, count(*)::int as count
       ${forWork.baseFrom} ${forWork.whereSql}
       group by e.workplace_type`,
      forWork.values,
    ),
    pool.query(
      `select e.employment_type as value, count(*)::int as count
       ${forTypes.baseFrom} ${forTypes.whereSql}
       group by e.employment_type`,
      forTypes.values,
    ),
    // Like the location filter: office jobs in the country, remote jobs open
    // to it, and remote jobs open to the whole world or without any country
    // (in every country's number). An opening in several places counts once.
    pool.query(
      `with all_found as materialized (
         select j.id,
           case when e.workplace_type = 'remote' then ${REMOTE_RULE} end as rule,
           case when e.workplace_type = 'remote' then ${OPEN_COUNTRIES} end as open_to,
           case when e.workplace_type = 'remote' then ${OPEN_REGIONS} end as open_regions
         ${forPlaces.baseFrom} ${forPlaces.whereSql}
       ),
       regions as (select key as name, value as codes from jsonb_each(${pRegions})),
       ruled as materialized (
         select f.id as posting, coalesce(g.card, f.id) as id, f.open_to,
           case when f.rule = 'worldwide' then 'anywhere'
                when jsonb_array_length(f.open_to) > 0 then 'countries'
                when exists (select 1 from jsonb_array_elements_text(f.open_regions) n
                               join regions on regions.name = lower(btrim(n))) then 'regions'
                when f.rule is not null and coalesce(jsonb_array_length(f.open_regions), 0) = 0
                 and not exists (select 1 from public.job_effective_locations l
                                  where l.job_id = f.id and l.country_code is not null) then 'anywhere'
                else 'located' end as how,
           f.open_regions
         from all_found f
         left join unnest(${pJobs}, ${pCards}) g(job, card) on g.job = f.id
       ),
       found as (select id, how = 'anywhere' as anywhere from ruled),
       places as (
         select f.id, false as anywhere, l.country_code as code
         from ruled f
         join public.job_effective_locations l on l.job_id = f.posting
         where f.how = 'located' and l.country_code is not null
         union
         select f.id, false, code
         from ruled f
         cross join lateral jsonb_array_elements_text(f.open_to) code
         where f.how = 'countries'
         union
         select f.id, false, code
         from ruled f
         cross join lateral jsonb_array_elements_text(f.open_regions) n
         join regions on regions.name = lower(btrim(n))
         cross join lateral jsonb_array_elements_text(regions.codes) code
         where f.how = 'regions'
       )
       select code as value,
         (count(distinct id) filter (where not coalesce(anywhere, false))
           + (select count(distinct id) from found where anywhere))::int as count
       from places
       group by code
       order by count desc, code asc`,
      [
        ...forPlaces.values,
        cards.jobs,
        cards.cards,
        JSON.stringify(
          Object.fromEntries(
            Object.entries(REGION_COUNTRY_SETS).map(([name, codes]) => [
              name,
              [...codes],
            ]),
          ),
        ),
      ],
    ),
  ]);
  const typeCounts = new Map(
    typesRes.rows.map((row) => [String(row.value), Number(row.count)]),
  );
  const workCounts = new Map(
    workRes.rows.map((row) => [String(row.value), Number(row.count)]),
  );
  const countryCounts = countriesRes.rows.map((row) => ({
    value: String(row.value),
    label: countryNameFromCode(String(row.value)),
    count: Number(row.count),
  }));
  // A picked country stays in the list, so it can be taken off again.
  const picked = filters.countries.filter(
    (code) => !countryCounts.some((option) => option.value === code),
  );
  const facets: CustomerFilterFacets = {
    ...base,
    workplaces: base.workplaces.map((option) => ({
      ...option,
      count: workCounts.get(option.value) ?? 0,
    })),
    employments: base.employments.map((option) => ({
      ...option,
      count: typeCounts.get(option.value) ?? 0,
    })),
    countries: [
      ...countryCounts.slice(0, 50),
      ...countryCounts
        .slice(50)
        .filter((option) => filters.countries.includes(option.value)),
      ...picked.map((code) => ({
        value: code,
        label: countryNameFromCode(code),
        count: 0,
      })),
    ],
  };
  setPublicDiscoveryCache(key, facets);
  return facets;
}

/** Each posting of an opening in several places with its card's id. */
function cardIds(same: Awaited<ReturnType<typeof sameJobs>>) {
  const entries = [...same].map(([id, group]) => [id, group[0].id] as const);
  return {
    jobs: entries.map(([id]) => id),
    cards: entries.map(([, card]) => card),
  };
}

/** How many filters are set, without the search words. */
const countFilters = (filters: CustomerSearchFilters) =>
  filters.roles.length +
  filters.categories.length +
  filters.countries.length +
  filters.regions.length +
  filters.cities.length +
  filters.workplaces.length +
  filters.employments.length +
  filters.seniorities.length +
  filters.companies.length +
  (filters.discovered !== "any" ? 1 : 0) +
  (filters.salaryMin !== null ? 1 : 0);

/** "Bangalore" and "Bengaluru" are one option. */
function mergeCities(
  rows: { value: string; country_code: string; count: number }[],
): CustomerFilterFacets["cities"] {
  const merged = new Map<string, CustomerFilterFacets["cities"][number]>();
  for (const row of rows) {
    const [place] = cleanLocations([
      {
        city: row.value,
        original_location: "",
        country_code: row.country_code,
      },
    ]);
    // Some career pages write "Remote" where the city goes.
    if (!place?.city || /\bremote\b/i.test(place.city)) continue;
    const key = `${place.city.toLowerCase()}|${row.country_code}`;
    const option = merged.get(key);
    if (option) option.count += Number(row.count);
    else
      merged.set(key, {
        value: place.city,
        label: `${place.city}, ${countryNameFromCode(String(row.country_code))}`,
        country_code: String(row.country_code),
        count: Number(row.count),
      });
  }
  return [...merged.values()].sort((a, b) => b.count - a.count);
}

async function getAllJobFacets(pool: Pool): Promise<CustomerFilterFacets> {
  const cached = getPublicDiscoveryCache<CustomerFilterFacets>("facets");
  if (cached) return cached;
  const listedSql = await customerListedSql(pool);
  const cardsSql = await customerCardsSql(pool);
  const cards = cardIds(await sameJobs(pool));
  const cardValues = [cards.jobs, cards.cards];
  const cardJoin =
    "left join unnest($1::uuid[], $2::uuid[]) g(job, card) on g.job = j.id";

  const [
    groupingRes,
    catMetaRes,
    roleMetaRes,
    compMetaRes,
    countriesRes,
    citiesRes,
    salRes,
  ] = await Promise.all([
    pool.query(`
        select
          grouping(
            e.job_category_id,
            rt.role_id,
            e.workplace_type,
            e.employment_type,
            e.seniority_level,
            j.company_id
          ) as grp,
          e.job_category_id,
          rt.role_id as normalized_role_id,
          e.workplace_type,
          e.employment_type,
          e.seniority_level,
          j.company_id,
          count(*)::int as cnt
        from public.jobs j
        join public.companies c on c.id = j.company_id
        join public.job_effective_values e on e.job_id = j.id
        left join public.job_role_tags rt on rt.job_id = j.id
        where ${cardsSql}
        group by grouping sets (
          (),
          (e.job_category_id),
          (rt.role_id),
          (e.workplace_type),
          (e.employment_type),
          (e.seniority_level),
          (j.company_id)
        )
      `),
    pool.query(
      `select id, name, display_order from public.job_categories where is_enabled`,
    ),
    pool.query(
      `select jr.id, jr.name, cat.name as category_name
         from public.job_roles jr
         join public.job_categories cat on cat.id = jr.category_id
         where jr.is_enabled`,
    ),
    pool.query(
      `select id, name, slug from public.companies where status = 'active'`,
    ),
    pool.query(
      `
        select l.country_code as value, count(distinct coalesce(g.card, j.id))::int as count
        from public.jobs j
        ${cardJoin}
        join public.companies c on c.id = j.company_id
        join public.job_effective_values e on e.job_id = j.id
        join public.job_effective_locations l on l.job_id = j.id and l.country_code is not null
        where ${listedSql}
        group by l.country_code
        order by count desc, l.country_code asc
        limit 50
      `,
      cardValues,
    ),
    pool.query(
      `
        select l.city as value, l.country_code, count(distinct coalesce(g.card, j.id))::int as count
        from public.jobs j
        ${cardJoin}
        join public.companies c on c.id = j.company_id
        join public.job_effective_values e on e.job_id = j.id
        join public.job_effective_locations l on l.job_id = j.id
          and l.city is not null
          and l.country_code is not null
        where ${listedSql}
        group by l.city, l.country_code
        order by count desc, l.city asc
        limit 80
      `,
      cardValues,
    ),
    pool.query(`
        select sr.currency, sr.period, count(distinct j.id)::int as count
        from public.jobs j
        join public.companies c on c.id = j.company_id
        join public.job_effective_values e on e.job_id = j.id
        join public.job_salary_ranges sr on sr.job_id = j.id
        where ${listedSql}
          and sr.currency is not null
          and sr.period <> 'unknown'
          and coalesce(sr.maximum_amount, sr.minimum_amount) is not null
        group by sr.currency, sr.period
        order by count desc
      `),
  ]);

  const catMeta = new Map(catMetaRes.rows.map((r) => [String(r.id), r]));
  const roleMeta = new Map(roleMetaRes.rows.map((r) => [String(r.id), r]));
  const compMeta = new Map(compMetaRes.rows.map((r) => [String(r.id), r]));

  let totalEligibleJobs = 0;
  const categoriesList: (CustomerFacetOption & { display_order: number })[] =
    [];
  const rolesList: CustomerFacetOption[] = [];
  const workplacesList: CustomerFacetOption[] = [];
  const employmentsList: CustomerFacetOption[] = [];
  const senioritiesList: CustomerFacetOption[] = [];
  const companiesList: (CustomerFacetOption & { slug: string })[] = [];

  // Bitmask positions for 6 columns: (32, 16, 8, 4, 2, 1) -> single active column = 63 - bit
  for (const row of groupingRes.rows) {
    const grp = Number(row.grp);
    const count = Number(row.cnt);
    if (grp === 63) {
      totalEligibleJobs = count;
    } else if (grp === 31 && row.job_category_id) {
      const m = catMeta.get(String(row.job_category_id));
      if (m) {
        categoriesList.push({
          value: String(m.id),
          label: String(m.name),
          count,
          display_order: Number(m.display_order ?? 0),
        });
      }
    } else if (grp === 47 && row.normalized_role_id) {
      const m = roleMeta.get(String(row.normalized_role_id));
      if (m) {
        rolesList.push({
          value: String(m.id),
          label: String(m.name),
          meta: String(m.category_name),
          count,
        });
      }
    } else if (grp === 55 && row.workplace_type) {
      workplacesList.push({
        value: String(row.workplace_type),
        label: formatLabel(String(row.workplace_type)),
        count,
      });
    } else if (
      grp === 59 &&
      row.employment_type &&
      row.employment_type !== "unknown"
    ) {
      employmentsList.push({
        value: String(row.employment_type),
        label: formatLabel(String(row.employment_type)),
        count,
      });
    } else if (grp === 62 && row.company_id) {
      const m = compMeta.get(String(row.company_id));
      if (m) {
        companiesList.push({
          value: String(m.id),
          label: String(m.name),
          slug: String(m.slug),
          count,
        });
      }
    }
  }

  categoriesList.sort(
    (a, b) =>
      b.count - a.count ||
      a.display_order - b.display_order ||
      a.label.localeCompare(b.label),
  );
  rolesList.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  workplacesList.sort(
    (a, b) => b.count - a.count || a.value.localeCompare(b.value),
  );
  employmentsList.sort(
    (a, b) => b.count - a.count || a.value.localeCompare(b.value),
  );
  senioritiesList.sort(
    (a, b) => b.count - a.count || a.value.localeCompare(b.value),
  );
  companiesList.sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label),
  );

  const currencyMap = new Map<string, number>();
  const periodMap = new Map<string, number>();
  for (const row of salRes.rows) {
    currencyMap.set(
      row.currency,
      (currencyMap.get(row.currency) ?? 0) + Number(row.count),
    );
    periodMap.set(
      row.period,
      (periodMap.get(row.period) ?? 0) + Number(row.count),
    );
  }

  const facets: CustomerFilterFacets = {
    total_eligible_jobs: totalEligibleJobs,
    roles: rolesList.slice(0, 60),
    categories: categoriesList
      .slice(0, 40)
      .map(({ display_order: _, ...c }) => c),
    countries: countriesRes.rows.map((row) => ({
      value: String(row.value),
      label: countryNameFromCode(String(row.value)),
      count: Number(row.count),
    })),
    cities: mergeCities(citiesRes.rows).slice(0, 40),
    workplaces: workplacesList,
    employments: employmentsList,
    seniorities: senioritiesList,
    companies: companiesList.slice(0, 50),
    salary_currencies: [...currencyMap.entries()].map(([value, count]) => ({
      value,
      label: value,
      count,
    })),
    salary_periods: [...periodMap.entries()].map(([value, count]) => ({
      value,
      label: formatLabel(value),
      count,
    })),
    generated_at: new Date().toISOString(),
  };

  setPublicDiscoveryCache("facets", facets);
  return facets;
}

export async function getPublicSuggestions(
  pool: Pool,
  rawQuery: string,
  context?: CustomerSearchFilters,
): Promise<CustomerSuggestion[]> {
  const q = rawQuery.replace(/\s+/g, " ").trim();
  const cacheKey = `suggestions:${q.toLowerCase()}:${context ? buildContextKey(context) : ""}`;
  const cached = getPublicDiscoveryCache<CustomerSuggestion[]>(cacheKey);
  if (cached) return cached;

  const pattern = q ? `%${q.replace(/[\\%_]/g, "\\$&")}%` : "%";
  const listedSql = await customerListedSql(pool);

  const [rolesRes, aliasesRes, companiesRes, locsRes] = await Promise.all([
    pool.query(
      `select jr.id, jr.name, cat.name as category_name,
              count(distinct j.id)::int as job_count
       from public.job_roles jr
       join public.job_categories cat on cat.id = jr.category_id and cat.is_enabled
       left join public.job_effective_values e on e.normalized_role_id = jr.id
       left join public.jobs j on j.id = e.job_id and j.is_customer_eligible
       left join public.companies c on c.id = j.company_id and c.status = 'active'
       where jr.is_enabled
         and ($1 = '%' or jr.name ilike $1 or cat.name ilike $1)
       group by jr.id, jr.name, cat.name
       order by job_count desc, jr.name asc
       limit 5`,
      [pattern],
    ),
    q
      ? pool.query(
          `select ra.title, jr.id as role_id, jr.name as role_name,
                  count(distinct j.id)::int as job_count
           from public.role_aliases ra
           join public.job_roles jr on jr.id = ra.role_id and jr.is_enabled
           left join public.job_effective_values e on e.normalized_role_id = jr.id
           left join public.jobs j on j.id = e.job_id and j.is_customer_eligible
           where ra.is_enabled and ra.title ilike $1
           group by ra.title, jr.id, jr.name
           order by job_count desc, ra.title asc
           limit 3`,
          [pattern],
        )
      : Promise.resolve({ rows: [] }),
    pool.query(
      `select c.id, c.name, c.slug, count(j.id)::int as job_count
       from public.companies c
       join public.jobs j on j.company_id = c.id
       join public.job_effective_values e on e.job_id = j.id
       where ${listedSql}
         and ($1 = '%' or c.name ilike $1)
       group by c.id, c.name, c.slug
       order by job_count desc, c.name asc
       limit 3`,
      [pattern],
    ),
    q
      ? pool.query(
          `select l.country_code, l.city, count(distinct j.id)::int as job_count
           from public.job_effective_locations l
           join public.jobs j on j.id = l.job_id
           join public.companies c on c.id = j.company_id
           join public.job_effective_values e on e.job_id = j.id
           where ${listedSql}
             and l.country_code is not null
             and (l.city ilike $1 or l.country ilike $1)
           group by l.country_code, l.city
           order by job_count desc
           limit 3`,
          [pattern],
        )
      : Promise.resolve({ rows: [] }),
  ]);

  const suggestions: CustomerSuggestion[] = [];
  const seen = new Set<string>();

  for (const row of rolesRes.rows) {
    const key = `role:${row.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const cnt = Number(row.job_count);
    suggestions.push({
      type: "role",
      value: String(row.id),
      label: String(row.name),
      meta:
        cnt > 0
          ? `${row.category_name} · ${cnt} open`
          : `${row.category_name} · General search`,
      job_count: cnt,
      filter_key: "role",
    });
  }

  for (const row of aliasesRes.rows) {
    const key = `role:${row.role_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const cnt = Number(row.job_count);
    suggestions.push({
      type: "alias",
      value: String(row.role_id),
      label: `${row.title} (${row.role_name})`,
      meta: cnt > 0 ? `${cnt} open` : "General search",
      job_count: cnt,
      filter_key: "role",
    });
  }

  for (const row of companiesRes.rows) {
    const key = `company:${row.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const cnt = Number(row.job_count);
    suggestions.push({
      type: "company",
      value: String(row.slug),
      label: String(row.name),
      meta: `Company · ${cnt} open`,
      job_count: cnt,
      filter_key: "company",
    });
  }

  for (const row of locsRes.rows) {
    const countryName = countryNameFromCode(String(row.country_code));
    const city = row.city ? shownCity(String(row.city)) : null;
    const label = city ? `${city}, ${countryName}` : countryName;
    const key = `loc:${city ?? ""}:${row.country_code}`;
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push({
      type: "location",
      value: city ?? String(row.country_code),
      label,
      meta: `Location · ${row.job_count} open`,
      job_count: Number(row.job_count),
      filter_key: row.city ? "city" : "country",
      country_code: String(row.country_code),
    });
  }

  const bounded = suggestions.slice(0, 10);
  // Dec 14 review: "Product Designer · 68 open" but 70 shown after the pick.
  // Each count is now the results page's own count for the page you land on:
  // the current filters (date window, remote, country…) plus the suggestion.
  if (context) {
    const counts = await Promise.all(
      bounded.map((suggestion) =>
        countPublicJobs(pool, applySuggestionToFilters(context, suggestion)),
      ),
    );
    bounded.forEach((suggestion, index) => {
      const cnt = counts[index];
      suggestion.job_count = cnt;
      if (suggestion.type === "role")
        suggestion.meta = `${suggestion.meta?.split(" · ")[0] ?? "Role"} · ${cnt > 0 ? `${cnt} open` : "No open jobs"}`;
      else if (suggestion.type === "alias")
        suggestion.meta = cnt > 0 ? `${cnt} open` : "No open jobs";
      else if (suggestion.type === "company")
        suggestion.meta = `Company · ${cnt} open`;
      else if (suggestion.type === "location")
        suggestion.meta = `Location · ${cnt} open`;
    });
  }
  setPublicDiscoveryCache(cacheKey, bounded);
  return bounded;
}

function buildContextKey(filters: CustomerSearchFilters): string {
  return JSON.stringify([
    filters.roles,
    filters.categories,
    filters.countries,
    filters.regions,
    filters.cities,
    filters.workplaces,
    filters.employments,
    filters.seniorities,
    filters.experience ?? null,
    filters.companies,
    filters.discovered,
    filters.adjacent ?? false,
    filters.salaryMin,
    filters.salaryCurrency,
    filters.salaryPeriod,
  ]);
}

/** The filters Explore shows after picking this suggestion in the header. */
export function applySuggestionToFilters(
  context: CustomerSearchFilters,
  suggestion: CustomerSuggestion,
): CustomerSearchFilters {
  const next: CustomerSearchFilters = { ...context, q: "", cursor: null };
  const add = (list: string[], value: string) =>
    list.includes(value) ? list : [...list, value];
  switch (suggestion.filter_key) {
    case "role":
      next.roles = add(context.roles, suggestion.value);
      break;
    case "company":
      next.companies = add(context.companies, suggestion.value);
      break;
    case "city":
      next.cities = add(context.cities, suggestion.value);
      break;
    case "country":
      next.countries = add(context.countries, suggestion.value);
      break;
    default:
      next.q = suggestion.value;
  }
  return next;
}
