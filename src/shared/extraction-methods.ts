import { providers, type Provider } from "./ats.ts";

// An extraction method is the reusable recipe for one ATS: how a company's board is
// identified, which endpoints are read, what the data looks like, and how a scheduled
// run avoids re-extracting jobs it already holds. Adding a company only needs the
// method plus its career page URL, board URL or board token.

export type MethodField = { source: string; target: string; note?: string };
export type ExtractionMethod = {
  provider: Provider;
  label: string;
  status: "documented" | "adapter_only";
  kind: "public_ats_api" | "employer_api";
  summary: string;
  setup: {
    accepts: string[];
    identifier: string;
    examples: { input: string; identifier: string }[];
  };
  endpoints: {
    name: string;
    method: "GET" | "POST";
    url: string;
    note: string;
  }[];
  pagination: string;
  postingDate: { field: string | null; trusted: boolean; note: string };
  updatedField: string | null;
  incremental: {
    serverSideDateFilter: boolean;
    strategy: string;
    steps: string[];
  };
  fields: MethodField[];
  limits: string[];
  officialDocs: string | null;
  /** The whole fetch logic of one run, written from the adapter code. */
  recipe: RunRecipe;
};

/**
 * How one scheduled run of a method works, step by step. Written from the
 * current code (server/ats/extraction/*), not from plans.
 */
export type RunRecipe = {
  /** How the list is read: request, paging, page cap. */
  list: string;
  /** Where the job ID comes from. */
  identity: string;
  /** What makes a job new (the same for every method). */
  newness: string;
  /** Which field gives the posting date, or none. */
  date: string;
  /** When per-job detail requests happen. */
  details: string;
  /** When a run stops reading. */
  stop: string;
  /** One sentence: how the run limits itself to new jobs. */
  last24h: string;
};
const sharedNewness =
  "An ID not yet in public.job_listings for this board is new; its first_seen_at is the discovery date. The posting date only filters stale listings: posted more than 2 days before we first saw them are not admitted (7 days on a board's first sync; longer after a gap in full reads).";
const sharedStop =
  "End of the list, the page cap, or the run budget (60 seconds, 32 MB, 10,000 jobs). A run that stops early is partial and never closes missing jobs.";
const fullList =
  "The whole list is read every run (it is one request or a few pages); unseen IDs are admitted only when their title matches an import-enabled role and they are not stale, and tracked jobs are rewritten only when their content changes.";
export const runRecipes: Record<Provider, RunRecipe> = {
  greenhouse: {
    list: "GET boards-api.greenhouse.io/v1/boards/{token}/jobs?content=false: every open job in one light response, no paging.",
    identity: "id",
    newness: sharedNewness,
    date: "first_published (updated_at is the edit date, never a posting date).",
    details:
      "GET .../jobs/{id} only for unseen IDs that are not stale (and, when already in the listing index, whose title matches an import-enabled role), and for tracked jobs whose updated_at changed. At most 250 per run.",
    stop: sharedStop,
    last24h:
      "One light list per run; details only for new, role-matching, non-stale IDs and changed tracked jobs, so a quiet board costs one request.",
  },
  lever: {
    list: "GET api.lever.co/v0/postings/{company}?skip=&limit=50, up to 201 pages.",
    identity: "id",
    newness: sharedNewness,
    date: "createdAt (epoch milliseconds).",
    details: "None: descriptions are in the list.",
    stop: sharedStop + " Also a page shorter than 50.",
    last24h: fullList,
  },
  ashby: {
    list: "GET api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true: one response.",
    identity: "The UUID in jobUrl.",
    newness: sharedNewness,
    date: "publishedAt (last publish; may be later than the first posting).",
    details: "None: descriptions are in the board response.",
    stop: sharedStop,
    last24h: fullList,
  },
  workable: {
    list: "GET apply.workable.com/api/v1/widget/accounts/{account}?details=true: one response.",
    identity: "shortcode (multi-location items with one shortcode are merged).",
    newness: sharedNewness,
    date: "published_on (day precision).",
    details: "None: descriptions are in the account response.",
    stop: sharedStop,
    last24h: fullList,
  },
  teamtailor: {
    list: "GET {company}.teamtailor.com JSON:API jobs list, following its next links, up to 41 pages.",
    identity: "id",
    newness: sharedNewness,
    date: "date_published, else the JobPosting datePosted it carries.",
    details: "None.",
    stop: sharedStop + " Also when there is no next link.",
    last24h: fullList,
  },
  smartrecruiters: {
    list: "GET api.smartrecruiters.com/v1/companies/{company}/postings?offset=&limit=100, up to 41 pages.",
    identity: "id",
    newness: sharedNewness,
    date: "releasedDate (from the detail, else the list).",
    details:
      "One detail per listed posting, 8 at a time, before the role filter (descriptions are not in the list). The 250-detail and 60-second budget makes big boards partial.",
    stop: sharedStop + " Also a page shorter than 100.",
    last24h:
      "Every posting is read and detailed each run; only new, role-matching, non-stale IDs are admitted.",
  },
  recruitee: {
    list: "GET {company}.recruitee.com/api/offers: one response.",
    identity: "id",
    newness: sharedNewness,
    date: "published_at.",
    details: "None.",
    stop: sharedStop,
    last24h: fullList,
  },
  bamboohr: {
    list: "GET {company}.bamboohr.com/careers/list: one response.",
    identity: "id",
    newness: sharedNewness,
    date: "datePosted from each job's detail.",
    details:
      "One detail per listed job, 8 at a time, before the role filter. Same 250-detail budget.",
    stop: sharedStop,
    last24h:
      "Every job is read and detailed each run; only new, role-matching, non-stale IDs are admitted.",
  },
  successfactors: {
    list: "The employer's SAP SuccessFactors search pages (HTML or JSON, per sap-boards.ts), following the next page, up to 41 pages.",
    identity: "The job id in each result link.",
    newness: sharedNewness,
    date: "The listed date (English dates such as Dec 10, 2026).",
    details: "None.",
    stop: sharedStop + " Also when there is no next page.",
    last24h: fullList,
  },
  successfactors_site: {
    list: "GET https://{domain}/sitemap.xml: every job page, all countries, in one request. With no jobs there: the RSS feed, then /search/?locationsearch=India (25 per page), then the JSON search of newer sites. The first that returns jobs is used. robots.txt is obeyed, and SAP's usual robots.txt closes the RSS feed and the JSON search.",
    identity:
      "The number in the job link; newer sites' requisition numbers are stored as req-{number}.",
    newness: sharedNewness,
    date: "datePosted on the job page, or its Posting Start Date line; some sites show no date.",
    details:
      "The job page, only for a new job whose title matches an import-enabled role and whose link says India or no known place. One request a second, newest first. A page is not read twice unless its sitemap date changes; stored jobs are looked at again after 14 days.",
    stop: "The run budget (120 seconds). Jobs not reached wait for the next run and close nothing. A 401, 403 or 429 ends the run with that error.",
    last24h:
      "One sitemap request per run, then pages only for new, role-matching jobs that are or may be in India.",
  },
  oracle: {
    list: "Oracle Recruiting Cloud requisitions search, following the next offset, up to 41 pages (Hexaware only).",
    identity: "Id",
    newness: sharedNewness,
    date: "PostedDate.",
    details: "None.",
    stop: sharedStop + " Also when there is no next page.",
    last24h: fullList,
  },
  workday: {
    list: "POST /wday/cxs/{tenant}/{site}/jobs with offset/limit 20, up to 100 pages.",
    identity: "The requisition id after the last _ in externalPath.",
    newness: sharedNewness,
    date: "The detail's startDate, else an approximate day from 'Posted N Days Ago' (30+ = 31 days).",
    details:
      "GET {externalPath} only for new jobs posted in the last 2 days that match a role, 4 at a time.",
    stop: sharedStop + " Also a page shorter than 20.",
    last24h:
      "The whole list is paged every run, but details are read only for recently posted jobs.",
  },
  rippling: {
    list: "GET api/v2/board/{board}/jobs?page=&pageSize=100, following the pages.",
    identity: "The job UUID.",
    newness: sharedNewness,
    date: "createdOn from the detail (boards of 150 jobs or fewer); otherwise none, so first_seen_at is used.",
    details:
      "GET api/v1/board/{board}/jobs/{id} for every job on boards of 150 jobs or fewer, 4 at a time with a 200 ms pause; bigger boards stay list-only.",
    stop: sharedStop,
    last24h: fullList,
  },
  gem: {
    list: "GET api.gem.com/job_board/v0/{board}/job_posts/: one response.",
    identity: "id",
    newness: sharedNewness,
    date: "first_published_at, else created_at.",
    details: "None: descriptions are inline.",
    stop: sharedStop,
    last24h: fullList,
  },
  json_api: {
    list: "GET {list_url} with the board's paging (none, page or offset), up to max_pages (at most 50).",
    identity: "The mapped fields.id path.",
    newness: sharedNewness,
    date: "The mapped fields.posted_at path; with none, first_seen_at is used.",
    details:
      "None, except a job page on the listed detail_hosts for a structured posting date when the list has none and the job is unseen and role-matching.",
    stop:
      sharedStop +
      " Also a short page or the reported total. Early stop (sort newest_first only): a page whose jobs are all already listed or stale ends the run; the snapshot is then incomplete and pages_skipped is counted.",
    last24h:
      "With sort newest_first the run reads only until it reaches jobs it has already seen; otherwise it reads the whole list.",
  },
  html_page: {
    list: "GET {list_url} as plain HTML (no browser), paging by page number, offset or a next-page link, up to max_pages (at most 20). Same-site redirects only (at most 3), robots.txt obeyed.",
    identity:
      "From the job link: its last path part, a configured pattern's first group, or an attribute of the job item.",
    newness: sharedNewness,
    date: "JobPosting datePosted, or the date selector read with the board's date format (including relative dates like '2 days ago'); with none, first_seen_at is used.",
    details:
      "The job's own page (JobPosting JSON-LD first, else the description selector) only for unseen jobs whose title matches an import-enabled role and that are not stale. At most 250 per run.",
    stop:
      sharedStop +
      " Also a page with no jobs or no next link. Early stop (sort newest_first only): a page whose jobs are all already listed or stale ends the run; the snapshot is then incomplete and pages_skipped is counted.",
    last24h:
      "With sort newest_first the run reads only until it reaches jobs it has already seen, and opens job pages only for new, role-matching ones.",
  },
};

const greenhouse: Omit<ExtractionMethod, "recipe"> = {
  provider: "greenhouse",
  label: "Greenhouse",
  status: "documented",
  kind: "public_ats_api",
  summary:
    "Public Job Board API. No key needed. Returns every open job on a board in one response; there is no posted-since filter.",
  setup: {
    accepts: [
      "Career page URL that embeds a Greenhouse board (the page is inspected for the board link)",
      "Hosted board URL: https://job-boards.greenhouse.io/{token} or https://boards.greenhouse.io/{token}",
      "Embed URL: https://boards.greenhouse.io/embed/job_board?for={token}",
      "EU boards: https://job-boards.eu.greenhouse.io/{token} (region eu, API host boards-api.eu.greenhouse.io; since 14 December 2026)",
      "The board token itself (manual setup)",
    ],
    identifier:
      "Board token: 1–128 letters, numbers, hyphens or underscores, usually the company name in lower case.",
    examples: [
      {
        input: "https://job-boards.greenhouse.io/cloudflare",
        identifier: "cloudflare",
      },
      {
        input: "https://boards.greenhouse.io/embed/job_board?for=spotify",
        identifier: "spotify",
      },
    ],
  },
  endpoints: [
    {
      name: "Light job list",
      method: "GET",
      url: "https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=false",
      note: "All open jobs without descriptions. Used by every scheduled run.",
    },
    {
      name: "Job detail",
      method: "GET",
      url: "https://boards-api.greenhouse.io/v1/boards/{token}/jobs/{id}",
      note: "Full description, departments and offices for one job. Only requested for unseen jobs that are not stale and for tracked jobs whose updated_at changed.",
    },
    {
      name: "Full list (preview only)",
      method: "GET",
      url: "https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true",
      note: "Every job with its description. Only the admin extraction preview uses it.",
    },
  ],
  pagination:
    "None. One response holds the whole board; meta.total is checked against the returned count.",
  postingDate: {
    field: "first_published",
    trusted: true,
    note: "first_published is when the job was first posted. updated_at is never used as a posting date.",
  },
  updatedField: "updated_at",
  incremental: {
    serverSideDateFilter: false,
    strategy: "Light list, then filter locally",
    steps: [
      "Read the light list (ids, titles, dates, locations) for the whole board.",
      "Every listed id is recorded as seen, so open jobs are never closed by mistake.",
      "Unseen ids posted more than 2 days ago (7 days on a board's first sync) are excluded without a detail request.",
      "Every other unseen id, including undated ones, gets one detail request; the role filter then decides admission.",
      "Tracked ids with an unchanged updated_at are skipped: no detail request and no re-ingestion.",
      "Ids already in the listing index but not stored as jobs are skipped when their title matches no import-enabled role or they are baseline back catalogue. Adding a role reclassifies the index, so newly matching ids are fetched on the next run.",
      "Tracked ids with a changed updated_at, or closed jobs that reappear, are re-fetched and updated.",
      "Each run records listed, new-in-window (unseen and recent), outside-window (stale), unknown-date, skipped, refreshed and detail-request counts as an extraction.incremental event.",
    ],
  },
  fields: [
    {
      source: "id",
      target: "external_job_id",
      note: "Stable posting id; the job's identity on this board",
    },
    { source: "requisition_id", target: "requisition_id" },
    { source: "title", target: "title" },
    { source: "location.name", target: "location_raw" },
    {
      source: "content",
      target: "description_html / description_text",
      note: "HTML entity-encoded; decoded and sanitized",
    },
    { source: "departments[].name", target: "source_departments" },
    { source: "offices[].name", target: "source_offices" },
    {
      source: "metadata[]",
      target: "source_metadata",
      note: "Custom fields the employer chose to publish",
    },
    { source: "language", target: "source_language" },
    { source: "absolute_url", target: "source_job_url and apply_url" },
    { source: "first_published", target: "source_published_at" },
    { source: "updated_at", target: "source_updated_at" },
  ],
  limits: [
    "Employment type, workplace type and salary are not provided by this API.",
    "Up to 250 detail requests and 60 seconds per run; jobs beyond that make the run partial.",
    "Responses are limited to 16 MiB for the list and 4 MiB per detail.",
  ],
  officialDocs: "https://developers.greenhouse.io/job-board.html",
};

// Shared by full-feed methods (whole board every run; no light list or detail skip).
function fullFeedSteps(read: string, extra: string[] = []): string[] {
  return [
    read,
    "Every listed id is recorded as seen, so open jobs are never closed by mistake. A stored job is closed only after it is missing from 2 complete runs and for at least 6 hours (sync settings).",
    ...extra,
    "Unseen ids posted more than 2 days ago (7 days on a board's first sync) are not admitted. Undated ids are admitted.",
    "Every other unseen id is classified; it is stored only when it matches an import-enabled role.",
    "Tracked ids are re-mapped every run, but a job is only rewritten when its content hash changed.",
  ];
}

const ashby: Omit<ExtractionMethod, "recipe"> = {
  provider: "ashby",
  label: "Ashby",
  status: "documented",
  kind: "public_ats_api",
  summary:
    "Public Posting API. No key needed. Returns every listed job on a board, with descriptions and pay, in one response; there is no posted-since filter.",
  setup: {
    accepts: [
      "Hosted board URL: https://jobs.ashbyhq.com/{board}",
      "A job URL on that board: https://jobs.ashbyhq.com/{board}/{job-uuid}",
      "The board name itself (manual setup)",
    ],
    identifier:
      "Board name: 1–128 letters, numbers, hyphens, underscores, single dots or spaces. Paths and URLs are not identifiers.",
    examples: [
      { input: "https://jobs.ashbyhq.com/acme", identifier: "acme" },
      {
        input: "https://jobs.ashbyhq.com/Acme Labs",
        identifier: "Acme Labs",
      },
    ],
  },
  endpoints: [
    {
      name: "Job board",
      method: "GET",
      url: "https://api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true",
      note: "All listed jobs with HTML and plain descriptions, locations and pay tiers. Used by every scheduled run; no detail requests are needed.",
    },
  ],
  pagination:
    "None. One response holds the whole board; pagination fields in a response are reported as a warning.",
  postingDate: {
    field: "publishedAt",
    trusted: false,
    note: "publishedAt is when the job was last published, which can be later than the first posting (for example after a re-publish). It is stored as the posting date and noted in the job's source metadata.",
  },
  updatedField: null,
  incremental: {
    serverSideDateFilter: false,
    strategy: "Full feed, then filter locally",
    steps: fullFeedSteps(
      "Read the whole board in one response; descriptions are included, so no detail requests are made.",
      ["Jobs with isListed set to false are excluded."],
    ),
  },
  fields: [
    {
      source: "jobUrl (last path part)",
      target: "external_job_id",
      note: "The job UUID; must match id when id is present",
    },
    { source: "title", target: "title" },
    {
      source: "location, address, secondaryLocations[]",
      target: "location_raw / locations_raw / structured_locations",
      note: "postalAddress gives city, region and country",
    },
    { source: "department", target: "source_departments" },
    { source: "employmentType", target: "employment_type_raw" },
    {
      source: "workplaceType",
      target: "workplace_type_raw",
      note: "OnSite, Remote or Hybrid only. isRemote is kept as metadata because Ashby also sets it for hybrid jobs",
    },
    { source: "jobUrl", target: "source_job_url" },
    { source: "applyUrl", target: "apply_url" },
    { source: "publishedAt", target: "source_published_at" },
    {
      source: "descriptionHtml (or descriptionPlain)",
      target: "description_html / description_text",
      note: "Plain text is escaped and wrapped when there is no HTML",
    },
    {
      source: "compensation.compensationTiers[].components[]",
      target: "salary_ranges_raw",
      note: "Salary components only (min, max, currency, interval); falls back to summaryComponents",
    },
  ],
  limits: [
    "No updated timestamp, so changed jobs are found by content hash, not by a date.",
    "One run has 60 seconds and up to 16 MiB for the board response.",
    "The posting date can be a re-publish date (see Posting date).",
  ],
  officialDocs: "https://developers.ashbyhq.com/docs/public-job-posting-api",
};

const workable: Omit<ExtractionMethod, "recipe"> = {
  provider: "workable",
  label: "Workable",
  status: "documented",
  kind: "public_ats_api",
  summary:
    "Public careers widget API. No key needed. One request returns every open job of an account with details; there is no posted-since filter. Workable rate-limits with HTTP 429.",
  setup: {
    accepts: [
      "Hosted board URL: https://apply.workable.com/{account}",
      "A job URL: https://apply.workable.com/{account}/j/{shortcode}",
      "The account name itself (manual setup)",
    ],
    identifier:
      "Account name: 1–128 letters, numbers, hyphens or underscores, as in the apply.workable.com URL.",
    examples: [
      { input: "https://apply.workable.com/acme", identifier: "acme" },
      {
        input: "https://apply.workable.com/acme/j/1A2B3C4D5E",
        identifier: "acme",
      },
    ],
  },
  endpoints: [
    {
      name: "Account jobs with details",
      method: "GET",
      url: "https://apply.workable.com/api/v1/widget/accounts/{account}?details=true",
      note: "All open jobs with descriptions, locations and dates. Used by every scheduled run; no detail requests are needed.",
    },
  ],
  pagination:
    "None. One response holds the whole account; a nextPage field is reported as a warning.",
  postingDate: {
    field: "published_on",
    trusted: true,
    note: "published_on is the date the job was posted (day precision). It is also kept in source metadata.",
  },
  updatedField: null,
  incremental: {
    serverSideDateFilter: false,
    strategy: "Full feed, then filter locally",
    steps: fullFeedSteps(
      "Read the whole account in one response; descriptions are included, so no detail requests are made.",
      [
        "A job posted in several places arrives as several items with the same shortcode; they are merged into one job with all its locations.",
      ],
    ),
  },
  fields: [
    {
      source: "shortcode (or id)",
      target: "external_job_id",
      note: "Stable across runs; also the code in the job URL",
    },
    { source: "code", target: "requisition_id" },
    { source: "title", target: "title" },
    {
      source: "locations[] (or city, state, country)",
      target: "location_raw / locations_raw / structured_locations",
      note: "Hidden locations are skipped",
    },
    { source: "department", target: "source_departments" },
    { source: "employment_type", target: "employment_type_raw" },
    {
      source: "telecommuting / workplace_type",
      target: "workplace_type_raw",
      note: "telecommuting true means Remote",
    },
    { source: "url (or shortlink)", target: "source_job_url" },
    {
      source: "application_url",
      target: "apply_url",
      note: "Falls back to the job URL",
    },
    { source: "published_on", target: "source_published_at" },
    {
      source: "description",
      target: "description_html / description_text",
    },
    {
      source: "experience, function, industry",
      target: "source_metadata",
      note: "Shown as Seniority, Function and Industry",
    },
  ],
  limits: [
    "Rate limited (HTTP 429) when many accounts are read at once. Keep provider concurrency at 2; failed runs are retried on the normal schedule.",
    "No salary and no updated timestamp, so changed jobs are found by content hash.",
    "One run has 60 seconds and up to 16 MiB for the response.",
  ],
  officialDocs: null,
};

const smartrecruiters: Omit<ExtractionMethod, "recipe"> = {
  provider: "smartrecruiters",
  label: "SmartRecruiters",
  status: "documented",
  kind: "public_ats_api",
  summary:
    "Public Posting API. No key needed. A paged list gives every posting without its description, so each posting needs one detail request; there is no posted-since filter.",
  setup: {
    accepts: [
      "Hosted board URL: https://jobs.smartrecruiters.com/{company} or https://careers.smartrecruiters.com/{company}",
      "A job URL: https://jobs.smartrecruiters.com/{company}/{posting-id}-{slug}",
      "The company identifier itself (manual setup)",
    ],
    identifier:
      "Company identifier: 1–128 letters, numbers, hyphens or underscores, as in the jobs.smartrecruiters.com URL.",
    examples: [
      {
        input: "https://jobs.smartrecruiters.com/AcmeInc",
        identifier: "AcmeInc",
      },
      {
        input: "https://careers.smartrecruiters.com/AcmeInc",
        identifier: "AcmeInc",
      },
    ],
  },
  endpoints: [
    {
      name: "Posting list",
      method: "GET",
      url: "https://api.smartrecruiters.com/v1/companies/{company}/postings?offset={n}&limit=100",
      note: "Ids, titles, dates, locations and labels, 100 per page. Used by every scheduled run.",
    },
    {
      name: "Posting detail",
      method: "GET",
      url: "https://api.smartrecruiters.com/v1/companies/{company}/postings/{id}",
      note: "Description sections, apply URL and active flag. Requested for every listed posting, 8 at a time, before the role filter.",
    },
  ],
  pagination:
    "Offset and limit, 100 per page, up to 41 pages (4,100 postings) per run.",
  postingDate: {
    field: "releasedDate",
    trusted: true,
    note: "releasedDate is when the posting was released on the careers site.",
  },
  updatedField: null,
  incremental: {
    serverSideDateFilter: false,
    strategy: "Paged list, detail for every posting",
    steps: fullFeedSteps(
      "Read every page of the posting list, then one detail request per posting (up to the run budget).",
      [
        "Postings whose detail says active is false are excluded.",
        "Details are fetched before the role filter, so non-matching titles still cost a request. Large boards can use up the budget and finish as partial.",
      ],
    ),
  },
  fields: [
    { source: "id", target: "external_job_id" },
    { source: "refNumber", target: "requisition_id" },
    { source: "name", target: "title" },
    {
      source: "location (fullLocation, city, region, country)",
      target: "location_raw / locations_raw / structured_locations",
    },
    {
      source: "location.remote / location.hybrid",
      target: "workplace_type_raw",
      note: "Hybrid, Remote, or Onsite when both are false",
    },
    { source: "department.label", target: "source_departments" },
    { source: "typeOfEmployment.label", target: "employment_type_raw" },
    { source: "language.code", target: "source_language" },
    {
      source: "postingUrl",
      target: "source_job_url",
      note: "Falls back to jobs.smartrecruiters.com/{company}/{id}",
    },
    {
      source: "applyUrl",
      target: "apply_url",
      note: "Falls back to the posting URL",
    },
    { source: "releasedDate", target: "source_published_at" },
    {
      source: "jobAd.sections",
      target: "description_html / description_text",
      note: "Company description, job description, qualifications and additional information, in that order",
    },
    {
      source: "experienceLevel.label",
      target: "source_metadata",
      note: "Shown as Seniority",
    },
  ],
  limits: [
    "Up to 250 detail requests and 60 seconds per run; postings beyond that keep their list fields only and the run is partial.",
    "No salary and no updated timestamp, so changed jobs are found by content hash.",
    "Responses are limited to 16 MiB per list page and 4 MiB per detail.",
  ],
  officialDocs: "https://developers.smartrecruiters.com/docs/posting-api",
};

const workday: Omit<ExtractionMethod, "recipe"> = {
  provider: "workday",
  label: "Workday",
  status: "documented",
  kind: "public_ats_api",
  summary:
    "Workday career sites (*.myworkdayjobs.com). The job list is a JSON POST of 20 jobs per page; each job's description comes from one GET. No key needed.",
  setup: {
    accepts: [
      "Career site URL: https://{host}.wd{N}.myworkdayjobs.com/{site} (with or without a locale such as /en-US, or a job URL on that site)",
      "The identifier {host}.wd{N}/{tenant}/{site} (manual setup)",
    ],
    identifier:
      "{host}.wd{N}/{tenant}/{site}. The tenant is the name in the site's own /wday/cxs/{tenant}/{site}/jobs request; it is usually the host with '-' written as '_' (osv-chegg becomes osv_chegg), which is what URL detection assumes. If a test fails, open the site with browser dev tools and copy the tenant from that request.",
    examples: [
      {
        input: "https://redhat.wd5.myworkdayjobs.com/jobs",
        identifier: "redhat.wd5/redhat/jobs",
      },
      {
        input: "https://osv-chegg.wd5.myworkdayjobs.com/en-US/Chegg",
        identifier: "osv-chegg.wd5/osv_chegg/Chegg",
      },
    ],
  },
  endpoints: [
    {
      name: "Job list",
      method: "POST",
      url: "https://{host}.wd{N}.myworkdayjobs.com/wday/cxs/{tenant}/{site}/jobs",
      note: 'Body {"appliedFacets":{},"limit":20,"offset":0,"searchText":""}. limit is capped at 20; offset grows by 20 until a page returns fewer than 20. total is only reliable on the first page.',
    },
    {
      name: "Job detail",
      method: "GET",
      url: "https://{host}.wd{N}.myworkdayjobs.com/wday/cxs/{tenant}/{site}{externalPath}",
      note: "jobPostingInfo: jobDescription, startDate, timeType, location, additionalLocations, remoteType, jobReqId, externalUrl, country. Requested only for new jobs posted in the last 2 days that match a role, 4 at a time.",
    },
  ],
  pagination:
    "offset/limit in the POST body, 20 per page, at most 100 pages (Workday serves only the first 2000 results of a search).",
  postingDate: {
    field: "startDate (detail)",
    trusted: true,
    note: 'startDate is the posting date. Jobs without a detail request get a day-precision date from the list text ("Posted 3 Days Ago"); "Posted 30+ Days Ago" is stored as 31 days, so it is never added as new.',
  },
  updatedField: null,
  incremental: {
    serverSideDateFilter: false,
    strategy: "Full list every run, details only for recent jobs",
    steps: [
      "POST the list page by page until a page has fewer than 20 jobs.",
      "Every listed job is observed by its requisition id (the text after the last '_' in externalPath), so open jobs are never closed by mistake.",
      "New jobs posted in the last 2 days get one detail request for description, date and locations; older jobs keep list fields only and are not admitted.",
      "Tracked jobs are rewritten only when their content hash changes; a job closes after it is missing from 2 complete runs and for at least 6 hours.",
    ],
  },
  fields: [
    {
      source: "externalPath (suffix) / jobReqId",
      target: "external_job_id / requisition_id",
    },
    { source: "title", target: "title" },
    {
      source: "location + additionalLocations (detail), else locationsText",
      target: "location_raw / locations_raw",
    },
    {
      source: "remoteType",
      target: "workplace_type_raw",
      note: "Remote, Hybrid, On-site as Workday labels them",
    },
    { source: "timeType", target: "employment_type_raw" },
    { source: "jobDescription", target: "description_html / description_text" },
    { source: "startDate", target: "source_published_at" },
    { source: "externalUrl", target: "source_job_url and apply_url" },
    { source: "postedOn", target: "source_metadata", note: "Shown as Posted" },
  ],
  limits: [
    "No salary and no updated timestamp.",
    "Up to 250 detail requests and 60 seconds per run; a busy site's first run can finish partial, which never closes jobs.",
    "Keep about 1 request per second per site and back off on HTTP 429 (Workday rate limits per tenant).",
  ],
  officialDocs: null,
};

const rippling: Omit<ExtractionMethod, "recipe"> = {
  provider: "rippling",
  label: "Rippling",
  status: "documented",
  kind: "public_ats_api",
  summary:
    "Rippling ATS public board API. Returns title, department, locations with workplace type and the job URL, 100 per page. Boards with 150 jobs or fewer also get each job's detail (description, created date, employment type, pay range); bigger boards stay list-only.",
  setup: {
    accepts: [
      "Board URL: https://ats.rippling.com/{board}/jobs, or a job URL on it",
      "The board slug (manual setup)",
    ],
    identifier: "Board slug, the first path segment on ats.rippling.com.",
    examples: [
      {
        input: "https://ats.rippling.com/joinroot/jobs",
        identifier: "joinroot",
      },
    ],
  },
  endpoints: [
    {
      name: "Job list",
      method: "GET",
      url: "https://api.rippling.com/platform/api/ats/v2/board/{board}/jobs?groupJobsByLocation=true&page=0&pageSize=100",
      note: "items[], page, totalPages, totalItems. groupJobsByLocation gives one row per job with all its locations; without it a job repeats once per location. The next page is requested while page + 1 < totalPages.",
    },
    {
      name: "Job detail",
      method: "GET",
      url: "https://api.rippling.com/platform/api/ats/v1/board/{board}/jobs/{id}",
      note: "Only on boards with 150 jobs or fewer, 4 at a time with a 200 ms pause. The v2 detail path returns 404.",
    },
  ],
  pagination: "page and pageSize (100).",
  postingDate: {
    field: null,
    trusted: false,
    note: "Not in the list. The detail's createdOn is stored as the posted date on boards with 150 jobs or fewer. Newness comes from the job id (first_seen).",
  },
  updatedField: null,
  incremental: {
    serverSideDateFilter: false,
    strategy: "Full feed every run",
    steps: [
      "Read every page; every job id is observed.",
      "Unseen ids are stored when their title matches an import-enabled role; undated jobs are admitted by id newness.",
      "Tracked jobs are rewritten only when their content hash changes.",
    ],
  },
  fields: [
    { source: "id", target: "external_job_id" },
    { source: "name", target: "title" },
    {
      source: "locations[] (name, city, state, country, countryCode)",
      target: "location_raw / locations_raw / structured_locations",
    },
    {
      source: "locations[].workplaceType",
      target: "workplace_type_raw",
      note: "REMOTE, HYBRID, ON_SITE",
    },
    { source: "department.name", target: "source_departments" },
    { source: "language", target: "source_language" },
    { source: "url", target: "source_job_url and apply_url" },
  ],
  limits: [
    "Boards with more than 150 jobs have no description, salary, employment type or dates (list only).",
    "The board pages and API on ats.rippling.com answer servers with a Cloudflare challenge (403); only api.rippling.com is used.",
  ],
  officialDocs: null,
};

const gem: Omit<ExtractionMethod, "recipe"> = {
  provider: "gem",
  label: "Gem",
  status: "documented",
  kind: "public_ats_api",
  summary:
    "Gem job board API. One response holds every posting with its HTML description, in a Greenhouse-like shape.",
  setup: {
    accepts: [
      "Board URL: https://jobs.gem.com/{board}, or a job URL on it",
      "The board slug (manual setup)",
    ],
    identifier: "Board slug, the first path segment on jobs.gem.com.",
    examples: [
      { input: "https://jobs.gem.com/promptql", identifier: "promptql" },
    ],
  },
  endpoints: [
    {
      name: "All postings",
      method: "GET",
      url: "https://api.gem.com/job_board/v0/{board}/job_posts/",
      note: "Array of postings with content (HTML) and content_plain.",
    },
  ],
  pagination: "None.",
  postingDate: {
    field: "first_published_at",
    trusted: true,
    note: "first_published_at, else created_at.",
  },
  updatedField: "updated_at",
  incremental: {
    serverSideDateFilter: false,
    strategy: "Full feed every run",
    steps: [
      "Read the whole board; every id is observed.",
      "Unseen ids older than 2 days are not admitted; others are stored when their title matches an import-enabled role.",
      "Tracked jobs are rewritten only when their content hash changes.",
    ],
  },
  fields: [
    { source: "id", target: "external_job_id" },
    { source: "requisition_id", target: "requisition_id" },
    { source: "title", target: "title" },
    { source: "location.name", target: "location_raw" },
    { source: "location_type", target: "workplace_type_raw" },
    { source: "employment_type", target: "employment_type_raw" },
    {
      source: "departments[].name / offices[].name",
      target: "source_departments / source_offices",
    },
    { source: "content", target: "description_html / description_text" },
    { source: "absolute_url", target: "source_job_url and apply_url" },
    { source: "first_published_at", target: "source_published_at" },
    { source: "updated_at", target: "source_updated_at" },
  ],
  limits: ["No salary."],
  officialDocs: null,
};

const jsonApi: Omit<ExtractionMethod, "recipe"> = {
  provider: "json_api",
  label: "JSON API (custom)",
  status: "documented",
  kind: "employer_api",
  summary:
    "For any careers page that loads its jobs from an open JSON API (no login or key). Nothing is written per company: each board saves the list URL, how it pages and which field holds what.",
  setup: {
    accepts: [
      "A careers page with a known preset (for example a Capgemini country job search page). The settings are filled in for you.",
      "Manual setup: the jobs list URL (find it in the browser's network tab on the careers page), the paging, the path to the jobs array and the field map.",
    ],
    identifier:
      "Board name you choose: 1–64 lowercase letters, numbers or hyphens, for example capgemini-in-en.",
    examples: [
      {
        input:
          "https://www.capgemini.com/in-en/careers/join-capgemini/job-search/?page=1&size=11&country_code=in-en",
        identifier: "capgemini-in-en",
      },
    ],
  },
  endpoints: [
    {
      name: "Jobs list",
      method: "GET",
      url: "{list_url} plus the paging parameters",
      note: "The only request on a normal run. Details must be in the list itself.",
    },
    {
      name: "Job page (optional)",
      method: "GET",
      url: "A job's own page, only on the job page hosts you list",
      note: "Read for a structured posting date (JobPosting JSON-LD) when the list has none.",
    },
  ],
  pagination:
    "None, page number (page parameter, optional size parameter, first page 0 or 1) or offset (offset parameter, optional size parameter). Stops on a short page, when the reported total is reached, or at the page limit (at most 50). A list cut off by the limit is reported as partial.",
  postingDate: {
    field: "posted_at (the path you map)",
    trusted: true,
    note: "Whatever the mapped posted_at path holds (ISO date or date-time). With no posted_at path the date is unknown and newness comes from the job id.",
  },
  updatedField: "updated_at (the path you map)",
  incremental: {
    serverSideDateFilter: false,
    strategy: "Full list every run",
    steps: [
      "Read the list every run (all pages); every job id is observed.",
      "Details come from the list itself, so there are no per-job requests.",
      "New = an id not seen before on this board. Unseen ids older than the posting window are not admitted; undated ones are.",
      "Tracked jobs are rewritten only when their content hash changes.",
    ],
  },
  fields: [
    {
      source: "fields.id",
      target: "external_job_id",
      note: "Text or whole number, up to 200 characters.",
    },
    { source: "fields.title", target: "title" },
    { source: "fields.location", target: "location_raw" },
    {
      source: "fields.description_html or description_text",
      target: "description_html / description_text",
      note: "Treated as untrusted and sanitized.",
    },
    {
      source: "fields.url / fields.apply_url",
      target: "source_job_url / apply_url",
      note: "Each falls back to the other.",
    },
    { source: "fields.posted_at", target: "source_published_at" },
    { source: "fields.updated_at", target: "source_updated_at" },
    { source: "fields.employment_type", target: "employment_type_raw" },
    { source: "fields.department", target: "source_departments" },
  ],
  limits: [
    "Paths are plain dot paths only (data, location.city, locations.0.name). No expressions; __proto__, constructor and prototype are refused.",
    "Up to 5 skip rules (present, equals, not equals).",
    "Safety: https only, no login, port or IP address. The host name must resolve only to public addresses, and the request goes to the checked address. Redirects are not followed. The usual time and size limits apply.",
    "No salary or workplace mapping yet.",
  ],
  officialDocs: null,
};

const successfactorsSite: Omit<ExtractionMethod, "recipe"> = {
  provider: "successfactors_site",
  label: "SAP Career Site (by domain)",
  status: "documented",
  kind: "employer_api",
  summary:
    "Any employer whose careers site runs on SAP SuccessFactors Career Site Builder. Needs only the careers domain. Keeps jobs in India only.",
  setup: {
    accepts: ["The careers domain, or any page address on it"],
    identifier: "The careers domain",
    examples: [
      { input: "careers.ey.com", identifier: "careers.ey.com" },
      {
        input: "https://jobs.standardchartered.com/search/",
        identifier: "jobs.standardchartered.com",
      },
    ],
  },
  endpoints: [
    {
      name: "Sitemap",
      method: "GET",
      url: "https://{domain}/sitemap.xml",
      note: "Tried first. An index file is followed, English first.",
    },
    {
      name: "RSS feed",
      method: "GET",
      url: "https://{domain}/services/rss/job/?locale=en_US&keywords=",
      note: "Second. Skipped when robots.txt closes /services/.",
    },
    {
      name: "Search page",
      method: "GET",
      url: "https://{domain}/search/?q=&locationsearch=India&startrow={n}",
      note: "Third. 25 jobs per page.",
    },
    {
      name: "JSON search",
      method: "POST",
      url: "https://{domain}/services/recruiting/v1/jobs",
      note: "Fourth, newer sites. Skipped when robots.txt closes /services/.",
    },
    {
      name: "Job page",
      method: "GET",
      url: "The job's own link, on the careers domain only",
      note: "Title, place, posting date and description.",
    },
  ],
  pagination: "None for the sitemap and the feed; the searches are paged.",
  postingDate: {
    field: "datePosted or the Posting Start Date line",
    trusted: true,
    note: "HCLTech-style pages show no date; then first_seen_at is the discovery date.",
  },
  updatedField: null,
  incremental: {
    serverSideDateFilter: false,
    strategy: "Read each new job's page once",
    steps: [
      "Read the sitemap and note every job that is still listed.",
      "Skip jobs whose link starts with a known city outside India.",
      "Read the page of new jobs that match a role, newest first, one request a second.",
      "Remember what each page said, so other countries' jobs are not read again.",
    ],
  },
  fields: [
    { source: "Number in the job link", target: "external_job_id" },
    { source: "Job page title, else the link's words", target: "title" },
    { source: "Address tags or the location line", target: "location_raw" },
    {
      source: "Job page description",
      target: "description_html / description_text",
    },
    { source: "Job link", target: "source_job_url / apply_url" },
  ],
  limits: [
    "About 100 requests per run. Newer sites redirect every job link, so each job costs two.",
    "The sitemap's lastmod is used only when it differs between jobs; many sites stamp every job with one date.",
    "The five employers on the older SAP SuccessFactors type stay there.",
  ],
  officialDocs: null,
};

const documented: Partial<
  Record<Provider, Omit<ExtractionMethod, "recipe"> & { recipe?: RunRecipe }>
> = {
  greenhouse,
  ashby,
  workable,
  smartrecruiters,
  workday,
  rippling,
  gem,
  json_api: jsonApi,
  successfactors_site: successfactorsSite,
};

function adapterOnly(provider: Provider): ExtractionMethod {
  const adapter = providers[provider];
  return {
    provider,
    label: adapter.label,
    status: "adapter_only",
    kind:
      provider === "oracle" || provider === "successfactors"
        ? "employer_api"
        : "public_ats_api",
    summary: "An adapter exists. The method sheet has not been written yet.",
    setup: {
      accepts: ["Hosted board URL or board identifier"],
      identifier: "See the adapter",
      examples: [],
    },
    endpoints: [],
    pagination: adapter.capabilities.pagination
      ? "Paginated"
      : "Single response",
    postingDate: {
      field: null,
      trusted: adapter.capabilities.publication_timestamp,
      note: adapter.capabilities.publication_timestamp
        ? "The provider exposes a publication timestamp."
        : "No verified posting timestamp.",
    },
    updatedField: null,
    incremental: {
      serverSideDateFilter: false,
      strategy: "Full feed every run",
      steps: ["Not yet incremental. The whole feed is read on every run."],
    },
    fields: [],
    limits: [],
    officialDocs: null,
    recipe: runRecipes[provider],
  };
}

const htmlPageMethod: ExtractionMethod = {
  provider: "html_page",
  label: "HTML page (custom)",
  status: "documented",
  kind: "employer_api",
  summary:
    "For careers pages that list jobs in their HTML and have no open API. Reads schema.org JobPosting data when the page has it, else the CSS selectors you set. Nothing is written per company.",
  setup: {
    accepts: [
      "The careers page URL. Detect fills in the settings when the page has JobPosting data, or points you to the ATS method when it links to a supported ATS board.",
      "Manual setup: the job item, title and link selectors, how the list pages, and where the job ID comes from.",
    ],
    identifier:
      "Board name you choose: 1–64 lowercase letters, numbers or hyphens, for example acme-careers.",
    examples: [],
  },
  endpoints: [
    {
      name: "Jobs page",
      method: "GET",
      url: "{list_url} plus the paging parameters, or the next-page link",
      note: "Plain HTML. robots.txt is read once per host per run and obeyed.",
    },
    {
      name: "Job page (optional)",
      method: "GET",
      url: "Each job's own page on the employer's site",
      note: "Only for unseen, role-matching, non-stale jobs, when job pages are switched on.",
    },
  ],
  pagination:
    "None, page number, offset or a next-page link selector. At most 20 pages. Stops on a page with no jobs or no next link.",
  postingDate: {
    field: "JobPosting datePosted, or the date selector",
    trusted: true,
    note: "Date formats: ISO, relative (today, yesterday, 2 days ago, 30+ days ago), dd/mm/yyyy, mm/dd/yyyy, d mmm yyyy. With no date, first_seen_at is the discovery date.",
  },
  updatedField: null,
  incremental: {
    serverSideDateFilter: false,
    strategy:
      "Newest-first early stop when sort is newest_first, else full list",
    steps: runRecipes.html_page.last24h ? [runRecipes.html_page.last24h] : [],
  },
  fields: [
    { source: "JobPosting.title or the title selector", target: "title" },
    {
      source: "JobPosting.url or the link selector",
      target: "source_job_url / apply_url",
      note: "Only links on the employer's site or a known ATS host are kept.",
    },
    {
      source: "JobPosting.jobLocation or the location selector",
      target: "location_raw",
    },
    {
      source: "JobPosting.datePosted or the date selector",
      target: "source_published_at",
    },
    {
      source: "JobPosting.description or the description selector",
      target: "description_html / description_text",
      note: "Sanitized like every other adapter.",
    },
    { source: "JobPosting.employmentType", target: "employment_type_raw" },
    { source: "JobPosting.baseSalary", target: "salary_raw" },
  ],
  limits: [
    "No headless browser: pages that build their job list with JavaScript and have no JobPosting data can't be read; use JSON API (custom) with the page's own API instead.",
    "Safety: https only, public host names that resolve only to public addresses, connections pinned to the checked address, at most 3 same-site redirects (each checked again), robots.txt obeyed, the usual time and size limits.",
    "Selectors: tags, #id, .class, [attribute] forms, descendant and child (>) combinators, comma lists.",
  ],
  officialDocs: null,
  recipe: runRecipes.html_page,
};
documented.html_page = htmlPageMethod;

export const extractionMethods: Record<Provider, ExtractionMethod> =
  Object.fromEntries(
    (Object.keys(providers) as Provider[]).map((provider) => [
      provider,
      documented[provider]
        ? { ...documented[provider], recipe: runRecipes[provider] }
        : adapterOnly(provider),
    ]),
  ) as Record<Provider, ExtractionMethod>;
