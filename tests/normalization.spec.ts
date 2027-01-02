import { test, expect } from "@playwright/test";
import { Normalizer, publicBatch } from "../server/normalization/engine";
import { initialSnapshot } from "../server/normalization/seeds";
import {
  RuleEngine,
  restrictedRegex,
  validateRule,
} from "../server/normalization/rules";
import {
  normalizeSalary,
  validateTimestamp,
  validateUrl,
} from "../server/normalization/values";
import { sanitizeDescription } from "../server/normalization/description";
import { temporaryExtractions } from "../server/normalization/temporary";
import { playgroundInput } from "../server/normalization/service";
import { extractJobs } from "../server/ats/extraction/engine";
const source = {
  company_id: "company",
  board_id: "board",
  source_provider: "greenhouse",
  external_job_id: "123",
  title: "Software Engineer",
  apply_url: "https://example.com/apply?ref=official",
  extracted_at: "2026-11-30T00:00:00Z",
};
const fixed = { now: "2026-11-30T01:00:00Z" };

test("titles, role taxonomy and seniority use specific deterministic rules without ambiguous shortcuts", () => {
  const normalizer = new Normalizer(initialSnapshot());
  for (const [original, title, role, seniority] of [
    [" Sr.  UX Designer ", "Senior UX Designer", "UX Designer", "senior"],
    [
      "Jr. Software Engineer",
      "Junior Software Engineer",
      "Software Engineer",
      "junior",
    ],
    [
      "Front End Developer",
      "Frontend Developer",
      "Frontend Developer",
      "unknown",
    ],
    ["Back-End Engineer", "Backend Engineer", "Backend Developer", "unknown"],
    ["UI / UX Designer", "UI/UX Designer", "UI/UX Designer", "unknown"],
    [
      "Product Designer II",
      "Product Designer II",
      "Product Designer",
      "unknown",
    ],
    [
      "Product Marketing Manager",
      "Product Marketing Manager",
      "Product Marketing Manager",
      "unknown",
    ],
    ["Sales Engineer", "Sales Engineer", "Sales Engineer", "unknown"],
    [
      "Engineering Manager",
      "Engineering Manager",
      "Engineering Manager",
      "manager",
    ],
    ["Design Engineer", "Design Engineer", null, "unknown"],
    [
      "Software Engineering Intern",
      "Software Engineering Intern",
      "Software Engineer",
      "internship",
    ],
    [
      "Talent Acquisition Partner",
      "Talent Acquisition Partner",
      "Talent Acquisition Specialist",
      "unknown",
    ],
    ["Registered Nurse", "Registered Nurse", "Registered Nurse", "unknown"],
  ]) {
    const job = normalizer.normalizeJob({ ...source, title: original! }, fixed);
    expect(job.title_original).toBe(original);
    expect(job.title_normalized).toBe(title);
    expect(job.normalized_role).toBe(role);
    expect(job.seniority_level).toBe(seniority);
  }
  expect(
    normalizer.normalizeJob(
      { ...source, title: "Ｓｅｎｉｏｒ Software Engineer &amp; Tools" },
      fixed,
    ).title_normalized,
  ).toBe("Senior Software Engineer & Tools");
  for (const [title, level] of [
    ["Staff Engineer", "staff"],
    ["Principal Engineer", "principal"],
    ["Director of Engineering", "director"],
    ["VP of Product", "executive"],
    ["Account Manager", "unknown"],
    ["Product Manager", "unknown"],
  ])
    expect(
      normalizer.normalizeJob({ ...source, title }, fixed).seniority_level,
    ).toBe(level);
  expect(
    normalizer.normalizeJob(
      {
        ...source,
        title: "Mystery specialist",
        source_departments: [{ name: "Engineering" }],
      },
      fixed,
    ).normalization_status,
  ).toBe("needs_review");
});
test("rule priorities, conflicts, disabled rules, snapshots and restricted regex remain deterministic", () => {
  const snapshot = initialSnapshot();
  const rule = {
    ...snapshot.rules.find((rule) => rule.category === "role")!,
    id: "custom",
    input_pattern: "Mystery specialist",
    normalized_output: { value: "ux-designer" },
    priority: 900,
  };
  snapshot.rules.push(rule);
  const first = new Normalizer(snapshot);
  snapshot.rules.push({
    ...rule,
    id: "conflict",
    normalized_output: { value: "product-manager" },
  });
  const conflicted = new Normalizer(snapshot).normalizeJob(
    { ...source, title: "Mystery specialist" },
    fixed,
  );
  expect(conflicted.normalized_role).toBeNull();
  expect(conflicted.normalization_warnings.join(" ")).toContain(
    "Conflicting role",
  );
  expect(
    first.normalizeJob({ ...source, title: "Mystery specialist" }, fixed)
      .normalized_role,
  ).toBe("UX Designer");
  snapshot.rules.at(-1)!.is_enabled = false;
  expect(
    new Normalizer(snapshot).normalizeJob(
      { ...source, title: "Mystery specialist" },
      fixed,
    ).normalized_role,
  ).toBe("UX Designer");
  const engine = new RuleEngine({
    ...initialSnapshot(),
    rules: [
      { ...rule, match_type: "regex", input_pattern: "^mystery [a-z]+$" },
    ],
  });
  expect(engine.matches("role", "Mystery specialist")).toHaveLength(1);
  const aliasRule = {
    ...rule,
    id: "regex-alias",
    category: "title_alias" as const,
    match_type: "regex" as const,
    input_pattern: "^experienced",
    normalized_output: { value: "Senior" },
  };
  expect(
    new Normalizer({
      ...initialSnapshot(),
      rules: [...initialSnapshot().rules, aliasRule],
    }).normalizeJob({ ...source, title: "Experienced UX Designer" }, fixed)
      .title_normalized,
  ).toBe("Senior UX Designer");
  for (const pattern of ["(a+)+$", "(?=danger)", "(a)\\1", "a{9999}"])
    expect(() => restrictedRegex(pattern)).toThrow();
  expect(() =>
    validateRule({ ...rule, input_pattern: "engineer" }, initialSnapshot()),
  ).toThrow();
  const input = {
    ...source,
    title: "Sr. UX Designer",
    location_raw: "London, UK",
  };
  expect(first.normalizeJobs([input, input], fixed).jobs[0]).toEqual(
    first.normalizeJobs([input, input], fixed).jobs[1],
  );
});
test("local geographic dictionaries preserve ambiguity, multiple job locations and distinct remote eligibility", () => {
  const n = new Normalizer(initialSnapshot());
  const ambiguousState = n.normalizeJob(
    { ...source, location_raw: "Boston, MA" },
    fixed,
  );
  // 29 Dec 2026: "City, ST" is a US state (MA is Massachusetts, not Morocco),
  // and a known country is enough to publish.
  expect(ambiguousState.locations[0]).toMatchObject({
    state_or_region: "Massachusetts",
    country_code: "US",
    normalization_status: "normalized",
  });

  for (const [raw, city, code] of [
    ["Bangalore, IN", "Bengaluru", "IN"],
    ["Bombay, India", "Mumbai", "IN"],
    ["NYC, USA", "New York City", "US"],
    ["London, UK", "London", "GB"],
    ["San Francisco, CA", "San Francisco", "US"],
    ["Germany", null, "DE"],
  ]) {
    const location = n.normalizeJob({ ...source, location_raw: raw! }, fixed)
      .locations[0];
    expect(location.city).toBe(city);
    expect(location.country_code).toBe(code);
  }
  expect(
    n.normalizeJob({ ...source, location_raw: "Springfield" }, fixed)
      .locations[0].normalization_status,
  ).toBe("needs_review");
  expect(
    n.normalizeJob({ ...source, location_raw: "XK" }, fixed).locations[0]
      .country_code,
  ).toBeNull();
  expect(
    n.normalizeJob({ ...source, location_raw: "Bangalore, US" }, fixed)
      .locations[0],
  ).toMatchObject({ city: null, country_code: "US" });
  const multiple = n.normalizeJob(
    {
      ...source,
      location_raw: "Bengaluru, India; Hyderabad, India; Pune, India",
      locations_raw: ["Bangalore, IN"],
    },
    fixed,
  );
  expect(multiple.locations).toHaveLength(3);
  expect(
    n.normalizeJob({ ...source, location_raw: "London, UK" }, fixed)
      .workplace_type,
  ).toBe("unknown");
  for (const [raw, workplace, eligibility, codes] of [
    ["Remote — Worldwide", "remote", "worldwide", []],
    ["Remote — India only", "remote", "country_restricted", ["IN"]],
    ["Remote — US only", "remote", "country_restricted", ["US"]],
    ["Remote — Europe", "remote", "region_restricted", []],
    ["Remote — London area only", "remote", "location_restricted", []],
    ["Remote", "remote", "unknown", []],
    ["Hybrid — London, UK", "hybrid", "unknown", []],
  ] as const) {
    const job = n.normalizeJob({ ...source, location_raw: raw }, fixed);
    expect(job.workplace_type).toBe(workplace);
    expect(job.remote_eligibility).toBe(eligibility);
    expect(job.remote_eligible_countries).toEqual(codes);
  }
});
test("workplace negation and independent employment, contract and department fields do not fabricate values", () => {
  const n = new Normalizer(initialSnapshot());
  for (const description of [
    "Remote collaboration experience required.",
    "Experience managing remote teams.",
    "Remote work is not permitted.",
    "This position is not remote.",
  ])
    expect(
      n.normalizeJob(
        { ...source, description_html: "<p>" + description + "</p>" },
        fixed,
      ).workplace_type,
    ).toBe("unknown");
  expect(
    n.normalizeJob(
      {
        ...source,
        workplace_type_raw: "Remote",
        description_html: "This position is hybrid.",
      },
      fixed,
    ).workplace_type,
  ).toBe("unknown");
  const full = n.normalizeJob(
    {
      ...source,
      employment_type_raw: "Full-time fixed-term",
      source_departments: [{ name: "Eng" }, { name: "People Ops" }],
    },
    fixed,
  );
  for (const removed of [
    "teams_normalized",
    "contract_type",
    "working_hours_type",
    "source_internal_job_id",
  ])
    expect(full).not.toHaveProperty(removed);
  expect(full).toMatchObject({
    employment_type: "full_time",
    departments_original: ["Eng", "People Ops"],
    departments_normalized: ["Engineering", "Human Resources"],
  });
  expect(
    n.normalizeJob({ ...source, employment_type_raw: "FullTime" }, fixed)
      .employment_type,
  ).toBe("full_time");
  expect(
    n.normalizeJob(
      { ...source, employment_type_raw: "Full time or part time" },
      fixed,
    ).employment_type,
  ).toBe("unknown");
});
test("description HTML uses a parser allowlist and salary, dates, URLs and quality retain source meanings", () => {
  const html =
    '&lt;h2&gt;Requirements&lt;/h2&gt;<p onclick="evil()">Readable &amp; exact.</p><ul><li>One</li></ul><table><tr><td>Cell</td></tr></table><script>evil()</script><iframe src="https://evil.test"></iframe><img src=x onerror=evil()><a href="javascript:evil()">unsafe</a>';
  const description = sanitizeDescription(html);
  expect(description.html).toContain("<h2>Requirements</h2>");
  expect(description.html).toContain("<ul><li>One</li></ul>");
  expect(description.html).toContain("<table>");
  expect(description.html).not.toMatch(
    /onclick|script|iframe|onerror|javascript|<img/,
  );
  expect(description.text).toContain("Readable & exact.");
  for (const [raw, min, max, currency, period] of [
    ["USD 100,000–130,000 per year", 100000, 130000, "USD", "annual"],
    ["GBP 50,000 annually", 50000, 50000, "GBP", "annual"],
    ["INR 15–20 LPA", 1500000, 2000000, "INR", "annual"],
  ])
    expect(
      normalizeSalary({ ...source, salary_raw: String(raw) }),
    ).toMatchObject({ min, max, currency, period });
  for (const raw of [
    null,
    "$100k",
    "Bonus USD 100,000",
    "USD 130000–100000 annual",
  ])
    expect(normalizeSalary({ ...source, salary_raw: raw }).min).toBeNull();
  const ranges = normalizeSalary({
    ...source,
    salary_ranges_raw: [
      { min: 1, max: 2, currency: "USD", period: "annual", location: "US" },
      { min: 3, max: 4, currency: "GBP", period: "annual", location: "UK" },
    ],
  });
  expect(ranges.ranges).toHaveLength(2);
  expect(ranges.min).toBeNull();
  expect(validateTimestamp("2026-02-30T00:00:00Z")).toBeNull();
  expect(validateTimestamp("2026-01-01T02:00:00+02:00")).toBe(
    "2026-01-01T00:00:00.000Z",
  );
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,hi",
    "https://user:password@example.com",
    "https://example.com/a b",
  ])
    expect(validateUrl(url)).toBeNull();
  expect(validateUrl("https://example.com/apply?ref=official")).toContain(
    "?ref=official",
  );
  const n = new Normalizer(initialSnapshot()),
    job = n.normalizeJob(
      {
        ...source,
        description_html: html,
        source_updated_at: "2026-01-01T00:00:00Z",
        raw_source_data: { private_marker: "must-not-leak" },
        source_metadata: [{ name: "private", value: "must-not-leak" }],
      },
      fixed,
    );
  expect(job.source_published_at).toBeNull();
  expect(job.extracted_at).toBe(new Date(source.extracted_at).toISOString());
  expect(job.raw_source_data).toEqual({ private_marker: "must-not-leak" });
  expect(job.normalization_status).not.toBe("invalid");
  expect(job.data_quality_score).toBeGreaterThanOrEqual(0);
  expect(job.data_quality_score).toBeLessThanOrEqual(100);
  expect(
    JSON.stringify(
      publicBatch(
        n.normalizeJobs(
          [
            {
              ...source,
              raw_source_data: { private_marker: "must-not-leak" },
              source_metadata: [{ name: "private", value: "must-not-leak" }],
            },
          ],
          fixed,
        ),
      ),
    ),
  ).not.toContain("must-not-leak");
  expect(n.normalizeJob({ title: "" }, fixed).normalization_status).toBe(
    "invalid",
  );
  expect(
    n.normalizeJob(
      { title: "Software Engineer" },
      { ...fixed, mode: "playground" },
    ),
  ).toMatchObject({
    validation_mode: "playground",
    normalization_status: "needs_review",
  });
});
test("extraction integration preserves partial snapshots, private temporary rows and bounded batches", async () => {
  const extracted = await extractJobs(
    {
      provider: "greenhouse",
      api_region: "global",
      board_identifier: "qa",
      id: "board",
      company_id: "company",
    },
    async () =>
      Response.json({
        jobs: [
          {
            id: 1,
            title: "Senior UX Designer",
            content: "<p>Exact original.</p>",
          },
          { id: null, title: "Invalid row" },
        ],
      }),
  );
  expect(extracted.status).toBe("partial");
  const cache = temporaryExtractions("isolated-unit-secret"),
    saved = cache.save("actor", "board", 1, extracted, 100),
    entry = cache.read(saved.normalization_preview_id, "actor");
  const result = new Normalizer(initialSnapshot()).normalizeJobs(
    entry.jobs,
    fixed,
  );
  expect(result.jobs[0].normalized_role).toBe("UX Designer");
  expect(entry.summary.snapshot_complete).toBe(false);
  expect(() =>
    cache.read(saved.normalization_preview_id, "other-actor"),
  ).toThrow();
  expect(() =>
    temporaryExtractions("other-secret").read(
      saved.normalization_preview_id,
      "actor",
    ),
  ).toThrow();
  const now = Date.now;
  try {
    Date.now = () => now() + 301000;
    expect(() => cache.read(saved.normalization_preview_id, "actor")).toThrow();
  } finally {
    Date.now = now;
  }
  expect(() =>
    new Normalizer(initialSnapshot()).normalizeJobs(
      Array.from({ length: 10001 }, () => source),
      fixed,
    ),
  ).toThrow();
  expect(() =>
    playgroundInput({ ...source, raw_source_data: { secret: "private" } }),
  ).toThrow();
  expect(() => playgroundInput({ title: "x".repeat(401) })).toThrow();
});
