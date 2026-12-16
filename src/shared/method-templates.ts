import { providers, type ApiRegion, type Provider } from "./ats.ts";

// "Add companies" in Fetch Methods: the admin picks a method, then adds one
// company by hand or uploads that method's Excel template. Each method has its
// own template (its board column and, where the ATS has regions, a region
// column) and a sample file whose rows were checked live.

export type MethodColumnKey =
  | "company_name"
  | "website_url"
  | "board"
  | "region"
  | "careers_url"
  | "industry"
  | "headquarters_country"
  | "internal_notes";

export type MethodColumn = {
  key: MethodColumnKey;
  header: string;
  required: boolean;
  help: string;
  example: string;
};

export type MethodSample = {
  company_name: string;
  website_url: string;
  board: string;
  region?: ApiRegion;
  industry?: string;
  headquarters_country?: string;
};

export type MethodTemplate = {
  provider: Provider;
  label: string;
  /** What the admin pastes into the board column. */
  boardLabel: string;
  boardHelp: string;
  boardPlaceholder: string;
  regionHelp?: string;
  samples: MethodSample[];
  /** When and how the sample rows were last checked live. */
  sampleNote: string;
};

const checked14Dec =
  "Rows taken from the 100 remote companies plan. Each board answered with open jobs when checked live on 14 December 2026.";

export const methodTemplates: Partial<Record<Provider, MethodTemplate>> = {
  greenhouse: {
    provider: "greenhouse",
    label: "Greenhouse",
    boardLabel: "Greenhouse board link or token",
    boardHelp:
      "Paste the board link (https://job-boards.greenhouse.io/airbnb, an embed link with ?for=airbnb, or an EU link on job-boards.eu.greenhouse.io) or just the token (airbnb).",
    boardPlaceholder: "https://job-boards.greenhouse.io/airbnb",
    regionHelp:
      "global for most companies, eu for boards on job-boards.eu.greenhouse.io. Leave empty when you paste a link: the link decides.",
    samples: [
      {
        company_name: "Airbnb",
        website_url: "https://www.airbnb.com",
        board: "https://job-boards.greenhouse.io/airbnb",
        industry: "Travel",
        headquarters_country: "United States",
      },
      {
        company_name: "HubSpot",
        website_url: "https://www.hubspot.com",
        board: "hubspotjobs",
        region: "global",
        industry: "Software",
        headquarters_country: "United States",
      },
      {
        company_name: "Binance",
        website_url: "https://www.binance.com",
        board: "https://job-boards.eu.greenhouse.io/binance",
        region: "eu",
        industry: "Crypto",
      },
      {
        company_name: "Vercel",
        website_url: "https://vercel.com",
        board: "https://boards.greenhouse.io/embed/job_board?for=vercel",
        industry: "Software",
        headquarters_country: "United States",
      },
    ],
    sampleNote: checked14Dec,
  },
  lever: {
    provider: "lever",
    label: "Lever",
    boardLabel: "Lever board link or site name",
    boardHelp:
      "Paste the board link (https://jobs.lever.co/anchorage, or jobs.eu.lever.co for EU) or just the site name (anchorage).",
    boardPlaceholder: "https://jobs.lever.co/anchorage",
    regionHelp:
      "global for jobs.lever.co, eu for jobs.eu.lever.co. Leave empty when you paste a link.",
    samples: [
      {
        company_name: "Anchorage Digital",
        website_url: "https://www.anchorage.com",
        board: "https://jobs.lever.co/anchorage",
        industry: "Crypto",
        headquarters_country: "United States",
      },
      {
        company_name: "Included Health",
        website_url: "https://includedhealth.com",
        board: "includedhealth",
        region: "global",
        industry: "Healthcare",
        headquarters_country: "United States",
      },
    ],
    sampleNote: checked14Dec,
  },
  ashby: {
    provider: "ashby",
    label: "Ashby",
    boardLabel: "Ashby board link or name",
    boardHelp:
      "Paste the board link (https://jobs.ashbyhq.com/linear) or just the board name (linear). Names can contain spaces, for example Superhuman Platform Inc.",
    boardPlaceholder: "https://jobs.ashbyhq.com/linear",
    samples: [
      {
        company_name: "Linear",
        website_url: "https://linear.app",
        board: "https://jobs.ashbyhq.com/linear",
        industry: "Software",
      },
      {
        company_name: "PostHog",
        website_url: "https://posthog.com",
        board: "posthog",
        industry: "Software",
      },
      {
        company_name: "Supabase",
        website_url: "https://supabase.com",
        board: "https://jobs.ashbyhq.com/supabase",
        industry: "Software",
      },
    ],
    sampleNote: checked14Dec,
  },
  workable: {
    provider: "workable",
    label: "Workable",
    boardLabel: "Workable board link or account",
    boardHelp:
      "Paste the board link (https://apply.workable.com/huggingface) or just the account name (huggingface).",
    boardPlaceholder: "https://apply.workable.com/huggingface",
    samples: [
      {
        company_name: "Hugging Face",
        website_url: "https://huggingface.co",
        board: "https://apply.workable.com/huggingface",
        industry: "Artificial intelligence",
      },
    ],
    sampleNote: checked14Dec,
  },
  smartrecruiters: {
    provider: "smartrecruiters",
    label: "SmartRecruiters",
    boardLabel: "SmartRecruiters board link or company ID",
    boardHelp:
      "Paste the board link (https://jobs.smartrecruiters.com/Nagarro1 or careers.smartrecruiters.com/Nagarro1) or just the company ID (Nagarro1). The ID is case sensitive.",
    boardPlaceholder: "https://jobs.smartrecruiters.com/Nagarro1",
    samples: [
      {
        company_name: "Nagarro",
        website_url: "https://www.nagarro.com",
        board: "https://jobs.smartrecruiters.com/Nagarro1",
        industry: "IT services",
        headquarters_country: "Germany",
      },
    ],
    sampleNote: checked14Dec,
  },
  workday: {
    provider: "workday",
    label: "Workday",
    boardLabel: "Workday career site link or ID",
    boardHelp:
      "Paste the career site link (https://redhat.wd5.myworkdayjobs.com/jobs) or the ID host.wdN/tenant/site (redhat.wd5/redhat/jobs). If a link fails the test, the tenant differs from the host: copy it from the site's /wday/cxs/ request and enter the ID.",
    boardPlaceholder: "https://redhat.wd5.myworkdayjobs.com/jobs",
    samples: [
      {
        company_name: "Red Hat",
        website_url: "https://www.redhat.com",
        board: "https://redhat.wd5.myworkdayjobs.com/jobs",
        industry: "Software",
        headquarters_country: "United States",
      },
      {
        company_name: "CrowdStrike",
        website_url: "https://www.crowdstrike.com",
        board: "crowdstrike.wd5/crowdstrike/crowdstrikecareers",
        industry: "Cybersecurity",
        headquarters_country: "United States",
      },
      {
        company_name: "Chegg",
        website_url: "https://www.chegg.com",
        board: "osv-chegg.wd5/osv_chegg/Chegg",
        industry: "Education",
        headquarters_country: "United States",
      },
      {
        company_name: "Zillow",
        website_url: "https://www.zillow.com",
        board: "https://zillow.wd5.myworkdayjobs.com/Zillow_Group_External",
        industry: "Real estate",
        headquarters_country: "United States",
      },
    ],
    sampleNote: checked14Dec,
  },
  rippling: {
    provider: "rippling",
    label: "Rippling",
    boardLabel: "Rippling board link or name",
    boardHelp:
      "Paste the board link (https://ats.rippling.com/joinroot/jobs) or just the board name (joinroot).",
    boardPlaceholder: "https://ats.rippling.com/joinroot/jobs",
    samples: [
      {
        company_name: "Root Insurance",
        website_url: "https://www.joinroot.com",
        board: "https://ats.rippling.com/joinroot/jobs",
        industry: "Insurance",
        headquarters_country: "United States",
      },
    ],
    sampleNote: checked14Dec,
  },
  gem: {
    provider: "gem",
    label: "Gem",
    boardLabel: "Gem board link or name",
    boardHelp:
      "Paste the board link (https://jobs.gem.com/promptql) or just the board name (promptql).",
    boardPlaceholder: "https://jobs.gem.com/promptql",
    samples: [
      {
        company_name: "Hasura (PromptQL)",
        website_url: "https://hasura.io",
        board: "https://jobs.gem.com/promptql",
        industry: "Software",
      },
    ],
    sampleNote: checked14Dec,
  },
  bamboohr: {
    provider: "bamboohr",
    label: "BambooHR",
    boardLabel: "BambooHR careers link or subdomain",
    boardHelp:
      "Paste the careers link (https://bitso.bamboohr.com/careers) or just the subdomain (bitso).",
    boardPlaceholder: "https://bitso.bamboohr.com/careers",
    samples: [
      {
        company_name: "Bitso",
        website_url: "https://bitso.com",
        board: "https://bitso.bamboohr.com/careers",
        industry: "Crypto",
        headquarters_country: "Mexico",
      },
    ],
    sampleNote: checked14Dec,
  },
};

export const methodTemplateProviders = Object.keys(
  methodTemplates,
) as Provider[];

export function methodTemplate(provider: string): MethodTemplate | null {
  return Object.hasOwn(methodTemplates, provider)
    ? (methodTemplates[provider as Provider] ?? null)
    : null;
}

export function methodRegions(provider: Provider) {
  return providers[provider].regions;
}

/** Columns of a method's template, in sheet order. */
export function methodColumns(template: MethodTemplate): MethodColumn[] {
  const regions = methodRegions(template.provider);
  return [
    {
      key: "company_name",
      header: "Company name",
      required: true,
      help: "The company's public name, for example Airbnb.",
      example: template.samples[0]?.company_name ?? "",
    },
    {
      key: "website_url",
      header: "Company website",
      required: true,
      help: "The company's main website. Companies are matched by this domain, so an existing company gets the new board instead of a copy.",
      example: template.samples[0]?.website_url ?? "",
    },
    {
      key: "board",
      header: template.boardLabel,
      required: true,
      help: template.boardHelp,
      example: template.samples[0]?.board ?? "",
    },
    ...(regions.length > 1
      ? [
          {
            key: "region" as const,
            header: "Region",
            required: false,
            help:
              (template.regionHelp ?? "") +
              " Allowed: " +
              regions.join(", ") +
              ".",
            example: "global",
          },
        ]
      : []),
    {
      key: "careers_url",
      header: "Careers page (optional)",
      required: false,
      help: "The company's own careers page, if it has one. Shown to admins only.",
      example: "",
    },
    {
      key: "industry",
      header: "Industry (optional)",
      required: false,
      help: "For example Software, Fintech, Healthcare.",
      example: template.samples[0]?.industry ?? "",
    },
    {
      key: "headquarters_country",
      header: "Headquarters country (optional)",
      required: false,
      help: "For example United States.",
      example: template.samples[0]?.headquarters_country ?? "",
    },
    {
      key: "internal_notes",
      header: "Notes (optional)",
      required: false,
      help: "Anything for other admins. Never shown to job seekers.",
      example: "",
    },
  ];
}

export function headerKey(header: string) {
  return header
    .toLowerCase()
    .replace(/\(optional\)/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Maps a header to its column. Accepts the template header and the plain field name. */
export function matchColumn(
  template: MethodTemplate,
  header: string,
): MethodColumnKey | null {
  const key = headerKey(header);
  for (const column of methodColumns(template))
    if (
      headerKey(column.header) === key ||
      column.key.replaceAll("_", " ") === key
    )
      return column.key;
  const aliases: Record<string, MethodColumnKey> = {
    company: "company_name",
    name: "company_name",
    website: "website_url",
    "website url": "website_url",
    "board link": "board",
    "board url": "board",
    board: "board",
    "board id": "board",
    "board token": "board",
    "ats board url": "board",
    "ats board identifier": "board",
    "ats region": "region",
    careers: "careers_url",
    "careers url": "careers_url",
    country: "headquarters_country",
    notes: "internal_notes",
  };
  return aliases[key] ?? null;
}

/** One row to add, as the admin typed it. */
export type MethodRowInput = Partial<Record<MethodColumnKey, string>>;

export type MethodRowCheck = {
  row_number: number;
  /** ready: valid and the live test found the board. existing: already set up. failed: see problem. */
  status: "ready" | "existing" | "failed";
  input: MethodRowInput;
  company_name: string;
  website_domain: string | null;
  board_identifier: string | null;
  api_region: ApiRegion | null;
  board_url: string | null;
  board_key: string | null;
  company: { id: string; name: string; status: string } | null;
  job_count: number | null;
  response_time_ms: number | null;
  /** Which part failed: the row's data, the live test, or a clash with saved data. */
  stage: "data" | "test" | "saved" | null;
  problem: string | null;
  notes: string[];
  verification_receipt: string | null;
};

export type MethodRowResult = {
  row_number: number;
  status: "added" | "existing" | "failed";
  company_id: string | null;
  company_name: string;
  board_id: string | null;
  company_created: boolean;
  problem: string | null;
};

export const methodUploadLimits = {
  maxRows: 500,
  checkBatch: 10,
  addBatch: 10,
  maxBytes: 2 * 1024 * 1024,
};
