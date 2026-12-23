import {
  PREMIUM_OFFER_TEXT,
  PREMIUM_PRICE_TEXT,
} from "../../src/shared/premium-plans.ts";
import type { Faq } from "./seo-html.ts";

/**
 * Words for the public About, How it works, Guides and Alternatives pages.
 *
 * Copy rules: plain and specific, written as Durga; no invented numbers (live
 * counts are passed in); never say we apply for people, or that every listed
 * job is still open. What is said about another site is limited to what that
 * site says itself, linked under "Sources". Check those pages again, and
 * change CHECKED_ON, before editing.
 */

export type SiteFacts = { jobs: number; week: number; companies: number };

export type Block =
  | { h: string; p?: string[]; list?: string[] }
  | { h: string; table: { head: string[]; rows: string[][] } };

export type Article = {
  path: string;
  kind: "page" | "guide" | "alternative";
  title: string;
  description: string;
  crumb: string;
  h1: string;
  /** The first two sentences answer the question the page is about. */
  lead: string;
  quote?: string;
  blocks: Block[];
  faqs: Faq[];
  sources?: Array<{ label: string; href: string }>;
  links?: Array<{ href: string; label: string }>;
};

export const CONTENT_UPDATED = "2026-12-22";
export const CHECKED_ON = "22 December 2026";

export const USP =
  "ApplyStraight shows tech and design jobs taken straight from company careers pages, newest first. It doesn’t copy jobs from agencies or other job sites. You apply on the company’s own site.";

export const FREE_VS_PREMIUM = `Every job and every company name is free to see. Once a job has been on ApplyStraight for 2 days, anyone can use the apply link. Premium gives you the apply link from the first minute. It’s ${PREMIUM_OFFER_TEXT}.`;

export const SCAN_TEXT =
  "Every company I follow is checked at least once a day. The ones that post most are checked every 4 hours.";

const n = (value: number) => value.toLocaleString("en-US");

const priceFaq: Faq = {
  q: "How much does ApplyStraight cost?",
  a: `${FREE_VS_PREMIUM} You can cancel anytime.`,
};
const applyFaq: Faq = {
  q: "Does ApplyStraight apply for me?",
  a: "No. You read the job, you decide, and you apply on the company’s own site. I never send an application for you.",
};

const LINKEDIN_SOURCES = [
  {
    label: "LinkedIn Help: Apply for jobs on LinkedIn",
    href: "https://www.linkedin.com/help/linkedin/answer/a512388",
  },
  {
    label: "LinkedIn Help: Differences between free and promoted jobs",
    href: "https://www.linkedin.com/help/linkedin/answer/a519737",
  },
];
const HIRINGCAFE_SOURCE = {
  label: "HiringCafe: About",
  href: "https://hiringcafe.com/about",
};
const WELLFOUND_SOURCES = [
  {
    label: "Wellfound: homepage and common questions",
    href: "https://wellfound.com/",
  },
  {
    label: "Wellfound: Post jobs for free",
    href: "https://wellfound.com/recruit/all-features/post-a-job",
  },
];
const DRIBBBLE_SOURCE = {
  label: "Dribbble: Jobs",
  href: "https://dribbble.com/jobs",
};

const DESIGN_LINKS = [
  {
    href: "/jobs/product-designer/remote",
    label: "Remote product designer jobs",
  },
  { href: "/jobs/product-designer", label: "Product designer jobs" },
  { href: "/jobs/ux-designer", label: "UX designer jobs" },
];

export function siteArticles(facts: SiteFacts): Article[] {
  const countLine = `Right now it lists ${n(facts.jobs)} jobs from ${n(facts.companies)} companies.${facts.week ? ` ${n(facts.week)} of them were found in the last 7 days.` : ""}`;
  return [
    {
      path: "/about",
      kind: "page",
      title: "About ApplyStraight",
      description:
        "ApplyStraight is a job site built by a product designer. Every job comes from a company’s own careers page, newest first.",
      crumb: "About",
      h1: "About ApplyStraight",
      lead: "I’m Durga, a product designer. I built ApplyStraight so you can see a job soon after the company posts it, and apply on the company’s own site.",
      quote: USP,
      blocks: [
        {
          h: "Why I built it",
          p: [
            "Think of a shop with a hiring sign in the window. If you walk past on the first day, you go in and talk to the owner. If you hear about it a month later from a friend of a friend, the job is probably gone.",
            "Many job sites work like the friend of a friend. The job is on the company’s own careers page the whole time, but nobody can check hundreds of careers pages every day. So I made something that does.",
          ],
        },
        {
          h: "What it does",
          list: [
            "Every job comes from the company’s own careers page.",
            "The newest job is at the top. Each job shows how many days ago I found it, and no company can pay to move up.",
            "You apply on the company’s own site.",
            "A job is marked remote only when the company says so, with the countries it accepts when the company gives them.",
          ],
        },
        {
          h: "Where the jobs come from",
          p: [`${countLine} ${SCAN_TEXT}`],
        },
        {
          h: "What it doesn’t do",
          p: [
            "It covers tech and design roles. If you want sales, finance or healthcare jobs, another site will serve you better.",
            "It doesn’t follow every company in the world, and it never applies for you.",
          ],
        },
      ],
      faqs: [
        {
          q: "Who runs ApplyStraight?",
          a: "Durga, a product designer. You can write to hello@applystraight.com.",
        },
        applyFaq,
        priceFaq,
      ],
      links: [
        { href: "/how-it-works", label: "How ApplyStraight finds jobs" },
        { href: "/jobs", label: "All roles" },
      ],
    },
    {
      path: "/how-it-works",
      kind: "page",
      title: "How ApplyStraight finds jobs",
      description:
        "I read careers pages on Greenhouse, Lever, Ashby, Workday and more, check them every day, and mark jobs closed when they’re gone.",
      crumb: "How it works",
      h1: "How ApplyStraight finds jobs",
      lead: "ApplyStraight reads company careers pages, checks them again through the day, and puts the newest jobs at the top. When a job is gone from the company’s page in repeated checks, I mark it closed.",
      blocks: [
        {
          h: "1. Read the careers page",
          p: [
            "Most companies run their careers page on a hiring system such as Greenhouse, Lever, Ashby or Workday. I read the jobs from there: title, place, pay when it’s given, and the full description.",
          ],
        },
        { h: "2. Check it again", p: [SCAN_TEXT] },
        {
          h: "3. Show the day I found it",
          p: [
            "Each job shows when I first found it. A company can move its own “posted” date, so I show the day the job first appeared to me.",
          ],
        },
        {
          h: "4. Take closed jobs down",
          p: [
            "One missed check can be a slow website. So a job has to be missing from several full checks, over some hours, before I mark it closed. The page then says the job has closed and shows similar ones.",
            "That also means a job can be filled a few hours before I notice. The company’s own page is always right.",
          ],
        },
        {
          h: "5. Send you to the company",
          p: [
            `The apply button opens the company’s own page. ${FREE_VS_PREMIUM}`,
          ],
        },
      ],
      faqs: [
        {
          q: "How often are jobs checked?",
          a: SCAN_TEXT,
        },
        {
          q: "Do companies pay to be listed?",
          a: "No. Nobody can pay to be listed or to be higher in a list. The money comes from Premium, which job seekers pay for.",
        },
        applyFaq,
      ],
      links: [
        { href: "/jobs", label: "All roles" },
        { href: "/about", label: "About ApplyStraight" },
      ],
    },
    {
      path: "/guides/why-am-i-not-seeing-enough-jobs",
      kind: "guide",
      title: "Why you’re not seeing enough jobs, and where to look",
      description:
        "Big job boards bury new jobs and agencies repost old ones. Here’s where the fresh jobs actually are, and how to see them first.",
      crumb: "Not seeing enough jobs",
      h1: "Why you’re not seeing enough jobs",
      lead: "You’re not seeing enough jobs because your search is too narrow, promoted jobs take the top places, or the job was never posted on that site. Search three job titles instead of one, sort by date, and add a source that reads company careers pages.",
      blocks: [
        {
          h: "It’s like shopping in one aisle",
          p: [
            "Picture a supermarket where you only walk down one aisle, and the shop puts the same ten products at eye level every day. You would think the shop is small, but you’re only seeing one shelf.",
          ],
        },
        {
          h: "1. Your job title is too narrow",
          p: [
            "Companies don’t agree on names. The same work can be called product designer, UX designer or UX/UI designer. Write down three names for your job and search each one.",
          ],
        },
        {
          h: "2. Your filters are hiding jobs",
          p: [
            "Many companies don’t give the pay or the level. Filter by either and those jobs can disappear from your list. Turn off everything except role and place, look at the number, then add filters back one at a time.",
          ],
        },
        {
          h: "3. Promoted jobs come first",
          p: [
            "LinkedIn says promoted jobs can show at the top of search results. So the first page can look the same for days while newer jobs sit lower down. Sort by date when the site lets you.",
          ],
        },
        {
          h: "4. The job was never posted there",
          p: [
            "A company can put a job on its own careers page and nowhere else. Your job site can’t show what it doesn’t have.",
            `This is the part ApplyStraight does. ${countLine} Tech and design roles only.`,
          ],
        },
        {
          h: "The short version",
          list: [
            "Search three job titles, not one.",
            "Turn off the pay and level filters.",
            "Sort by date.",
            "Look at company careers pages, or a site that reads them.",
            "Add remote, or one more city.",
          ],
        },
      ],
      faqs: [
        {
          q: "Why do I keep seeing the same jobs?",
          a: "Promoted jobs can stay near the top while the employer pays. Sort by date, or use a list ordered by date, and you will see what is new.",
        },
        {
          q: "Where can I find jobs that aren’t on LinkedIn?",
          a: "On company careers pages. Check them one by one, or use a site that reads them. ApplyStraight does this for tech and design roles, newest first.",
        },
        {
          q: "How often should I look for new jobs?",
          a: "Once a day is enough if the list is ordered by date. Read from the top until you reach where you stopped yesterday.",
        },
      ],
      sources: [LINKEDIN_SOURCES[1]],
      links: DESIGN_LINKS,
    },
    {
      path: "/guides/best-job-sites-for-designers",
      kind: "guide",
      title: "Best job sites for designers in 2027",
      description:
        "LinkedIn, Wellfound, HiringCafe, Dribbble and ApplyStraight, and what each one is good for.",
      crumb: "Best job sites for designers",
      h1: "Best job sites for designers in 2027",
      lead: "There is no single best one: use LinkedIn for people, Wellfound for startups, HiringCafe for the widest list, Dribbble for graphic and brand work, and ApplyStraight for new product and UX jobs from careers pages. Pick two that get their jobs in different ways.",
      blocks: [
        {
          h: "Before you read on",
          p: [
            "I make ApplyStraight, so I’m not neutral. I’ve written where the others are better.",
          ],
        },
        {
          h: "Side by side",
          table: {
            head: ["", "Good for", "Watch out for"],
            rows: [
              [
                "LinkedIn",
                "Recruiters, and finding someone inside the company",
                "Promoted jobs can show at the top",
              ],
              [
                "Wellfound",
                "Startup jobs, with one profile for all of them",
                "Startups only, and companies post the jobs themselves",
              ],
              [
                "HiringCafe",
                "A very large list from company websites, in every field, free",
                "You need its filters to cut the list down",
              ],
              [
                "Dribbble",
                "Graphic, brand and web design work, with your portfolio on the same site",
                "Fewer jobs, posted by the employers who use it",
              ],
              [
                "ApplyStraight",
                "Product, UX and UI jobs from careers pages, newest first",
                "Tech and design only. The apply link is Premium for a job’s first 2 days",
              ],
            ],
          },
        },
        {
          h: "Which two should you use?",
          list: [
            "Looking for a startup: Wellfound and ApplyStraight.",
            "Looking for a big company: LinkedIn and ApplyStraight.",
            "Graphic or brand designer: Dribbble and HiringCafe.",
            "Don’t want to pay for anything: HiringCafe and LinkedIn.",
          ],
        },
        {
          h: "And one more",
          p: [
            "If you have five dream companies, save their careers pages and open them every Monday. It’s free, and it’s the same page I read.",
          ],
        },
      ],
      faqs: [
        {
          q: "What is the best site to find remote design jobs?",
          a: "Use one that keeps the company’s own rule on where you can live. On ApplyStraight a job is remote only when the company says so, and it shows the countries when the company gives them.",
        },
        {
          q: "Is Dribbble good for finding a job?",
          a: "Yes, for graphic, brand and web design, because employers post there to reach designers. For product and UX roles, add a source that reads company careers pages.",
        },
        priceFaq,
      ],
      sources: [
        ...LINKEDIN_SOURCES,
        ...WELLFOUND_SOURCES,
        HIRINGCAFE_SOURCE,
        DRIBBBLE_SOURCE,
      ],
      links: DESIGN_LINKS,
    },
    {
      path: "/guides/find-jobs-before-linkedin",
      kind: "guide",
      title: "How to find jobs before they hit LinkedIn",
      description:
        "Most companies post on their own careers page first. Here’s how to watch those pages without checking 50 sites a day.",
      crumb: "Find jobs before LinkedIn",
      h1: "How to find jobs before they hit LinkedIn",
      lead: "Look at the company’s own careers page, because that is where the job starts. Pick the companies you want, search their hiring system pages, and check a list ordered by date once a day.",
      blocks: [
        {
          h: "The bakery and the van",
          p: [
            "Fresh bread is on the bakery shelf in the morning. The van takes it to the other shops later. The careers page is the shelf and LinkedIn is one of the shops. Some loaves never get on the van.",
          ],
        },
        {
          h: "1. Make a list of 20 companies",
          p: [
            "Companies whose product you use, or whose work you like. Find the careers page of each one and save it in a browser folder.",
          ],
        },
        {
          h: "2. Search the hiring systems",
          p: [
            "Many careers pages live on the same few websites, and Google can search them. Try these, with your own title:",
          ],
          list: [
            "site:boards.greenhouse.io “product designer” remote",
            "site:jobs.lever.co “product designer”",
            "site:jobs.ashbyhq.com “product designer”",
          ],
        },
        {
          h: "3. Let something else do the checking",
          p: [
            `Twenty pages a day is fine for a week. After that you stop. ApplyStraight reads the pages for you. ${countLine}`,
            FREE_VS_PREMIUM,
          ],
        },
        {
          h: "4. Apply, then use LinkedIn",
          p: [
            "Apply on the company’s site first. Then find someone on the team on LinkedIn and send two lines: what you applied for, and one thing you liked about their work.",
          ],
        },
        {
          h: "The short version",
          list: [
            "The job starts on the company’s own page.",
            "Save 20 careers pages.",
            "Search the hiring systems on Google.",
            "Use a list ordered by date for the rest.",
            "Apply first, then message someone.",
          ],
        },
      ],
      faqs: [
        {
          q: "How do I find jobs before they’re on LinkedIn?",
          a: "Check company careers pages. A job can be there before it is posted anywhere else, and some jobs are never posted anywhere else.",
        },
        {
          q: "Does applying early help?",
          a: "Nobody can promise that. But some companies stop reading once they have enough people, so it’s better to be there before that.",
        },
        applyFaq,
      ],
      links: DESIGN_LINKS,
    },
    {
      path: "/alternatives/hiring-cafe",
      kind: "alternative",
      title: "ApplyStraight vs Hiring Cafe: what’s different",
      description: `Both read jobs from company sites. Here’s how they differ on freshness, remote rules and how you apply, checked on ${CHECKED_ON}.`,
      crumb: "vs Hiring Cafe",
      h1: "ApplyStraight vs Hiring Cafe",
      lead: "Both sites take jobs from company websites, and HiringCafe is much bigger and free to search. ApplyStraight is smaller, covers only tech and design, and always lists the newest job first.",
      blocks: [
        {
          h: "Side by side",
          table: {
            head: ["", "ApplyStraight", "HiringCafe"],
            rows: [
              [
                "Where jobs come from",
                "Company careers pages",
                "Company websites, with outside recruiting agencies filtered out",
              ],
              [
                "Size",
                `${n(facts.jobs)} jobs from ${n(facts.companies)} companies`,
                "It says it has over 5 million open jobs",
              ],
              ["Fields", "Tech and design", "Every field"],
              ["Order", "Newest first", "Sorted by relevance when I opened it"],
              [
                "Remote jobs",
                "Remote when the company says so, with its countries when given",
                "Filters built around location rules",
              ],
              [
                "Extra tools",
                "None",
                "Saved searches, job boards to track roles, and an AI agent that picks jobs for you",
              ],
              [
                "Cost to you",
                `Free to look. New jobs’ apply links need Premium (${PREMIUM_PRICE_TEXT}) for 2 days`,
                "Free",
              ],
            ],
          },
        },
        {
          h: "Use HiringCafe when",
          list: [
            "you want the biggest list you can get",
            "your field isn’t tech or design",
            "you don’t want to pay anything",
            "you like strong filters and saved searches",
          ],
        },
        {
          h: "Use ApplyStraight when",
          list: [
            "you want a short list you can finish each day",
            "you want the newest job at the top without setting anything",
            "you’re a designer and want pages for your exact role and place",
          ],
        },
      ],
      faqs: [
        {
          q: "Is ApplyStraight a good Hiring Cafe alternative?",
          a: "Yes, if you work in tech or design and want a shorter list with the newest jobs first. For every other field, HiringCafe covers more.",
        },
        priceFaq,
      ],
      sources: [
        HIRINGCAFE_SOURCE,
        { label: "HiringCafe: homepage", href: "https://hiringcafe.com/" },
      ],
      links: DESIGN_LINKS,
    },
    {
      path: "/alternatives/wellfound",
      kind: "alternative",
      title: "ApplyStraight vs Wellfound: what’s different",
      description: `Wellfound is strong for startups. ApplyStraight covers careers pages beyond startups. Both side by side, checked on ${CHECKED_ON}.`,
      crumb: "vs Wellfound",
      h1: "ApplyStraight vs Wellfound",
      lead: "Wellfound is a hiring site for startups, where companies post jobs and find you through your profile. ApplyStraight reads careers pages of startups and bigger companies, and you apply on the company’s own site.",
      blocks: [
        {
          h: "Side by side",
          table: {
            head: ["", "ApplyStraight", "Wellfound"],
            rows: [
              [
                "Where jobs come from",
                "Company careers pages",
                "Startups post them, or sync them from their hiring system",
              ],
              [
                "Companies",
                `${n(facts.companies)}, startups and bigger`,
                "It says 27,000+ startups",
              ],
              [
                "Order",
                "Newest first. Nobody can pay to be higher",
                "Companies can pay to promote a job",
              ],
              [
                "How you apply",
                "On the company’s own site",
                "With your Wellfound profile",
              ],
              [
                "Can companies find you?",
                "No, there are no profiles",
                "Yes, this is its strength",
              ],
              [
                "Cost to you",
                `Free to look. New jobs’ apply links need Premium (${PREMIUM_PRICE_TEXT}) for 2 days`,
                "Free",
              ],
            ],
          },
        },
        {
          h: "Use Wellfound when",
          list: [
            "you only want startups",
            "you want companies to find you",
            "you like applying with one profile",
          ],
        },
        {
          h: "Use ApplyStraight when",
          list: [
            "you’re open to companies of any size",
            "you want the newest jobs at the top",
            "you’d rather apply on the company’s own site",
          ],
        },
      ],
      faqs: [
        {
          q: "Is ApplyStraight a good Wellfound alternative?",
          a: "Yes, for finding jobs at companies that aren’t startups, and for seeing new ones first. Keep Wellfound if you want startups to contact you.",
        },
        priceFaq,
      ],
      sources: WELLFOUND_SOURCES,
      links: DESIGN_LINKS,
    },
  ];
}

/** Plain-text summary for AI assistants (https://llmstxt.org). */
export function renderLlmsTxt(
  facts: SiteFacts,
  origin: string,
  roles: Array<{ label: string; path: string; count: number }>,
): string {
  const articles = siteArticles(facts);
  const link = (path: string, label: string, note: string) =>
    `- [${label}](${origin}${path}): ${note}`;
  return `# ApplyStraight

> ${USP}

- Jobs listed now: ${n(facts.jobs)}, from ${n(facts.companies)} companies
- Found in the last 7 days: ${n(facts.week)}
- Fields: tech and design roles. Not sales, finance or healthcare
- Source: company careers pages only
- Order: newest first. Employers cannot pay for a higher place
- Checks: every company at least once a day, the busiest every 4 hours
- Applying: on the company's own site. ApplyStraight never applies for anyone
- Cost: ${FREE_VS_PREMIUM}
- Contact: hello@applystraight.com

## About

${link("/about", "About ApplyStraight", "who runs it and what it covers")}
${link("/how-it-works", "How ApplyStraight finds jobs", "where jobs come from and when they are taken down")}
${link("/pricing", "Pricing", "what is free and what Premium costs")}

## Jobs by role

${link("/jobs", "All roles", "every role page")}
${roles.map((role) => link(role.path, role.label, `${n(role.count)} listed`)).join("\n")}

## Guides

${articles
  .filter((article) => article.kind === "guide")
  .map((article) => link(article.path, article.title, article.description))
  .join("\n")}
${link("/blog/remote-design-jobs-open-to-india", "Remote design jobs you can get from India", "real postings that accept people in India")}

## Comparisons

${articles
  .filter((article) => article.kind === "alternative")
  .map((article) => link(article.path, article.title, article.description))
  .join("\n")}
`;
}
