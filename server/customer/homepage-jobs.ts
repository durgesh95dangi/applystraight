import type { Pool } from "pg";
import {
  parseCustomerSearchParams,
  type CustomerJobCardItem,
} from "../../src/shared/jobs-discovery.ts";
import { jobWhere } from "../../src/shared/job-text.ts";
import { buildJobSlug } from "../../src/shared/customer-completion.ts";
import {
  PREMIUM_PLANS,
  PREMIUM_PRICE_TEXT,
  money,
} from "../../src/shared/premium-plans.ts";
import { FREE_TRIAL_ON, TRIAL_DAYS } from "../../src/shared/paywall.ts";
import { placesOf, sameJobs, type SameJob } from "./duplicates.ts";
import { getPublicFilterFacets, searchPublicJobs } from "./search.ts";
import { esc } from "./seo-html.ts";
import { companyDisplayName } from "../../src/shared/company-display.ts";

/**
 * The parts of the homepage that are real and change by themselves (Durga, 2
 * Jan 2027): the newest jobs, the roles and places with open jobs and how
 * many, and one real opening a company posted many times. All read from the
 * database; a part without data is left out, never filled in.
 */
type HomepageFacts = {
  jobs: CustomerJobCardItem[];
  roles: { label: string; count: number }[];
  places: { label: string; count: number }[];
  total: number;
  repeated: SameJob[] | null;
};

const SHOWN_JOBS = 5;
const SHOWN_ROLES = 12;
/** A role or place with fewer open jobs is not promised. */
const MIN_JOBS = 10;
const TTL_MS = 10 * 60_000;
const COVERED = ["US", "IN"];

async function load(pool: Pool): Promise<HomepageFacts> {
  const [newest, facets, same] = await Promise.all([
    searchPublicJobs(pool, {
      ...parseCustomerSearchParams(new URLSearchParams()),
      discovered: "any",
      sort: "discovered",
      limit: 50,
    }),
    getPublicFilterFacets(pool),
    sameJobs(pool),
  ]);
  const jobs: CustomerJobCardItem[] = [];
  // One per company, and only with a place or a remote country to show.
  for (const job of newest.items)
    if (
      jobs.length < SHOWN_JOBS &&
      jobWhere(job) &&
      !jobs.some((item) => item.company_id === job.company_id)
    )
      jobs.push(job);
  const remote = facets.workplaces.find((item) => item.value === "remote");
  // The opening posted for the most places, one in India or the US if any.
  const weight = (group: SameJob[]) =>
    placesOf(group).length +
    (placesOf(group).some((place) => /(^|, )(India|USA)$/.test(place))
      ? 1000
      : 0);
  const repeated =
    [...new Set(same.values())]
      .filter((group) => group.length >= 3 && placesOf(group).length >= 3)
      .sort((a, b) => weight(b) - weight(a))[0] ?? null;
  return {
    jobs,
    roles: [...facets.roles]
      .filter((role) => role.count >= MIN_JOBS)
      .sort((a, b) => b.count - a.count)
      .slice(0, SHOWN_ROLES),
    places: [
      ...facets.countries.filter((place) => COVERED.includes(place.value)),
      ...(remote ? [{ ...remote, label: "Remote" }] : []),
    ].filter((place) => place.count >= MIN_JOBS),
    total: newest.total,
    repeated,
  };
}

const ready = new WeakMap<
  Pool,
  { at: number; facts: Promise<HomepageFacts> }
>();

export function homepageFacts(pool: Pool): Promise<HomepageFacts> {
  const entry = ready.get(pool);
  if (entry && Date.now() - entry.at < TTL_MS) return entry.facts;
  const facts = load(pool);
  ready.set(pool, { at: Date.now(), facts });
  facts.catch(() => ready.delete(pool));
  return facts;
}

// Dates, not "2 hours ago": a page kept in a cache stays true.
const day = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));

function latestSection({ jobs, total }: HomepageFacts): string {
  if (!jobs.length) return "";
  const rows = jobs
    .map(
      (job) =>
        `<li><a href="/jobs/${esc(job.slug)}"><strong>${esc(job.title)}</strong><time datetime="${esc(job.discovered_at)}">Found ${day(job.discovered_at)}</time><span>${esc(job.company_name)} · ${esc(jobWhere(job))}</span><span>${
          job.source_published_at
            ? `Posted by the company ${day(job.source_published_at)}`
            : "The company does not say when it posted this"
        }</span></a></li>`,
    )
    .join("");
  return `<section class="head latest" id="latest"><div class="wrap"><p class="label">Real jobs</p><h2>The newest jobs we found.</h2><p>Straight from the company’s own page. We show when the company posted it and when we found it.</p><ul class="led">${rows}</ul><a class="more" href="/explore">See all ${total.toLocaleString("en-US")} open jobs</a></div></section>`;
}

function linkedinSection({ repeated }: HomepageFacts): string {
  const group = repeated;
  const example = group
    ? `<div class="sure"><h3>A real example</h3><p>${esc(companyDisplayName(group[0].company_name, null))} has the job â€œ${esc(group[0].title)}â€ on its careers page ${group.length} times, for ${placesOf(group).length} places. A site that copies every post shows it ${group.length} times. Here it is <a class="link-in" href="/jobs/${esc(buildJobSlug(group[0].title, group[0].company_name, group[0].id))}">one job</a>, with all its places on it.</p></div>`
    : "";
  return `<section class="head" id="why-not-linkedin"><div class="wrap"><p class="label">LinkedIn</p><h2>Why not LinkedIn?</h2><p>Keep LinkedIn for people you know. For jobs, one opening can show up there again and again, for each city or from an agency that posts it too. Here each job shows once, and it comes from the company’s own website.</p>${example}</div></section>`;
}

/** What is free, what the trial adds and what needs payment. */
function plansSection(): string {
  const rows: [string, boolean, boolean, boolean][] = [
    ["See every job and its full details", true, true, true],
    ["All filters and saved jobs", true, true, true],
    ["The apply link to the company’s own page", false, true, true],
  ];
  const mark = (yes: boolean) => (yes ? "Yes" : "No");
  const head = FREE_TRIAL_ON
    ? [`First ${TRIAL_DAYS} days`, "After that, free", "Premium"]
    : ["Free", "Premium"];
  const body = rows
    .map(([name, free, trial, paid]) => {
      const cells = FREE_TRIAL_ON ? [trial, free, paid] : [free, paid];
      return `<tr><th scope="row">${name}</th>${cells.map((yes) => `<td>${mark(yes)}</td>`).join("")}</tr>`;
    })
    .join("");
  const price = FREE_TRIAL_ON
    ? ["$0, no card needed", "$0", PREMIUM_PRICE_TEXT]
    : ["$0", PREMIUM_PRICE_TEXT];
  return `<section class="head" id="plans"><div class="wrap"><p class="label">Price</p><h2>What is free, what is not.</h2><p>${PRICE_LINE}</p><div class="table plans" tabindex="0" role="region" aria-label="What is free and what is not"><table><thead><tr><td></td>${head.map((name) => `<th scope="col">${name}</th>`).join("")}</tr></thead><tbody>${body}<tr><th scope="row">Price</th>${price.map((text) => `<td>${text}</td>`).join("")}</tr></tbody></table></div><a class="more" href="/pricing">See the plans</a></div></section>`;
}

const PAY_TEXT = `${money(PREMIUM_PLANS.monthly.usd)} per month or ${money(PREMIUM_PLANS.weekly.usd)} per week. Cancel anytime. UPI and cards accepted.`;
/** The price in one line, in the hero and above the table. */
export const PRICE_LINE = FREE_TRIAL_ON
  ? `${TRIAL_DAYS} days free, no card needed. After that ${PAY_TEXT}`
  : `Looking is free. To apply, ${PAY_TEXT}`;

function coverageSection({ roles, places }: HomepageFacts): string {
  if (!roles.length || !places.length) return "";
  const list = (items: { label: string; count: number }[]) =>
    `<ul class="covers">${items.map(({ label, count }) => `<li>${esc(label)} <b>${count.toLocaleString("en-US")}</b></li>`).join("")}</ul>`;
  return `<section class="head" id="who"><div class="wrap"><p class="label">Who it is for</p><h2>For tech and design people in India and the US.</h2><p>And for anyone who wants a remote job. Every remote job says which countries it is open to, when the company tells us. If you look for sales, finance or healthcare jobs, another site will serve you better.</p><h3>Roles with open jobs now</h3>${list(roles)}<h3>Places with open jobs now</h3>${list(places)}</div></section>`;
}

/** Puts the sections in the homepage file; `facts` is null when unknown. */
export function fillHomepageSections(
  html: string,
  facts: HomepageFacts | null,
): string {
  const parts: Record<string, string> = {
    latest: facts ? latestSection(facts) : "",
    linkedin: linkedinSection(
      facts ?? { jobs: [], roles: [], places: [], total: 0, repeated: null },
    ),
    plans: plansSection(),
    covers: facts ? coverageSection(facts) : "",
  };
  return Object.entries(parts).reduce(
    (page, [name, part]) => page.replace(`<!--home:${name}-->`, () => part),
    html,
  );
}
