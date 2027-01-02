import type { CompanyAbout } from "../../src/shared/customer-completion.ts";
import {
  cleanJobTitle,
  companyJobsHref,
  daysAgo,
} from "../../src/shared/seo-text.ts";
import {
  isIndexed,
  pageLabel,
  plural,
  rolePageOfJob,
  type CatalogueJob,
  type RolePage,
  type SeoCatalogue,
} from "./seo-catalogue.ts";
import {
  companiesOf,
  foundWithin,
  inIndia,
  jobPay,
  listNames,
  n,
  openToIndia,
  today,
} from "./seo-stats.ts";

const byCompany = new WeakMap<SeoCatalogue, Map<string, CatalogueJob[]>>();

function jobsOfCompany(catalogue: SeoCatalogue, slug: string) {
  let known = byCompany.get(catalogue);
  if (!known) {
    known = new Map(
      companiesOf(catalogue.jobs).map((company) => [
        company.slug,
        company.jobs,
      ]),
    );
    byCompany.set(catalogue, known);
  }
  return known.get(slug) ?? [];
}

/** The role pages these jobs belong to, the company's biggest first. */
function rolesOf(catalogue: SeoCatalogue, jobs: CatalogueJob[]) {
  const counts = new Map<string, { page: RolePage; count: number }>();
  for (const job of jobs) {
    const page = rolePageOfJob(catalogue, job.id);
    if (!page) continue;
    const known = counts.get(page.path);
    if (known) known.count += 1;
    else counts.set(page.path, { page, count: 1 });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count);
}

/**
 * Questions and answers and links under a company's job list, for people and
 * for search engines and assistants. The server HTML and the app show the same
 * ones. Null when the company has no job in the catalogue.
 */
export function companyAbout(
  catalogue: SeoCatalogue | null,
  company: { slug: string; name: string; active_job_count: number },
): CompanyAbout | null {
  const jobs = catalogue ? jobsOfCompany(catalogue, company.slug) : [];
  if (!catalogue || !jobs.length || !company.active_job_count) return null;
  const { name } = company;
  const week = foundWithin(jobs, 7);
  const remote = jobs.filter((job) => job.workplace_type === "remote").length;
  const hybrid = jobs.filter((job) => job.workplace_type === "hybrid").length;
  const open = jobs.filter(openToIndia).length;
  const office = jobs.filter((job) => inIndia(job) && !openToIndia(job)).length;
  const paid = jobs.filter(jobPay);
  const roles = rolesOf(catalogue, jobs);
  const is = (count: number) => (count === 1 ? "is" : "are");

  const faqs = [
    {
      q: `How many jobs does ${name} have open?`,
      a: `On ${today()} we list ${plural(company.active_job_count, "tech and design job")} at ${name}. ${
        week
          ? `${n(week)} ${week === 1 ? "was" : "were"} found in the last 7 days.`
          : `The newest was found ${daysAgo(jobs[0].first_seen_at)}.`
      } ${name} may have other kinds of jobs on its own careers page.`,
    },
    {
      q: `Does ${name} hire remotely?`,
      a: `${
        remote
          ? `Yes. ${n(remote)} of these jobs ${is(remote)} remote.`
          : "None of the jobs we list now is marked as remote."
      }${hybrid ? ` ${n(hybrid)} ${is(hybrid)} hybrid.` : ""}`,
    },
    {
      q: `Does ${name} hire from India?`,
      a:
        open || office
          ? `Yes. ${listNames(
              [
                open
                  ? `${n(open)} ${is(open)} remote and open to people in India`
                  : "",
                office
                  ? `${n(office)} ${is(office)} at an office in India`
                  : "",
              ].filter(Boolean),
            )}.`
          : "Not that we can see. None of the jobs we list now is in India, and no remote one says it is open to India.",
    },
    ...(paid.length
      ? [
          {
            q: `Does ${name} say what it pays?`,
            a: `In ${n(paid.length)} of the jobs we list, yes. For example, ${cleanJobTitle(paid[0].title)}: ${jobPay(paid[0])}.`,
          },
        ]
      : []),
  ];

  const main = roles[0]?.page;
  return {
    faqs,
    roles: roles
      .filter(({ page }) => isIndexed(page))
      .slice(0, 6)
      .map(({ page }) => ({ href: page.path, label: pageLabel(page) })),
    similar: main
      ? {
          title: `Also hiring: ${pageLabel(main)}`,
          links: companiesOf(main.jobs)
            .filter((other) => other.slug !== company.slug)
            .slice(0, 6)
            .map((other) => ({
              href: companyJobsHref(other.slug),
              label: other.name,
            })),
        }
      : null,
  };
}
