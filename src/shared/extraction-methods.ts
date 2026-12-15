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
};

const greenhouse: ExtractionMethod = {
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
      "Unseen ids posted more than 30 days ago (7 days on a board's first sync) are excluded without a detail request.",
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
    { source: "internal_job_id", target: "source_internal_job_id" },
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
    "Unseen ids posted more than 30 days ago (7 days on a board's first sync) are not admitted. Undated ids are admitted.",
    "Every other unseen id is classified; it is stored only when it matches an import-enabled role.",
    "Tracked ids are re-mapped every run, but a job is only rewritten when its content hash changed.",
  ];
}

const ashby: ExtractionMethod = {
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
    { source: "team", target: "teams_raw" },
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

const workable: ExtractionMethod = {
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

const smartrecruiters: ExtractionMethod = {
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
    { source: "function.label", target: "teams_raw" },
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

const workday: ExtractionMethod = {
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
      note: "jobPostingInfo: jobDescription, startDate, timeType, location, additionalLocations, remoteType, jobReqId, externalUrl, country. Requested only for jobs the list shows as posted in the last 30 days, 4 at a time.",
    },
  ],
  pagination:
    "offset/limit in the POST body, 20 per page, at most 100 pages (Workday serves only the first 2000 results of a search).",
  postingDate: {
    field: "startDate (detail)",
    trusted: true,
    note: 'startDate is the posting date. Jobs without a detail request get a day-precision date from the list text ("Posted 3 Days Ago"); "Posted 30+ Days Ago" is stored as 31 days, so it stays outside the 30-day window.',
  },
  updatedField: null,
  incremental: {
    serverSideDateFilter: false,
    strategy: "Full list every run, details only for recent jobs",
    steps: [
      "POST the list page by page until a page has fewer than 20 jobs.",
      "Every listed job is observed by its requisition id (the text after the last '_' in externalPath), so open jobs are never closed by mistake.",
      "Jobs posted in the last 30 days get one detail request for description, date and locations; older jobs keep list fields only and are not admitted.",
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

const rippling: ExtractionMethod = {
  provider: "rippling",
  label: "Rippling",
  status: "documented",
  kind: "public_ats_api",
  summary:
    "Rippling ATS public board API. Returns title, department, locations with workplace type and the job URL, 100 per page. No posting date and no description.",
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
      url: "https://ats.rippling.com/api/v2/board/{board}/jobs?page=0&pageSize=100",
      note: "items[], page, totalPages, totalItems. The next page is requested while page + 1 < totalPages.",
    },
  ],
  pagination: "page and pageSize (100).",
  postingDate: {
    field: null,
    trusted: false,
    note: "None in the API. Newness comes from the job id (first_seen).",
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
    "No description, salary, employment type or dates. The job page carries a description in __NEXT_DATA__, not read yet.",
  ],
  officialDocs: null,
};

const gem: ExtractionMethod = {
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
      "Unseen ids older than 30 days are not admitted; others are stored when their title matches an import-enabled role.",
      "Tracked jobs are rewritten only when their content hash changes.",
    ],
  },
  fields: [
    { source: "id", target: "external_job_id" },
    { source: "internal_job_id", target: "source_internal_job_id" },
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

const documented: Partial<Record<Provider, ExtractionMethod>> = {
  greenhouse,
  ashby,
  workable,
  smartrecruiters,
  workday,
  rippling,
  gem,
};

function adapterOnly(provider: Provider): ExtractionMethod {
  const adapter = providers[provider];
  return {
    provider,
    label: adapter.label,
    status: "adapter_only",
    kind:
      provider === "oracle" ||
      provider === "capgemini" ||
      provider === "successfactors"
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
  };
}

export const extractionMethods: Record<Provider, ExtractionMethod> =
  Object.fromEntries(
    (Object.keys(providers) as Provider[]).map((provider) => [
      provider,
      documented[provider] ?? adapterOnly(provider),
    ]),
  ) as Record<Provider, ExtractionMethod>;
