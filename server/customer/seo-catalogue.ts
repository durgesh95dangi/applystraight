import type { Pool } from "pg";
import { companyDisplayName } from "../../src/shared/company-display.ts";
import { MIN_INDEXED_COMPANY_JOBS } from "../../src/shared/seo-text.ts";
import { publicDiscoveryEpoch } from "./cache.ts";
import { customerListedSql, sameJobs } from "./duplicates.ts";
import { countryNameFromCode } from "./eligibility.ts";
import { CITY_NAMES } from "./place-search.ts";

/**
 * Which public role pages exist, and which jobs are on each one.
 *
 *   /jobs/{role}                    every role customers can pick, and the
 *                                   collections "tech" (every job) and "design"
 *   /jobs/{role}/{place}            every role; a place can also be "today"
 *   /jobs/{level}-{role}            design roles only
 *   /jobs/{level}-{role}/{place}    design roles only
 *
 * One query loads a light row per customer-visible job. An opening posted once
 * per city is one job here, as on /explore, with all its places; pages, sitemap,
 * homepage and llms.txt are counted from it in memory. After five minutes, or
 * any admin change (cache.ts epoch), the next visit starts a new load and
 * still gets the last one. Company pages (/companies/{slug}, seo.ts) are counted
 * from the same rows.
 */

const CATALOGUE_TTL_MS = 5 * 60_000;
/** After a failed load, page views leave the database alone for this long. */
const RETRY_MS = 30_000;

/**
 * A role page with a place or level and fewer jobs than this works, with
 * noindex and out of the sitemap: it repeats most of the role's own page, and
 * Google drops such copies as duplicates. A role's own page needs one job.
 */
export const MIN_INDEXED_JOBS = 5;

export type CatalogueJob = {
  id: string;
  title: string;
  company_id: string;
  company_name: string;
  company_slug: string;
  roles: string[];
  /** [country code, city] pairs. */
  places: Array<[string | null, string | null]>;
  workplace_type: string;
  seniority_level: string;
  remote_eligibility: string;
  remote_countries: string[];
  remote_regions: string[];
  salary_ranges: Array<{
    min: number | null;
    max: number | null;
    currency: string | null;
    period: string | null;
  }>;
  first_seen_at: Date;
};

export type SeoRole = {
  slug: string;
  /** Inside a sentence: "product designer", "UX researcher". */
  noun: string;
  /** Who does it: "product designers", "designers". */
  people: string;
  group: string;
  /** Design roles have level pages. */
  design: boolean;
  /** Many roles on one page ("design", "tech"), not a role of its own. */
  collection?: boolean;
};

export type SeoPlace = {
  slug: string;
  /** "today" is no place: the jobs found in the last 24 hours. */
  kind: "remote" | "city" | "country" | "today";
  /** "Remote", "Remote US", "Bengaluru". */
  name: string;
  matches: (job: CatalogueJob) => boolean;
};

export type SeoLevel = { slug: string; levels: string[] };

const country = (code: string) => (job: CatalogueJob) =>
  job.workplace_type === "remote" &&
  (job.remote_eligibility === "worldwide" ||
    job.remote_countries.includes(code) ||
    (job.remote_eligibility === "unknown" &&
      job.places.some(([place]) => place === code)));

const EUROPE = new Set(
  "AT BE BG CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LT LU LV MT NL NO PL PT RO SE SI SK UA RS".split(
    " ",
  ),
);

/** One page per city, however the company spells it (names in CITY_NAMES). */
const city = (code: string, name: string) => {
  const known = new Set(
    CITY_NAMES.find((names) => names[0] === name) ?? [name],
  );
  return (job: CatalogueJob) =>
    job.places.some(
      ([place, name]) =>
        place === code &&
        name !== null &&
        known.has(
          name.split(/[,/]/)[0].replace(/\s+/g, " ").trim().toLowerCase(),
        ),
    );
};

export const SEO_PLACES: SeoPlace[] = [
  {
    slug: "today",
    kind: "today",
    name: "Today",
    matches: (job) => Date.now() - job.first_seen_at.getTime() < 86_400_000,
  },
  {
    slug: "remote",
    kind: "remote",
    name: "Remote",
    matches: (job) => job.workplace_type === "remote",
  },
  {
    slug: "remote-worldwide",
    kind: "remote",
    name: "Remote worldwide",
    matches: (job) =>
      job.workplace_type === "remote" && job.remote_eligibility === "worldwide",
  },
  {
    slug: "remote-us",
    kind: "remote",
    name: "Remote US",
    matches: country("US"),
  },
  {
    slug: "remote-europe",
    kind: "remote",
    name: "Remote Europe",
    matches: (job) =>
      job.workplace_type === "remote" &&
      (job.remote_eligibility === "worldwide" ||
        job.remote_regions.some((name) => /europe|^eu$|^emea$/i.test(name)) ||
        job.remote_countries.some((code) => EUROPE.has(code)) ||
        (job.remote_eligibility === "unknown" &&
          job.places.some(([code]) => code !== null && EUROPE.has(code)))),
  },
  {
    slug: "remote-uk",
    kind: "remote",
    name: "Remote UK",
    matches: country("GB"),
  },
  {
    slug: "remote-india",
    kind: "remote",
    name: "Remote India",
    matches: country("IN"),
  },
  {
    slug: "remote-canada",
    kind: "remote",
    name: "Remote Canada",
    matches: country("CA"),
  },
  {
    slug: "india",
    kind: "country",
    name: "India",
    matches: (job) => job.places.some(([code]) => code === "IN"),
  },
  {
    slug: "bengaluru",
    kind: "city",
    name: "Bengaluru",
    matches: city("IN", "bengaluru"),
  },
  {
    slug: "mumbai",
    kind: "city",
    name: "Mumbai",
    matches: city("IN", "mumbai"),
  },
  {
    slug: "delhi-ncr",
    kind: "city",
    name: "Delhi NCR",
    matches: city("IN", "delhi"),
  },
  {
    slug: "hyderabad",
    kind: "city",
    name: "Hyderabad",
    matches: city("IN", "hyderabad"),
  },
  { slug: "pune", kind: "city", name: "Pune", matches: city("IN", "pune") },
  {
    slug: "chennai",
    kind: "city",
    name: "Chennai",
    matches: city("IN", "chennai"),
  },
  {
    slug: "london",
    kind: "city",
    name: "London",
    matches: city("GB", "london"),
  },
  {
    slug: "new-york",
    kind: "city",
    name: "New York",
    matches: city("US", "new york"),
  },
  {
    slug: "san-francisco",
    kind: "city",
    name: "San Francisco",
    matches: city("US", "san francisco"),
  },
  {
    slug: "berlin",
    kind: "city",
    name: "Berlin",
    matches: city("DE", "berlin"),
  },
];
const PLACE_BY_SLUG = new Map(SEO_PLACES.map((place) => [place.slug, place]));

export const SEO_LEVELS: SeoLevel[] = [
  { slug: "senior", levels: ["senior"] },
  { slug: "staff", levels: ["staff"] },
  { slug: "lead", levels: ["lead"] },
  { slug: "junior", levels: ["junior", "entry"] },
];

const DESIGN_ROLE_IDS = new Set([
  "product-designer",
  "ux-designer",
  "ui-designer",
  "ui-ux-designer",
  "interaction-designer",
  "service-designer",
  "ux-researcher",
]);
const hasRole =
  (...ids: string[]) =>
  (job: CatalogueJob) =>
    ids.some((id) => job.roles.includes(id));

type SpecialPage = Omit<SeoRole, "people" | "design" | "group"> & {
  people?: string;
  matches: (job: CatalogueJob) => boolean;
};

/** The plan's seven design pages. Two are found by title, not by role tag. */
const DESIGN_PAGES: SpecialPage[] = [
  {
    slug: "product-designer",
    noun: "product designer",
    matches: hasRole("product-designer"),
  },
  {
    slug: "ux-designer",
    noun: "UX designer",
    matches: hasRole("ux-designer", "ui-ux-designer"),
  },
  {
    slug: "ui-designer",
    noun: "UI designer",
    matches: hasRole("ui-designer", "ui-ux-designer"),
  },
  {
    slug: "ux-researcher",
    noun: "UX researcher",
    matches: hasRole("ux-researcher"),
  },
  {
    slug: "design-lead",
    noun: "design lead",
    matches: (job) =>
      job.roles.some((id) => DESIGN_ROLE_IDS.has(id)) &&
      (["lead", "manager", "director", "principal"].includes(
        job.seniority_level,
      ) ||
        /\b(lead|head|principal|manager|director)\b/i.test(job.title)),
  },
  {
    slug: "brand-designer",
    noun: "brand designer",
    matches: (job) => /\bbrand(ing)? design/i.test(job.title),
  },
  {
    slug: "interaction-designer",
    noun: "interaction designer",
    matches: (job) =>
      job.roles.includes("interaction-designer") ||
      /\binteraction design/i.test(job.title),
  },
  {
    slug: "design",
    noun: "design",
    people: "designers",
    collection: true,
    matches: hasRole(...DESIGN_ROLE_IDS),
  },
];

/** Pages that are not one of the roles customers pick, outside design. */
const OTHER_PAGES: SpecialPage[] = [
  {
    slug: "tech",
    noun: "tech",
    people: "tech people",
    collection: true,
    matches: () => true,
  },
  {
    // People search for it, and companies put it in the title.
    slug: "react-developer",
    noun: "React developer",
    matches: (job) => /\breact\b/i.test(job.title),
  },
];

/** The role ids behind the design page, for the app's filter. */
export const DESIGN_ROLES = [...DESIGN_ROLE_IDS];

const GROUPS: Record<string, string> = {
  Design: "Design",
  "Design and Creative": "Design",
  Engineering: "Engineering",
  "Engineering and Technology": "Engineering",
  Data: "Data and AI",
  "Data and AI": "Data and AI",
  "Science and Research": "Data and AI",
  "Product and Delivery": "Product",
  "Product and Project Management": "Product",
  Cybersecurity: "Security",
};
export const GROUP_ORDER = [
  "Design",
  "Engineering",
  "Data and AI",
  "Product",
  "Security",
  "Support and business",
];

const PROPER_NOUNS = new Set(["Salesforce", "Android"]);

/** "UX Researcher" -> "UX researcher", "Software Engineer" -> "software engineer". */
export function roleNoun(name: string): string {
  return name
    .split(" ")
    .map((word) =>
      PROPER_NOUNS.has(word) || /[A-Z].*[A-Z]/.test(word)
        ? word
        : word.toLowerCase(),
    )
    .join(" ");
}

export type SeoCatalogue = {
  jobs: CatalogueJob[];
  roles: Map<string, SeoRole>;
  jobsByRole: Map<string, CatalogueJob[]>;
  jobById: Map<string, CatalogueJob>;
  companies: number;
  /** Careers pages read without a failure in the last 24 hours. */
  checkedToday: number;
};

/** Builds the indexes from the loaded rows. Exported for tests. */
export function buildSeoCatalogue(
  jobs: CatalogueJob[],
  roleRows: Array<{ id: string; name: string; role_family: string }>,
  checkedToday = 0,
  /** Other postings of a job in the list, by their own id. */
  copies: Map<string, CatalogueJob> = new Map(),
): SeoCatalogue {
  const roles = new Map<string, SeoRole>();
  const jobsByRole = new Map<string, CatalogueJob[]>();
  const add = (page: SpecialPage, design: boolean) => {
    const { matches, people = `${page.noun}s`, ...role } = page;
    const group = design ? "Design" : role.collection ? "All" : "Engineering";
    roles.set(page.slug, { ...role, people, group, design });
    jobsByRole.set(page.slug, jobs.filter(matches));
  };
  for (const page of DESIGN_PAGES) add(page, true);
  for (const page of OTHER_PAGES) add(page, false);
  for (const row of roleRows) {
    // UI/UX designer jobs are on both the UI and the UX designer page.
    if (roles.has(row.id) || row.id === "ui-ux-designer") continue;
    roles.set(row.id, {
      slug: row.id,
      noun: roleNoun(row.name),
      people: `${roleNoun(row.name)}s`,
      group: GROUPS[row.role_family] ?? "Support and business",
      design: false,
    });
    jobsByRole.set(row.id, []);
  }
  for (const job of jobs)
    for (const id of new Set(job.roles))
      if (roles.get(id)?.design === false) jobsByRole.get(id)!.push(job);
  return {
    jobs,
    roles,
    jobsByRole,
    jobById: new Map([...copies, ...jobs.map((job) => [job.id, job] as const)]),
    companies: new Set(jobs.map((job) => job.company_id)).size,
    checkedToday,
  };
}

export type RolePage = {
  path: string;
  role: SeoRole;
  level: SeoLevel | null;
  place: SeoPlace | null;
  jobs: CatalogueJob[];
};

export function rolePage(
  catalogue: SeoCatalogue,
  roleSlug: string,
  place: SeoPlace | null = null,
  level: SeoLevel | null = null,
): RolePage | null {
  const role = catalogue.roles.get(roleSlug);
  // A design lead is already a level.
  if (!role || (level && (!role.design || role.slug === "design-lead")))
    return null;
  const jobs = (catalogue.jobsByRole.get(role.slug) ?? []).filter(
    (job) =>
      (!place || place.matches(job)) &&
      (!level || level.levels.includes(job.seniority_level)),
  );
  return {
    path: `/jobs/${level ? `${level.slug}-` : ""}${role.slug}${place ? `/${place.slug}` : ""}`,
    role,
    level,
    place,
    jobs,
  };
}

/** The page behind "/jobs/product-designer/remote", or null. */
export function findRolePage(
  catalogue: SeoCatalogue,
  path: string,
): RolePage | null {
  const match = /^\/jobs\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/.exec(path);
  if (!match) return null;
  const place = match[2] ? PLACE_BY_SLUG.get(match[2]) : null;
  if (place === undefined) return null;
  if (catalogue.roles.has(match[1]))
    return rolePage(catalogue, match[1], place);
  const level = SEO_LEVELS.find((item) => match[1].startsWith(`${item.slug}-`));
  return level
    ? rolePage(catalogue, match[1].slice(level.slug.length + 1), place, level)
    : null;
}

export const isIndexed = (page: RolePage) =>
  page.jobs.length >= (page.place || page.level ? MIN_INDEXED_JOBS : 1);

/** Same role, other places. */
export function placePages(catalogue: SeoCatalogue, page: RolePage) {
  return SEO_PLACES.map((place) =>
    rolePage(catalogue, page.role.slug, place, page.level),
  ).filter(
    (item): item is RolePage =>
      item !== null && item.path !== page.path && isIndexed(item),
  );
}

/** Same role at other levels, in this place. */
export function levelPages(catalogue: SeoCatalogue, page: RolePage) {
  return SEO_LEVELS.map((level) =>
    rolePage(catalogue, page.role.slug, page.place, level),
  ).filter(
    (item): item is RolePage =>
      item !== null && item.path !== page.path && isIndexed(item),
  );
}

const indexedPages = new WeakMap<SeoCatalogue, RolePage[]>();

/** Every role page search engines should index, biggest first. */
export function indexedRolePages(catalogue: SeoCatalogue): RolePage[] {
  const known = indexedPages.get(catalogue);
  if (known) return known;
  const pages: RolePage[] = [];
  for (const role of catalogue.roles.values()) {
    const add = (page: RolePage | null) => {
      if (page && isIndexed(page)) pages.push(page);
    };
    for (const place of [null, ...SEO_PLACES]) {
      add(rolePage(catalogue, role.slug, place));
      if (role.design)
        for (const level of SEO_LEVELS)
          add(rolePage(catalogue, role.slug, place, level));
    }
  }
  pages.sort(
    (a, b) => b.jobs.length - a.jobs.length || (a.path < b.path ? -1 : 1),
  );
  indexedPages.set(catalogue, pages);
  return pages;
}

/** Companies with enough open jobs for a page in search engines, by slug. */
export function indexedCompanies(
  catalogue: SeoCatalogue,
): Array<{ slug: string; newest: Date }> {
  const bySlug = new Map<
    string,
    { slug: string; newest: Date; count: number }
  >();
  // Jobs are newest first, so a company's first one is its newest.
  for (const job of catalogue.jobs) {
    const known = bySlug.get(job.company_slug);
    if (known) known.count += 1;
    else
      bySlug.set(job.company_slug, {
        slug: job.company_slug,
        newest: job.first_seen_at,
        count: 1,
      });
  }
  return [...bySlug.values()]
    .filter((item) => item.count >= MIN_INDEXED_COMPANY_JOBS)
    .sort((a, b) => (a.slug < b.slug ? -1 : 1));
}

export const plural = (count: number, word: string) =>
  `${count.toLocaleString("en-US")} ${word}${count === 1 ? "" : "s"}`;

/** Before the role: "remote ", "senior ", "remote senior ". */
function roleWords(page: RolePage): string {
  const slug = page.place?.slug;
  const remote =
    (slug === "remote" && !page.level) || slug === "remote-india"
      ? "remote "
      : "";
  return `${remote}${page.level ? `${page.level.slug} ` : ""}`;
}

/** "remote product designer", "senior UX designer". No count, no "jobs". */
export const rolePhrase = (page: RolePage) =>
  `${roleWords(page)}${page.role.noun}`;

/** "remote product designers", "senior designers". */
export const peoplePhrase = (page: RolePage) =>
  `${roleWords(page)}${page.role.people}`;

/** After "jobs": "", " in London", ", remote US", " today". */
export function placePhrase(page: RolePage): string {
  if (!page.place) return "";
  if (page.place.kind === "today") return " today";
  if (page.place.kind === "city" || page.place.kind === "country")
    return ` in ${page.place.name}`;
  if (page.place.slug === "remote-india") return " open to India";
  if (page.place.slug === "remote") return page.level ? ", remote" : "";
  return `, ${page.place.name.replace(/^Remote/, "remote")}`;
}

export const capitalise = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** "Remote product designer jobs", "UX designer jobs in London". */
export const pageLabel = (page: RolePage) =>
  capitalise(`${rolePhrase(page)} jobs${placePhrase(page)}`);

/** The role page a job belongs to (design pages first). */
export function rolePageOfJob(
  catalogue: SeoCatalogue,
  jobId: string,
): RolePage | null {
  const job = catalogue.jobById.get(jobId);
  if (!job) return null;
  for (const design of DESIGN_PAGES)
    if (!design.collection && design.matches(job))
      return rolePage(catalogue, design.slug);
  const id = job.roles.find((role) => catalogue.roles.has(role));
  return id ? rolePage(catalogue, id) : null;
}

/** "Remote", "London, United Kingdom +2". */
export function cataloguePlaceText(job: CatalogueJob): string {
  const names = [
    ...new Set(
      job.places
        .map(([code, name]) =>
          [name, code ? countryNameFromCode(code) : null]
            .filter(Boolean)
            .join(", "),
        )
        .filter(Boolean),
    ),
  ];
  const first = names[0]
    ? `${names[0]}${names.length > 1 ? ` +${names.length - 1}` : ""}`
    : "";
  if (job.workplace_type !== "remote") return first || "Place not given";
  if (job.remote_eligibility === "worldwide") return "Remote, worldwide";
  return first ? `Remote, ${first}` : "Remote";
}

/**
 * One job per opening, as on the cards of /explore (Durga, 2 Jan 2027): the
 * newest posting, with the places of all of them, so each city's page has it.
 * `jobs` are newest first.
 */
export function oneJobPerOpening(
  jobs: CatalogueJob[],
  same: ReadonlyMap<string, ReadonlyArray<{ id: string }>>,
) {
  const kept: CatalogueJob[] = [];
  const copies = new Map<string, CatalogueJob>();
  const byGroup = new Map<unknown, CatalogueJob>();
  for (const job of jobs) {
    const group = same.get(job.id);
    const first = group && byGroup.get(group);
    if (!first) {
      const card = { ...job };
      if (group) byGroup.set(group, card);
      kept.push(card);
      continue;
    }
    copies.set(job.id, first);
    const places = new Set(first.places.map((place) => place.join("|")));
    first.places = [
      ...first.places,
      ...job.places.filter((place) => !places.has(place.join("|"))),
    ];
    first.remote_countries = [
      ...new Set([...first.remote_countries, ...job.remote_countries]),
    ];
    first.roles = [...new Set([...first.roles, ...job.roles])];
  }
  return { jobs: kept, copies };
}

async function loadSeoCatalogue(pool: Pool): Promise<SeoCatalogue> {
  const listedSql = await customerListedSql(pool);
  const same = await sameJobs(pool);
  const [jobs, roles, checked] = await Promise.all([
    pool.query(`
      select
        j.id,
        e.title_normalized as title,
        j.company_id,
        c.name as company_name,
        c.slug as company_slug,
        e.workplace_type,
        e.seniority_level,
        coalesce(e.remote_eligibility, j.remote_eligibility) as remote_eligibility,
        case when jsonb_typeof(e.data->'remote_eligible_countries') = 'array'
             then e.data->'remote_eligible_countries'
             else to_jsonb(j.remote_eligible_countries)
        end as remote_countries,
        case when jsonb_typeof(e.data->'remote_eligible_regions') = 'array'
             then e.data->'remote_eligible_regions'
             else to_jsonb(j.remote_eligible_regions)
        end as remote_regions,
        e.data->'salary_ranges' as salary_ranges,
        j.first_seen_at,
        coalesce((
          select array_agg(t.role_id)
          from public.job_role_tags t
          where t.job_id = j.id
        ), '{}') as roles,
        coalesce((
          select jsonb_agg(distinct jsonb_build_array(l.country_code, l.city))
          from public.job_effective_locations l
          where l.job_id = j.id
        ), '[]'::jsonb) as places
      from public.jobs j
      join public.companies c on c.id = j.company_id
      join public.job_effective_values e on e.job_id = j.id
      where ${listedSql}
      order by j.first_seen_at desc, j.id desc
    `),
    pool.query(
      "select id, name, role_family from public.job_roles where is_enabled",
    ),
    // Only a number on the homepage: the pages open without it.
    pool
      .query(
        `
        select count(distinct board_id)::int as total
        from public.sync_runs
        where completed_at > now() - interval '24 hours'
          and status in ('completed', 'partial')
      `,
      )
      .catch(() => ({ rows: [] })),
  ]);
  const list = (value: unknown) => (Array.isArray(value) ? value : []);
  const openings = oneJobPerOpening(
    jobs.rows.map((row) => ({
      ...row,
      id: String(row.id),
      title: String(row.title),
      company_name: companyDisplayName(String(row.company_name), null),
      seniority_level: String(row.seniority_level ?? "unknown"),
      remote_eligibility: String(row.remote_eligibility ?? "unknown"),
      remote_countries: list(row.remote_countries),
      remote_regions: list(row.remote_regions),
      salary_ranges: list(row.salary_ranges),
      places: list(row.places),
    })) as CatalogueJob[],
    same,
  );
  return buildSeoCatalogue(
    openings.jobs,
    roles.rows,
    Number(checked.rows[0]?.total ?? 0),
    openings.copies,
  );
}

let ready: { epoch: number; expiresAt: number; value: SeoCatalogue } | null =
  null;
let loading: Promise<SeoCatalogue> | null = null;
let retryAt = 0;

/** One load at a time. A failed one is logged and keeps the last catalogue. */
function reload(pool: Pool): Promise<SeoCatalogue> {
  if (loading) return loading;
  // Read before the query: an admin change during the load makes this stale.
  const epoch = publicDiscoveryEpoch();
  const load = loadSeoCatalogue(pool)
    .then((value) => {
      ready = { epoch, expiresAt: Date.now() + CATALOGUE_TTL_MS, value };
      retryAt = 0;
      return value;
    })
    .catch((error: unknown) => {
      retryAt = Date.now() + RETRY_MS;
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: "error",
          service: "web",
          event: "seo.catalogue_failed",
          code: (error as { code?: string } | null)?.code ?? "UNKNOWN",
          kept_previous: ready !== null,
        }),
      );
      throw error;
    })
    .finally(() => {
      loading = null;
    });
  loading = load;
  return load;
}

/**
 * The last loaded catalogue, or null before the first load. Never waits: when
 * it is missing, over five minutes old or older than an admin change, a new
 * one loads in the background.
 */
export function peekSeoCatalogue(pool: Pool): SeoCatalogue | null {
  const fresh =
    ready !== null &&
    ready.epoch === publicDiscoveryEpoch() &&
    Date.now() < ready.expiresAt;
  if (!fresh && Date.now() >= retryAt) reload(pool).catch(() => {});
  return ready?.value ?? null;
}

/** For pages made from the catalogue: waits only when there is none yet. */
export async function getSeoCatalogue(pool: Pool): Promise<SeoCatalogue> {
  return peekSeoCatalogue(pool) ?? reload(pool);
}
