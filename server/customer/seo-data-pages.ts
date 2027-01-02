import { cleanJobTitle, daysAgo } from "../../src/shared/seo-text.ts";
import {
  pageLabel,
  plural,
  rolePage,
  SEO_PLACES,
  type CatalogueJob,
  type SeoCatalogue,
} from "./seo-catalogue.ts";
import { esc, linkList, type Faq } from "./seo-html.ts";
import {
  companiesOf,
  companyCounts,
  foundWithin,
  inIndia,
  jobItem,
  jobPath,
  jobPay,
  money,
  n,
  numberBoxes,
  openToIndia,
  payOf,
  tableHtml,
  today,
} from "./seo-stats.ts";

/**
 * Guides that are made of live numbers (Durga's SEO plan, 2 Jan 2027). Each
 * answers one question in its first sentence, then shows the jobs behind it.
 * A part without data says so or is left out; no number is ever written here.
 */
export type DataPage = {
  path: string;
  title: string;
  description: string;
  /** Also its name in the footer (GUIDE_LINKS). */
  h1: string;
  published: string;
  build: (catalogue: SeoCatalogue) => {
    lead: string;
    body: string;
    faqs: Faq[];
  };
};

const jobsOf = (catalogue: SeoCatalogue, role: string) =>
  catalogue.jobsByRole.get(role) ?? [];

/** Links to role pages by address, such as "software-engineer/india". */
const pageLinks = (catalogue: SeoCatalogue, pages: string[]) =>
  linkList(
    "See the live lists",
    pages.flatMap((address) => {
      const [role, place] = address.split("/");
      const page = rolePage(
        catalogue,
        role,
        SEO_PLACES.find((item) => item.slug === place) ?? null,
      );
      return page?.jobs.length
        ? [
            {
              href: page.path,
              label: pageLabel(page),
              count: page.jobs.length,
            },
          ]
        : [];
    }),
  );

const section = (heading: string, html: string) =>
  `<section class="pg-sec"><h2>${esc(heading)}</h2><div class="pg-in">${html}</div></section>`;
const note = (text: string) => `<p class="pg-more">${esc(text)}</p>`;
const textSection = (heading: string, lines: string[]) =>
  `<section class="pg-sec pg-text"><h2>${esc(heading)}</h2><div class="pg-in">${lines.map((line) => `<p>${esc(line)}</p>`).join("")}</div></section>`;

const companyLink = (slug: string, name: string) =>
  `<a href="/companies/${esc(slug)}">${esc(name)}</a>`;
const jobLink = (job: CatalogueJob) =>
  `<a href="${esc(jobPath(job))}">${esc(cleanJobTitle(job.title))}</a>`;

/** Up to three different job titles, to say what a company looks for. */
const titles = (jobs: CatalogueJob[]) =>
  [...new Set(jobs.map((job) => cleanJobTitle(job.title)))]
    .slice(0, 3)
    .map(esc)
    .join("; ");

const companyTable = (jobs: CatalogueJob[], limit: number, head: string) =>
  tableHtml(
    ["Company", head, "For example", "Newest"],
    companiesOf(jobs)
      .slice(0, limit)
      .map((company) => [
        companyLink(company.slug, company.name),
        n(company.count),
        titles(company.jobs),
        daysAgo(company.jobs[0].first_seen_at),
      ]),
  );

const companyWord = (count: number) =>
  `${n(count)} ${count === 1 ? "company" : "companies"}`;

const INDIA_RULE =
  "We count a remote job only when the company names India, says worldwide, or lists the job in India.";

const indiaCompanies: DataPage = {
  path: "/guides/companies-hiring-remotely-from-india",
  title: "Companies hiring remotely from India, live list",
  description:
    "Which companies have remote tech and design jobs open to people in India right now, and which hire for their offices in India. Updated every day.",
  h1: "Companies hiring remotely from India",
  published: "2027-01-02",
  build(catalogue) {
    const remote = catalogue.jobs.filter(openToIndia);
    const office = catalogue.jobs.filter(
      (job) => inIndia(job) && job.workplace_type !== "remote",
    );
    const whoHires = (role: string, people: string): Faq => {
      const jobs = jobsOf(catalogue, role).filter(openToIndia);
      const inOffice = jobsOf(catalogue, role).filter(
        (job) => inIndia(job) && job.workplace_type !== "remote",
      );
      return {
        q: `Which companies hire ${people} remotely from India?`,
        a: `${jobs.length ? `On ${today()} it’s ${companyCounts(jobs, 8)}.` : `None that we can see on ${today()}.`}${inOffice.length ? ` For offices in India, the ones with the most jobs are ${companyCounts(inOffice)}.` : ""}`,
      };
    };
    return {
      lead: `As of ${today()}, ${companyWord(companiesOf(remote).length)} ${companiesOf(remote).length === 1 ? "has" : "have"} ${plural(remote.length, "remote tech or design job")} open to people in India. ${INDIA_RULE}`,
      body: [
        remote.length
          ? section(
              "Remote, and open to India",
              companyTable(remote, 25, "Jobs"),
            )
          : "",
        office.length
          ? section(
              "Hiring for offices in India",
              `${companyTable(office, 20, "Jobs")}${note(`${plural(office.length, "job")} at offices in India, from ${companyWord(companiesOf(office).length)}. Many of them are hybrid, so ask how many days you have to come in.`)}`,
            )
          : "",
        textSection("Why the remote list is short", [
          "Most remote jobs are remote inside one country only. The company needs a way to pay you, and the working hours have to fit.",
          "So a short list you can really apply to is better than a long one where most companies say no after the first form.",
        ]),
        pageLinks(catalogue, [
          "tech/remote-india",
          "tech/india",
          "software-engineer/india",
          "tech/bengaluru",
          "tech/hyderabad",
          "tech/pune",
        ]),
      ].join("\n"),
      faqs: [
        whoHires("software-engineer", "software engineers"),
        whoHires("product-designer", "product designers"),
        {
          q: "How do I know a remote job is open to India?",
          a: "Look for a list of countries near the top or the end of the job text. “Must be authorised to work in the US” means no. If it says nothing, send one short question before you spend an evening on the form.",
        },
      ],
    };
  },
};

const designToday: DataPage = {
  path: "/guides/design-jobs-today",
  title: "How many design jobs were posted today?",
  description:
    "New product, UX and UI design jobs found on company careers pages in the last 24 hours and the last 7 days, by role. Updated all day.",
  h1: "How many design jobs were posted today?",
  published: "2027-01-02",
  build(catalogue) {
    const design = jobsOf(catalogue, "design");
    const day = foundWithin(design, 1);
    const week = foundWithin(design, 7);
    const roles = [...catalogue.roles.values()]
      .filter((role) => role.design && !role.collection)
      .map((role) => rolePage(catalogue, role.slug)!)
      .filter((page) => page.jobs.length)
      .sort((a, b) => b.jobs.length - a.jobs.length);
    return {
      lead: `We found ${n(day)} new design ${day === 1 ? "job" : "jobs"} on company careers pages in the last 24 hours, and ${n(week)} in the last 7 days. That is as of ${today()}.`,
      body: [
        numberBoxes([
          ["Last 24 hours", day],
          ["Last 7 days", week],
          ["Listed now", design.length],
          ["Remote, open to India", design.filter(openToIndia).length],
        ]),
        roles.length
          ? section(
              "By role",
              `${tableHtml(
                ["Role", "24 hours", "7 days", "Listed now"],
                roles.map((page) => [
                  `<a href="${esc(page.path)}">${esc(pageLabel(page))}</a>`,
                  n(foundWithin(page.jobs, 1)),
                  n(foundWithin(page.jobs, 7)),
                  n(page.jobs.length),
                ]),
              )}${note("One job can be in two roles, such as UX and UI designer.")}`,
            )
          : "",
        design.length
          ? `<section class="pg-sec"><h2>The newest ones</h2><ul class="led">${design.slice(0, 10).map(jobItem).join("")}</ul></section>`
          : "",
        textSection("How we count", [
          "A job counts from the moment we first see it on the company’s own careers page. Some companies change their “posted” date, so we don’t count by that.",
          "We read every company we follow at least once a day, and the busiest ones every 4 hours. We don’t see every company in the world, so the real number is higher.",
        ]),
        pageLinks(catalogue, [
          "design",
          "design/remote",
          "product-designer/remote",
          "tech/today",
        ]),
      ].join("\n"),
      faqs: [
        {
          q: "How many product designer jobs are new today?",
          a: `We found ${n(foundWithin(jobsOf(catalogue, "product-designer"), 1))} in the last 24 hours and ${n(foundWithin(jobsOf(catalogue, "product-designer"), 7))} in the last 7 days, as of ${today()}.`,
        },
        {
          q: "Why is the number for today so small?",
          a: "Some days companies post little, and we may read a page a few hours after the job went up. The 7 day number tells you more.",
        },
      ],
    };
  },
};

const remotePay: DataPage = {
  path: "/guides/remote-jobs-with-salary",
  title: "Remote tech jobs that show the salary",
  description:
    "Remote tech and design jobs where the company says what it pays, newest first, from company careers pages. Updated every day.",
  h1: "Remote jobs that show the pay",
  published: "2027-01-02",
  build(catalogue) {
    const remote = catalogue.jobs.filter(
      (job) => job.workplace_type === "remote",
    );
    const paid = remote.filter(jobPay);
    const share = remote.length
      ? Math.round((100 * paid.length) / remote.length)
      : 0;
    const open = paid.filter(openToIndia).length;
    const byRole = [...catalogue.roles.values()]
      .filter((role) => !role.collection)
      .map((role) => ({
        role,
        pay: payOf(
          jobsOf(catalogue, role.slug).filter(
            (job) => job.workplace_type === "remote",
          ),
        ).find((item) => item.currency === "USD"),
      }))
      .filter((item) => item.pay !== undefined)
      .sort((a, b) => b.pay!.count - a.pay!.count)
      .slice(0, 15);
    return {
      lead: `Of the ${plural(remote.length, "remote tech and design job")} we list on ${today()}, ${n(paid.length)} say what they pay. That is ${share}%. ${n(foundWithin(paid, 7))} of them were found in the last 7 days.`,
      body: [
        paid.length
          ? section(
              "The newest, with the pay",
              `${tableHtml(
                ["Job", "Company", "Pay", "Found"],
                paid
                  .slice(0, 25)
                  .map((job) => [
                    jobLink(job),
                    companyLink(job.company_slug, job.company_name),
                    esc(jobPay(job)!),
                    daysAgo(job.first_seen_at),
                  ]),
              )}${note("The pay is what the company wrote. It can change with where you live.")}`,
            )
          : "",
        byRole.length
          ? section(
              "Yearly pay by role, in US dollars",
              `${tableHtml(
                ["Role", "Jobs with pay", "Middle", "Lowest to highest"],
                byRole.map(({ role, pay }) => [
                  `<a href="/jobs/${esc(role.slug)}/remote">${esc(pageLabel(rolePage(catalogue, role.slug)!))}</a>`,
                  n(pay!.count),
                  n(Math.round(pay!.middle)),
                  `${n(Math.round(pay!.low))} to ${n(Math.round(pay!.high))}`,
                ]),
              )}${note("Only roles where at least 3 remote jobs give yearly pay.")}`,
            )
          : "",
        pageLinks(catalogue, [
          "tech/remote",
          "software-engineer/remote",
          "design/remote",
          "tech/remote-india",
        ]),
      ].join("\n"),
      faqs: [
        {
          q: "How many remote jobs say what they pay?",
          a: `${n(paid.length)} of ${n(remote.length)} on ApplyStraight on ${today()}, which is ${share}%. We show pay only when the company’s own job text has it.`,
        },
        {
          q: "Are any of these open to India?",
          a: `${open ? `Yes, ${n(open)} of the ${n(paid.length)}.` : "Not today."} ${INDIA_RULE}`,
        },
        {
          q: "What if the job doesn’t show the pay?",
          a: "Ask in the first call, before the long interviews. One line is enough: “What is the range for this role where I live?”",
        },
      ],
    };
  },
};

const LEVELS: Array<[string, string[]]> = [
  ["Junior", ["junior", "entry"]],
  ["Mid", ["mid"]],
  ["Senior", ["senior"]],
  ["Staff", ["staff"]],
  ["Lead and principal", ["lead", "principal"]],
  ["Manager and above", ["manager", "director", "executive"]],
  ["Level not given", ["unknown"]],
];

const designPay: DataPage = {
  path: "/guides/designer-salary",
  title: "Product designer salaries in 2027, from real jobs",
  description:
    "What companies write in their own design job posts: yearly pay by level, by currency, and remote against office. No survey and no guesses.",
  h1: "What designer jobs pay in 2027",
  published: "2027-01-02",
  build(catalogue) {
    const design = jobsOf(catalogue, "design");
    const all = payOf(design);
    const [main] = all;
    const inMain = (jobs: CatalogueJob[]) =>
      payOf(jobs).find((item) => item.currency === main?.currency);
    const levels = LEVELS.flatMap(([label, ids]) => {
      const pay = inMain(
        design.filter((job) => ids.includes(job.seniority_level)),
      );
      return pay ? [{ label, pay }] : [];
    });
    const remote = inMain(
      design.filter((job) => job.workplace_type === "remote"),
    );
    const office = inMain(
      design.filter((job) => job.workplace_type !== "remote"),
    );
    const row = (label: string, pay: (typeof all)[number]) => [
      esc(label),
      n(pay.count),
      n(Math.round(pay.middle)),
      `${n(Math.round(pay.low))} to ${n(Math.round(pay.high))}`,
    ];
    const senior = levels.find((item) => item.label === "Senior")?.pay;
    return {
      lead: main
        ? `${n(main.count)} of the ${n(design.length)} design jobs we list on ${today()} give yearly pay in ${main.currency}. The middle one is ${money(main.currency, main.middle)} a year, and they run from ${money(main.currency, main.low)} to ${money(main.currency, main.high)}.`
        : `Fewer than 3 of the design jobs we list on ${today()} say what they pay a year, so we can’t give a fair number today.`,
      body: [
        levels.length
          ? section(
              `By level, in ${main.currency} a year`,
              tableHtml(
                ["Level", "Jobs with pay", "Middle", "Lowest to highest"],
                levels.map((item) => row(item.label, item.pay)),
              ),
            )
          : "",
        remote && office
          ? section(
              "Remote and office",
              tableHtml(
                ["Where", "Jobs with pay", "Middle", "Lowest to highest"],
                [row("Remote", remote), row("Office or hybrid", office)],
              ),
            )
          : "",
        all.length > 1
          ? section(
              "By currency",
              tableHtml(
                ["Currency", "Jobs with pay", "Middle", "Lowest to highest"],
                all.map((pay) => row(pay.currency, pay)),
              ),
            )
          : "",
        textSection("Read these numbers with care", [
          "They come from job posts, not from payslips. Most posts with pay are from companies in the US, so the numbers are mostly US numbers. Very few companies in India write the pay in the job post.",
          "“Middle” means half of the jobs pay more and half pay less, using the middle of each job’s own range. We leave out every group with fewer than 3 jobs.",
        ]),
        pageLinks(catalogue, [
          "design",
          "product-designer",
          "product-designer/remote",
          "ux-designer",
        ]),
      ].join("\n"),
      faqs: [
        ...(senior
          ? [
              {
                q: "What does a senior product designer earn?",
                a: `In the ${n(senior.count)} senior design posts that give yearly pay in ${main.currency}, the middle one is ${money(main.currency, senior.middle)} a year. They run from ${money(main.currency, senior.low)} to ${money(main.currency, senior.high)}.`,
              },
            ]
          : []),
        ...(remote && office
          ? [
              {
                q: "Do remote design jobs pay less?",
                a: `In today’s posts the middle remote job pays ${money(main.currency, remote.middle)} a year and the middle office or hybrid job ${money(main.currency, office.middle)}. These are ${n(remote.count)} and ${n(office.count)} jobs, so take it as a hint, not a rule.`,
              },
            ]
          : []),
        {
          q: "Where do these numbers come from?",
          a: "From the companies’ own job posts that we read every day. We don’t use surveys, and we don’t fill in pay that a company didn’t write.",
        },
      ],
    };
  },
};

export const DATA_PAGES: DataPage[] = [
  indiaCompanies,
  designToday,
  remotePay,
  designPay,
];
