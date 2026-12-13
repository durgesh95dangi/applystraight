import { testOrigin, testDatabasePort } from "./qa-env";
import {
  test,
  expect,
  type BrowserContext,
  type APIRequestContext,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { extractJobs } from "../server/ats/extraction/engine";
import { publicationWindowDecision } from "../server/jobs/admission";
import { ashbyIdentity } from "../server/ats/extraction/ashby";
import {
  providers,
  apiEndpoint,
  detectBoard,
  type Provider,
} from "../src/shared/ats";
import { Normalizer } from "../server/normalization/engine";
import { initialSnapshot as seedSnapshot } from "../server/normalization/seeds";
import { createIngestionService } from "../server/jobs/service";
import { extractionPreview } from "../server/ats/extraction/preview";
import { validateJobForStorage } from "../server/jobs/content";
import {
  leverPosting,
  ashbyPosting,
  postingId,
  currentFixturePublication,
} from "./fixtures/providers";
import { createJobRepository } from "../server/jobs/repository";
import { createIntelligenceRepository } from "../server/intelligence/repository";
import { createRunRepository } from "../server/jobs/runs";
import { createNormalizationRepository } from "../server/normalization/repository";
import type { CompanyBoard } from "../src/shared/ats";
const origin = testOrigin,
  config = {
    host: "127.0.0.1",
    port: testDatabasePort,
    user: "postgres",
    database: "postgres",
    password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
  },
  db = new Pool(config),
  runtime = new Pool({ ...config, options: "-c role=directapply_server" });
test.beforeEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterAll(async () => {
  await runtime.end();
  await db.end();
});
const source = (provider: Provider, region: "global" | "eu" = "global") => ({
  provider,
  board_identifier: "example",
  api_region: region,
  id: randomUUID(),
  company_id: randomUUID(),
});
test("Lever global/EU mapping preserves complete descriptions, categories, salary and honest dates", async () => {
  for (const region of ["global", "eu"] as const) {
    const b = source("lever", region),
      raw = leverPosting(1, "example"),
      calls: string[] = [],
      result = await extractJobs(b, async (url, init) => {
        calls.push(url);
        expect(init.redirect).toBe("manual");
        return Response.json([raw]);
      });
    expect(new URL(calls[0]).hostname).toBe(
      region === "eu" ? "api.eu.lever.co" : "api.lever.co",
    );
    expect(new URL(calls[0]).searchParams.get("limit")).toBe("50");
    expect(result).toMatchObject({
      status: "success",
      snapshot_complete: true,
      received: 1,
      extracted: 1,
      request_count: 1,
    });
    const job = result.jobs[0];
    expect(job.raw_source_data).toEqual(raw);
    expect(job.source_published_at).toBe(new Date(raw.createdAt).toISOString());
    expect(job.source_updated_at).toBeNull();
    expect(job.locations_raw).toHaveLength(2);
    expect(job.teams_raw).toEqual(["Platform"]);
    for (const content of [
      "Build reliable",
      "Responsibilities",
      "Qualifications",
      "Benefits",
      "Base salary",
    ])
      expect(job.description_text).toContain(content);
    expect(job.description_text!.match(/Build reliable/g)).toHaveLength(1);
    expect(job.salary_ranges_raw?.[0]).toMatchObject({
      min: 100000,
      max: 150000,
      currency: "GBP",
      period: "annual",
    });
    expect(job.company_id).toBe(b.company_id);
    expect(job.source_provider).toBe("lever");
    expect(
      JSON.stringify(extractionPreview(result, "Example", "Main")),
    ).not.toContain("private_marker");
  }
});
test("Lever pagination retrieves terminal pages, rejects repetitions and retains records on later failures", async () => {
  const b = source("lever"),
    page = Array.from({ length: 50 }, (_, i) => leverPosting(i + 1, "example"));
  let count = 0,
    result = await extractJobs(b, async (url) => {
      count++;
      return Response.json(
        Number(new URL(url).searchParams.get("skip")) === 0
          ? page
          : [leverPosting(51, "example")],
      );
    });
  expect(result.extracted).toBe(51);
  expect(result.snapshot_complete).toBe(true);
  expect(count).toBe(2);
  result = await extractJobs(b, async () => Response.json(page));
  expect(result).toMatchObject({
    status: "partial",
    snapshot_complete: false,
    extracted: 50,
    duplicate_source_records: 50,
    request_count: 2,
  });
  result = await extractJobs(b, async (url) =>
    new URL(url).searchParams.get("skip") === "0"
      ? Response.json(page)
      : new Response(null, { status: 429, headers: { "Retry-After": "60" } }),
  );
  expect(result).toMatchObject({
    status: "partial",
    snapshot_complete: false,
    extracted: 50,
    error: { code: "PROVIDER_RATE_LIMIT" },
  });
  result = await extractJobs(b, async () => Response.json(page), {
    maxPages: 1,
  });
  expect(result.snapshot_complete).toBe(false);
  expect(result.extracted).toBe(50);
});
test("Greenhouse fetches details for recent and tracked jobs while observing every listing", async () => {
  const board = source("greenhouse");
  const recent = currentFixturePublication();
  const old = "2021-12-09T03:29:59.000Z";
  const rows = [
    { id: 1, title: "Recent", first_published: recent },
    { id: 2, title: "Tracked", first_published: old },
    { id: 3, title: "Old", first_published: old },
    { id: 4, title: "Undated" },
  ];
  const details: number[] = [];
  const result = await extractJobs(
    board,
    async (value) => {
      const url = new URL(value);
      if (url.pathname.endsWith("/jobs")) {
        expect(url.searchParams.get("content")).toBe("false");
        return Response.json({ jobs: rows, meta: { total: rows.length } });
      }
      const id = Number(url.pathname.split("/").at(-1));
      details.push(id);
      return Response.json({ ...rows[id - 1], content: "<p>Full details</p>" });
    },
    { greenhouseExistingIds: async () => new Set(["2"]) },
  );
  // Undated unseen jobs are admitted to the role check, so they need details too.
  expect(details).toEqual([1, 2, 4]);
  expect(result.observed_ids).toEqual(["1", "2", "3", "4"]);
  expect(result.snapshot_complete).toBe(true);
  expect(result.jobs.map((job) => job.description_text)).toEqual([
    "Full details",
    "Full details",
    null,
    "Full details",
  ]);
});
test("Greenhouse scheduled runs skip unchanged tracked jobs and count what was skipped", async () => {
  const board = source("greenhouse");
  const recent = currentFixturePublication();
  const old = "2021-12-09T03:29:59.000Z";
  const rows = [
    { id: 1, title: "New today", first_published: recent, updated_at: recent },
    {
      id: 2,
      title: "Tracked unchanged",
      first_published: old,
      updated_at: "2026-12-10T10:00:00Z",
    },
    {
      id: 3,
      title: "Tracked edited",
      first_published: old,
      updated_at: "2026-12-11T10:00:00Z",
    },
    { id: 4, title: "Old untracked", first_published: old },
    { id: 5, title: "Undated untracked" },
  ];
  const details: number[] = [];
  const result = await extractJobs(
    board,
    async (value) => {
      const url = new URL(value);
      if (url.pathname.endsWith("/jobs"))
        return Response.json({ jobs: rows, meta: { total: rows.length } });
      const id = Number(url.pathname.split("/").at(-1));
      details.push(id);
      return Response.json({ ...rows[id - 1], content: "<p>Full details</p>" });
    },
    {
      greenhouseExistingIds: async () => new Set(["2", "3"]),
      greenhouseKnownUpdatedAt: async () =>
        new Map([
          ["2", "2026-12-10T10:00:00.000Z"],
          ["3", "2026-12-10T10:00:00.000Z"],
        ]),
    },
  );
  expect(details).toEqual([1, 3, 5]);
  expect(result.observed_ids).toEqual(["1", "2", "3", "4", "5"]);
  expect(result.jobs.map((job) => job.external_job_id)).toEqual([
    "1",
    "3",
    "4",
    "5",
  ]);
  expect(result.snapshot_complete).toBe(true);
  expect(result.incremental).toEqual({
    strategy: "greenhouse_light_list",
    indexed_no_role_skipped: 0,
    tracked_unchanged_skipped: 1,
    tracked_refreshed: 1,
    new_in_window: 1,
    outside_window: 1,
    unknown_date: 1,
    detail_requests: 3,
  });
});
test("Greenhouse skips details for indexed titles without an enabled role and baseline back catalogue", async () => {
  const board = source("greenhouse");
  const now = Date.now();
  const days = (n: number) => new Date(now - n * 86_400_000).toISOString();
  const rows = [
    { id: 1, title: "Indexed, no role", first_published: days(1) },
    { id: 2, title: "Indexed, role added later", first_published: days(1) },
    { id: 3, title: "Baseline back catalogue", first_published: days(10) },
    { id: 4, title: "Not indexed yet", first_published: days(10) },
  ];
  const details: number[] = [];
  const result = await extractJobs(
    board,
    async (value) => {
      const url = new URL(value);
      if (url.pathname.endsWith("/jobs"))
        return Response.json({ jobs: rows, meta: { total: rows.length } });
      const id = Number(url.pathname.split("/").at(-1));
      details.push(id);
      return Response.json({ ...rows[id - 1], content: "<p>Full details</p>" });
    },
    {
      greenhouseExistingIds: async () => new Set<string>(),
      greenhouseListingContext: async () => ({
        baseline: false,
        enabledRoleIds: new Set(["designer"]),
        listings: new Map([
          ["1", { is_baseline: false, role_ids: ["accountant"] }],
          ["2", { is_baseline: false, role_ids: ["designer"] }],
          ["3", { is_baseline: true, role_ids: ["designer"] }],
        ]),
      }),
    },
  );
  expect(details).toEqual([2, 4]);
  expect(result.observed_ids).toEqual(["1", "2", "3", "4"]);
  expect(result.jobs.map((job) => job.external_job_id)).toEqual([
    "2",
    "3",
    "4",
  ]);
  expect(result.incremental).toMatchObject({
    indexed_no_role_skipped: 1,
    outside_window: 1,
    new_in_window: 2,
  });
});
test("Greenhouse embed URLs configure the named board and reject unsafe tokens", () => {
  const hit = detectBoard(
    "https://boards.greenhouse.io/embed/job_board?for=spotify",
  );
  expect(hit.status).toBe("supported");
  if (hit.status === "supported")
    expect(hit.config).toEqual({
      provider: "greenhouse",
      board_identifier: "spotify",
      api_region: "global",
    });
  for (const bad of ["../x", "a%2Fb"])
    expect(
      detectBoard("https://boards.greenhouse.io/embed/job_board?for=" + bad)
        .status,
    ).toBe("invalid");
});
test("posting date switches at 9 AM IST and uses the Indian calendar date of timestamped postings", () => {
  const cutoff = Date.parse("2027-01-01T03:30:00.000Z");
  for (const date of ["2026-12-31", "2026-12-31T23:59:59+05:30"]) {
    expect(publicationWindowDecision(date, cutoff - 1)).toBe("inWindow");
    expect(publicationWindowDecision(date, cutoff)).toBe("outsideWindow");
  }
  for (const date of [
    "2027-01-01",
    "2026-12-31T18:30:00Z",
    "2027-01-01T08:59:59+05:30",
  ]) {
    expect(publicationWindowDecision(date, cutoff - 1)).toBe("outsideWindow");
    expect(publicationWindowDecision(date, cutoff)).toBe("inWindow");
  }
  expect(publicationWindowDecision("2027-01-02", cutoff)).toBe("outsideWindow");
  for (const value of [null, "2027-02-29", "01/02/2027"]) {
    expect(publicationWindowDecision(value, cutoff)).toBe("unknownDate");
  }
});
test("Ashby null optional remote indicators preserve snapshot completeness without guessing remote scope", async () => {
  const b = source("ashby");
  const result = await extractJobs(b, async () =>
    Response.json({
      jobs: [
        ashbyPosting(1, "example", {
          isRemote: null,
          workplaceType: undefined,
        }),
      ],
    }),
  );
  expect(result.snapshot_complete).toBe(true);
  expect(result.status).toBe("success");
  expect(result.jobs[0].workplace_type_raw).toBeNull();
  expect(result.jobs[0].source_metadata).toContainEqual({
    name: "Remote indicator",
    value: null,
  });
  const invalid = await extractJobs(b, async () =>
    Response.json({ jobs: [ashbyPosting(1, "example", { isRemote: "yes" })] }),
  );
  expect(invalid.snapshot_complete).toBe(false);
  expect(invalid.warnings.join(" ")).toContain("Invalid isRemote");
});

test("Ashby stable identities, listing exclusions, structured geography and base-only salary tiers are accurate", async () => {
  const b = source("ashby"),
    raw = ashbyPosting(1, "example", {
      publishedAt: "2026-01-02T03:00:00+02:00",
    }),
    result = await extractJobs(b, async (url) => {
      expect(new URL(url).searchParams.get("includeCompensation")).toBe("true");
      return Response.json({
        jobs: [
          raw,
          ashbyPosting(2, "example", { isListed: false }),
          {
            ...raw,
            id: postingId(3),
            jobUrl: "https://attacker.test/example/" + postingId(3),
          },
          { ...raw, id: postingId(4), isListed: "false" },
        ],
      });
    });
  expect(result).toMatchObject({
    status: "partial",
    received: 4,
    excluded_records: 1,
    eligible_records: 3,
    extracted: 1,
    skipped: 2,
    snapshot_complete: false,
  });
  const job = result.jobs[0];
  expect(job.external_job_id).toBe(postingId(1));
  expect(ashbyIdentity(raw.jobUrl + "?utm_source=test#fragment", b)).toBe(
    postingId(1),
  );
  expect(
    ashbyIdentity(raw.jobUrl.replace("/example/", "/other/"), b),
  ).toBeNull();
  expect(
    ashbyIdentity(
      "https://jobs.ashbyhq.com.evil.test/example/" + postingId(1),
      b,
    ),
  ).toBeNull();
  expect(job.source_published_at).toBe(new Date(raw.publishedAt).toISOString());
  expect(job.source_updated_at).toBeNull();
  expect(job.salary_ranges_raw).toHaveLength(1);
  expect(job.salary_ranges_raw![0]).toMatchObject({
    min: 100000,
    max: 150000,
    location: "London",
  });
  const normalizer = new Normalizer(seedSnapshot()),
    normalized = normalizer.normalizeJob(job);
  expect(normalized.locations).toHaveLength(2);
  expect(normalized.locations.map((l) => l.country_code).sort()).toEqual([
    "DE",
    "GB",
  ]);
  expect(normalized.locations.find((l) => l.country_code === "GB")?.city).toBe(
    "London",
  );
  expect(normalized.workplace_type).toBe("hybrid");
  expect(normalized.employment_type).toBe("full_time");
  expect(normalized.salary_ranges).toHaveLength(1);
  const noId = await extractJobs(b, async () =>
    Response.json({
      jobs: [
        ashbyPosting(1, "example", {
          id: undefined,
          jobUrl: raw.jobUrl + "?ref=a",
        }),
        ashbyPosting(2, "example", { isListed: false }),
      ],
    }),
  );
  expect(noId).toMatchObject({
    status: "success",
    snapshot_complete: true,
    extracted: 1,
    excluded_records: 1,
  });
  const oversizedMarkup = ashbyPosting(9, "example", {
      descriptionHtml:
        '<p data-padding="' +
        "x".repeat(450000) +
        '">Meaningful description.</p><script>window.__providerXss=true</script>',
      descriptionPlain: "x".repeat(450000),
    }),
    safe = await extractJobs(b, async () =>
      Response.json({ jobs: [oversizedMarkup] }),
    );
  expect(safe.jobs[0].raw_source_data).toEqual(oversizedMarkup);
  expect(safe.jobs[0].description_html).not.toMatch(/<script|__providerXss/);
  expect(safe.jobs[0].description_text).toBe("Meaningful description.");
  expect(() =>
    validateJobForStorage(
      normalizer.normalizeJob(safe.jobs[0]),
      safe.jobs[0],
      b.company_id,
      b.id,
      b.provider,
    ),
  ).not.toThrow();
});
test("new providers reject malformed/oversized/redirected responses and preserve missing optional fields without fabricating salary or remote scope", async () => {
  for (const provider of ["lever", "ashby"] as const) {
    const b = source(provider);
    for (const response of [
      () => Response.json({ wrong: [] }),
      () =>
        new Response(null, {
          status: 302,
          headers: { Location: "http://127.0.0.1" },
        }),
      () =>
        new Response("not json", {
          headers: { "Content-Type": "application/json" },
        }),
    ]) {
      const result = await extractJobs(b, async () => response());
      expect(result.status).toBe("failed");
      expect(result.snapshot_complete).toBe(false);
    }
    const raw =
      provider === "lever"
        ? { id: "stable", text: "Engineer" }
        : {
            title: "Engineer",
            jobUrl: "https://jobs.ashbyhq.com/example/" + postingId(1),
            isRemote: true,
          };
    const result = await extractJobs(b, async () =>
      Response.json(provider === "lever" ? [raw] : { jobs: [raw] }),
    );
    expect(result.status).toBe("success");
    expect(result.jobs[0].salary_raw).toBeNull();
    expect(result.jobs[0].workplace_type_raw).toBeNull();
    const normalized = new Normalizer(seedSnapshot()).normalizeJob(
      result.jobs[0],
    );
    expect(normalized.remote_eligibility).toBe("unknown");
    expect(
      (
        await extractJobs(
          b,
          async () =>
            Response.json(provider === "lever" ? [raw] : { jobs: [raw] }),
          { maxBytes: 10 },
        )
      ).error?.code,
    ).toBe("RESPONSE_TOO_LARGE");
    expect(
      (
        await extractJobs(b, async () =>
          Response.json(provider === "lever" ? [] : { jobs: [] }),
        )
      ).status,
    ).toBe("success");
  }
  expect(providers.lever.capabilities.regional).toBe(true);
  expect(
    apiEndpoint({
      provider: "lever",
      board_identifier: "example",
      api_region: "eu",
    }),
  ).toContain("api.eu.lever.co");
  expect(
    detectBoard("https://jobs.eu.lever.co/example/" + postingId(1)),
  ).toMatchObject({ status: "supported", config: { api_region: "eu" } });
});
async function account(context: BrowserContext, role = "admin") {
  const email = randomUUID() + "@example.test",
    password = randomUUID() + "Aa1!",
    res = await context.request.post("/api/auth/sign-up/email", {
      headers: { origin },
      data: { email, password, name: "Provider QA" },
    });
  expect(res.status()).toBe(200);
  const { user } = await res.json();
  await db.query(
    'update directapply_auth."user" set role=$1,"emailVerified"=true where id=$2',
    [role, user.id],
  );
  expect(
    (
      await context.request.post("/api/auth/sign-in/email", {
        headers: { origin },
        data: { email, password },
      })
    ).status(),
  ).toBe(200);
  return user.id;
}
// Model jobs already stored before the admission rule. The public Lever adapter still returns no posting time.
async function seedExistingLeverJobs(
  actor: string,
  b: CompanyBoard,
  postings: ReturnType<typeof leverPosting>[],
) {
  const result = await extractJobs(b, async () => Response.json(postings));
  const runs = createRunRepository(runtime);
  const { context } = await runs.start(b, actor);
  const engine = new Normalizer(
    (await createNormalizationRepository(runtime).configuration()).snapshot,
  );
  await createJobRepository(runtime).ingestJobs(
    context,
    result.jobs.map((job) => ({
      ...job,
      source_published_at: currentFixturePublication(),
    })),
    engine,
  );
  await runs.finish(context, "success");
}
test("cross-provider duplicate suppression survives secondary imports without merging identities", async ({
  context,
}) => {
  const { actor, company, request } = await setup(context),
    leverBoard = await board(request, company.id, "lever"),
    ashbyBoard = await board(request, company.id, "ashby"),
    same = "https://careers.example.test/same-vacancy";
  const factory = (provider: "lever" | "ashby", b: any) =>
    createIngestionService(
      runtime,
      async () => ({ id: actor }),
      "cross-provider",
      async () =>
        Response.json(
          provider === "lever"
            ? [leverPosting(1, b.board_identifier, { applyUrl: same })]
            : {
                jobs: [ashbyPosting(1, b.board_identifier, { applyUrl: same })],
              },
        ),
    );
  async function ingest(provider: "lever" | "ashby", b: any) {
    const path = "/api/admin/boards/" + b.id + "/import";
    return (
      await factory(provider, b)(
        new Request(origin + path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expected_version: b.version }),
        }),
        path,
      )
    ).json();
  }
  expect(await ingest("lever", leverBoard)).toMatchObject({
    new_jobs: 0,
    excluded_records: 1,
  });
  await seedExistingLeverJobs(actor, leverBoard, [
    leverPosting(1, leverBoard.board_identifier, { applyUrl: same }),
  ]);
  expect((await ingest("ashby", ashbyBoard)).new_jobs).toBe(1);
  const all = await (
    await request.get("/api/admin/jobs?company_id=" + company.id)
  ).json();
  expect(all.total).toBe(2);
  expect(new Set(all.items.map((j: any) => j.id)).size).toBe(2);
  expect(new Set(all.items.map((j: any) => j.external_job_id)).size).toBe(1);
  const gh = await board(request, company.id, "greenhouse"),
    ghPath = "/api/admin/boards/" + gh.id + "/import",
    ghService = createIngestionService(
      runtime,
      async () => ({ id: actor }),
      "mixed-providers",
      async () =>
        Response.json({
          jobs: [
            {
              id: 777,
              first_published: currentFixturePublication(),
              title: "Software Engineer 3",
              location: { name: "London, UK" },
              content: "<p>Build a different service.</p>",
              absolute_url: "https://job-boards.greenhouse.io/example/jobs/777",
              metadata: [
                { name: "Employment type", value: "Full-time" },
                { name: "Workplace type", value: "Hybrid" },
              ],
            },
          ],
          meta: { total: 1 },
        }),
    );
  expect(
    (
      await (
        await ghService(
          new Request(origin + ghPath, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ expected_version: gh.version }),
          }),
          ghPath,
        )
      ).json()
    ).new_jobs,
  ).toBe(1);
  expect(
    (
      await post(request, "/api/admin/jobs", {
        company_id: company.id,
        input: {
          title: "Software Engineer 4",
          location_raw: "London, UK",
          description_html: "<p>Build another different service.</p>",
          employment_type_raw: "Full-time",
          workplace_type_raw: "Hybrid",
          apply_url: "https://careers.example.test/manual",
        },
        selections: {},
        visibility_status: "draft",
      })
    ).status(),
  ).toBe(201);
  for (const provider of ["greenhouse", "lever", "ashby", "manual"])
    expect(
      (
        await (
          await request.get(
            "/api/admin/jobs?" +
              new URLSearchParams({ company_id: company.id, provider }),
          )
        ).json()
      ).total,
    ).toBe(1);
  const combined = await (
    await request.get(
      "/api/admin/jobs?" +
        new URLSearchParams({
          company_id: company.id,
          role: all.items[0].normalized_role_id,
          category: all.items[0].job_category_id,
          country: "GB",
          employment_type: "full_time",
          workplace_type: "hybrid",
          q: "Software",
        }),
    )
  ).json();
  expect(combined.total).toBe(4);
  expect(
    await (
      await request.get("/api/admin/jobs/statistics?company_id=" + company.id)
    ).json(),
  ).toMatchObject({ total: 4, manual: 1, draft: 4 });
  const candidates = await (
      await request.get("/api/admin/jobs/duplicates?company_id=" + company.id)
    ).json(),
    pair = candidates.items[0],
    canonical = all.items.find((j: any) => j.source_provider === "lever"),
    secondary = all.items.find((j: any) => j.source_provider === "ashby");
  expect(pair).toBeTruthy();
  const reviewed = await post(
    request,
    "/api/admin/jobs/duplicates/" + pair.id,
    {
      expected_version: pair.version,
      action: "confirm",
      canonical_job_id: canonical.id,
      reason: "Verified same vacancy across providers",
    },
  );
  expect(reviewed.status()).toBe(200);
  expect((await ingest("ashby", ashbyBoard)).unchanged_jobs).toBe(1);
  const detail = await (
    await request.get("/api/admin/jobs/" + secondary.id)
  ).json();
  expect(detail.job.duplicate_suppressed).toBe(true);
  expect(detail.job.canonical_job_id).toBe(canonical.id);
  expect(detail.job.is_customer_eligible).toBe(false);
  expect(
    (
      await (
        await request.get("/api/admin/jobs?company_id=" + company.id)
      ).json()
    ).total,
  ).toBe(4);
});
test("new-provider failed/partial/empty imports preserve existing jobs, exclusions and authorization boundaries", async ({
  context,
  browser,
}) => {
  const { actor, company, request } = await setup(context),
    b = await board(request, company.id, "ashby");
  let imported = await (
    await post(request, "/api/admin/boards/" + b.id + "/import", {
      expected_version: b.version,
    })
  ).json();
  expect(imported.new_jobs).toBe(2);
  const path = "/api/admin/boards/" + b.id + "/import";
  async function controlled(value: unknown, status = 200) {
    const handler = createIngestionService(
      runtime,
      async () => ({ id: actor }),
      "partial-provider",
      async () =>
        status === 200 ? Response.json(value) : new Response(null, { status }),
    );
    return (
      await handler(
        new Request(origin + path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expected_version: b.version }),
        }),
        path,
      )
    ).json();
  }
  imported = await controlled({
    jobs: [
      ashbyPosting(1, b.board_identifier),
      { title: "Unsafe identity", jobUrl: "http://localhost" },
      ashbyPosting(3, b.board_identifier, { isListed: false }),
    ],
  });
  expect(imported).toMatchObject({
    status: "partial",
    source_records_received: 3,
    excluded_records: 1,
    extracted_records: 1,
    skipped_jobs: 1,
    unchanged_jobs: 1,
    snapshot_complete: false,
  });
  expect(await controlled(null, 503)).toMatchObject({
    status: "failed",
    eligible_records: null,
  });
  expect(await controlled({ jobs: [] })).toMatchObject({
    status: "completed",
    source_records_received: 0,
    new_jobs: 0,
    snapshot_complete: true,
  });
  const stored = await (
    await request.get("/api/admin/jobs?company_id=" + company.id)
  ).json();
  expect(stored.total).toBe(2);
  expect(stored.items.every((j: any) => j.source_status === "active")).toBe(
    true,
  );
  const regular = await browser.newContext({ baseURL: origin }),
    anonymous = await browser.newContext({ baseURL: origin });
  try {
    await account(regular, "user");
    for (const provider of ["lever", "ashby"] as const) {
      const protectedBoard =
        provider === "ashby" ? b : await board(request, company.id, provider);
      for (const ctx of [anonymous, regular]) {
        const code = ctx === anonymous ? 401 : 403;
        for (const action of ["extract", "import", "test"])
          expect(
            (
              await post(
                ctx.request,
                "/api/admin/boards/" + protectedBoard.id + "/" + action,
                { expected_version: protectedBoard.version },
              )
            ).status(),
          ).toBe(code);
        expect(
          (
            await ctx.request.get(
              "/api/admin/jobs/" + stored.items[0].id + "/source",
            )
          ).status(),
        ).toBe(code);
      }
      expect(
        (
          await request.post(
            "/api/admin/boards/" + protectedBoard.id + "/extract",
            {
              headers: { origin: "https://attacker.test" },
              data: { expected_version: protectedBoard.version },
            },
          )
        ).status(),
      ).toBe(403);
      expect(
        (
          await post(
            request,
            "/api/admin/boards/" + protectedBoard.id + "/extract",
            {
              expected_version: protectedBoard.version,
              api_url: "http://127.0.0.1",
            },
          )
        ).status(),
      ).toBe(400);
    }
  } finally {
    await regular.close();
    await anonymous.close();
  }
});
const post = (request: APIRequestContext, path: string, data: unknown) =>
  request.post(path, { headers: { origin }, data });
async function setup(context: BrowserContext) {
  const actor = await account(context);
  const intelligence = createIntelligenceRepository(runtime);
  const configuration = await intelligence.configuration();
  if (
    !configuration.roles.find((role) => role.id === "software-engineer")
      ?.import_enabled
  )
    await intelligence.write(
      "roles",
      { expected_version: configuration.version, import_enabled: true },
      actor,
      "software-engineer",
    );
  const r = await post(context.request, "/api/admin/companies", {
    name: "Provider " + randomUUID(),
    website_url: "https://" + randomUUID() + ".example.test",
  });
  expect(r.status()).toBe(201);
  return { actor, company: await r.json(), request: context.request };
}
async function board(
  request: APIRequestContext,
  company: string,
  provider: Provider,
) {
  let r = await post(request, "/api/admin/boards", {
    company_id: company,
    provider,
    board_identifier: "preview-providers-" + provider + "-" + randomUUID(),
    board_name: provider + " integration",
    api_region: "global",
    board_url: "",
    is_enabled: true,
  });
  expect(r.status()).toBe(201);
  let b = await r.json();
  r = await post(request, "/api/admin/boards/" + b.id + "/test", {
    expected_version: b.version,
  });
  expect(r.status()).toBe(200);
  b = (await r.json()).board;
  expect(b.connection_status).toBe("connected");
  return b;
}
for (const provider of ["lever", "ashby"] as const) {
  test(
    provider +
      " imports, updates, preserves overrides/visibility/clocks and re-normalizes through the shared service",
    async ({ context }) => {
      const { actor, company, request } = await setup(context),
        b = await board(request, company.id, provider);
      if (provider === "lever")
        await seedExistingLeverJobs(actor, b, [
          leverPosting(1, b.board_identifier),
          leverPosting(2, b.board_identifier),
        ]);
      let run = await (
        await post(request, "/api/admin/boards/" + b.id + "/import", {
          expected_version: b.version,
        })
      ).json();
      expect(run).toMatchObject({
        status: "completed",
        new_jobs: provider === "ashby" ? 2 : 0,
        excluded_records: provider === "ashby" ? 1 : 0,
        skipped_jobs: 0,
        snapshot_complete: true,
      });
      let listing = await (
        await request.get(
          "/api/admin/jobs?company_id=" +
            company.id +
            "&provider=" +
            provider +
            "&country=GB",
        )
      ).json();
      expect(listing.total).toBe(2);
      const id = listing.items[0].id;
      let detail = await (await request.get("/api/admin/jobs/" + id)).json(),
        first = detail.job.first_seen_at;
      const previousLast = detail.job.last_seen_at;
      let r = await post(request, "/api/admin/jobs/" + id + "/overrides", {
        expected_version: detail.job.version,
        values: { title_normalized: "Reviewed provider title" },
        reason: "Verify persistent correction",
      });
      expect(r.status()).toBe(200);
      detail = await r.json();
      r = await post(request, "/api/admin/jobs/" + id + "/actions", {
        expected_version: detail.job.version,
        action: "publish",
        reason: "Verified source vacancy",
      });
      expect(r.status()).toBe(200);
      const service = createIngestionService(
        runtime,
        async () => ({ id: actor }),
        "provider-qa",
        async () =>
          Response.json(
            provider === "lever"
              ? [
                  leverPosting(1, b.board_identifier, {
                    text: "Updated Software Engineer",
                  }),
                  leverPosting(2, b.board_identifier, {
                    text: "Updated Software Engineer 2",
                  }),
                ]
              : {
                  jobs: [
                    ashbyPosting(1, b.board_identifier, {
                      title: "Updated Software Engineer",
                    }),
                    ashbyPosting(2, b.board_identifier, {
                      title: "Updated Software Engineer 2",
                    }),
                    ashbyPosting(3, b.board_identifier, { isListed: false }),
                  ],
                },
          ),
      );
      run = await (
        await service(
          new Request(origin + "/api/admin/boards/" + b.id + "/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ expected_version: b.version }),
          }),
          "/api/admin/boards/" + b.id + "/import",
        )
      ).json();
      expect(run).toMatchObject({ updated_jobs: 2, status: "completed" });
      detail = await (await request.get("/api/admin/jobs/" + id)).json();
      expect(detail.job.first_seen_at).toBe(first);
      expect(detail.job.last_seen_at >= previousLast).toBe(true);
      expect(detail.effective.title_normalized).toBe("Reviewed provider title");
      expect(detail.job.visibility_status).toBe("published");
      expect(detail.overrides.find((o: any) => o.is_active).needs_review).toBe(
        true,
      );
      const last = detail.job.last_seen_at;
      r = await post(request, "/api/admin/jobs/" + id + "/actions", {
        expected_version: detail.job.version,
        action: "renormalize",
        reason: "Stored source only",
      });
      expect(r.status()).toBe(200);
      detail = await r.json();
      expect(detail.job.last_seen_at).toBe(last);
      expect(detail.effective.title_normalized).toBe("Reviewed provider title");
      const raw = await (
        await request.get("/api/admin/jobs/" + id + "/source")
      ).json();
      expect(raw.raw_source_data.private_marker).toBe(
        "private-provider-payload",
      );
      const before = await (
        await request.get("/api/admin/boards/" + b.id)
      ).json();
      expect(before.stored_job_count).toBe(2);
      expect(before.last_ingestion.status).toBe("completed");
    },
  );
  test(
    provider +
      " administrator previews, normalizes, imports and finds stored jobs in the same interface",
    async ({ context, page }, info) => {
      const { actor, request, company } = await setup(context),
        b = await board(request, company.id, provider);
      if (provider === "lever")
        await seedExistingLeverJobs(actor, b, [
          leverPosting(1, b.board_identifier),
          leverPosting(2, b.board_identifier),
        ]);
      await page.goto("/admin/integrations?company_id=" + company.id);
      await page
        .getByRole("button", {
          name: "Actions for " + b.board_name,
          exact: true,
        })
        .click();
      await page
        .getByRole("menuitem", { name: "Fetch Jobs", exact: true })
        .click();
      let dialog = page.getByRole("dialog");
      await expect(
        dialog.getByRole("heading", {
          name: "Extraction completed",
          exact: true,
        }),
      ).toBeVisible();
      await dialog
        .getByRole("button", { name: "Normalize Jobs", exact: true })
        .click();
      await expect(
        dialog.getByRole("region", { name: "Normalized jobs preview" }),
      ).toContainText("2 processed");
      await dialog
        .getByRole("button", { name: "Close preview", exact: true })
        .click();
      await page
        .getByRole("button", {
          name: "Actions for " + b.board_name,
          exact: true,
        })
        .click();
      await page
        .getByRole("menuitem", { name: "Import Jobs", exact: true })
        .click();
      dialog = page.getByRole("dialog");
      await dialog
        .getByRole("button", { name: "Import Jobs", exact: true })
        .click();
      await expect(
        dialog.getByRole("heading", { name: "Import completed", exact: true }),
      ).toBeVisible();
      await dialog
        .getByRole("button", { name: "Import again", exact: true })
        .click();
      await expect(
        dialog.getByText("Unchanged jobs", { exact: true }).locator(".."),
      ).toContainText("2");
      await dialog
        .getByRole("button", { name: "Close import", exact: true })
        .click();
      await expect(
        page.getByRole("link", { name: "2 stored jobs", exact: true }),
      ).toBeVisible();
      await page
        .getByRole("link", { name: "2 stored jobs", exact: true })
        .click();
      await page.getByRole("button", { name: /^Filters/ }).click();
      await expect(
        page.getByLabel("ATS board", { exact: true }),
      ).toHaveAttribute("data-value", b.id);
      await page
        .getByRole("button", { name: "Apply filters", exact: true })
        .click();
      await expect(page).toHaveURL(new RegExp("board_id=" + b.id));
      await expect(
        page.getByRole("region", { name: "Stored jobs" }),
      ).toContainText("Software Engineer");
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await expect
          .poll(
            () =>
              page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            { message: "Layout fits after the sidebar transition settles" },
          )
          .toBe(true);
        await page.screenshot({
          path: info.outputPath(provider + "-stored-" + width + ".png"),
          fullPage: true,
        });
      }
    },
  );
}

test("Workable, Teamtailor, SmartRecruiters, Recruitee, and BambooHR extract, enrich, and normalize cleanly", async () => {
  const normalizer = new Normalizer(seedSnapshot());
  const companyId = randomUUID();

  // Workable
  const wk = await extractJobs(
    {
      id: randomUUID(),
      company_id: companyId,
      provider: "workable",
      board_identifier: "cmicareers",
      api_region: "global",
    },
    async (url) => {
      expect(url).toBe(
        "https://apply.workable.com/api/v1/widget/accounts/cmicareers?details=true",
      );
      return Response.json({
        name: "Central Moloney",
        jobs: [
          {
            title: "Product Designer",
            shortcode: "WK558C",
            code: "PD-1",
            employment_type: "Full-time",
            telecommuting: true,
            department: "Design",
            url: "https://apply.workable.com/j/WK558C",
            application_url: "https://apply.workable.com/j/WK558C/apply",
            published_on: "2026-12-07",
            locations: [
              {
                country: "United States",
                countryCode: "US",
                city: "New York",
                region: "New York",
                hidden: false,
              },
            ],
            description: "<p>Design fintech workflows.</p>",
          },
          {
            title: "Product Designer",
            shortcode: "WK558C",
            code: "PD-1",
            employment_type: "Full-time",
            telecommuting: true,
            department: "Design",
            url: "https://apply.workable.com/j/WK558C",
            application_url: "https://apply.workable.com/j/WK558C/apply",
            published_on: "2026-12-07",
            locations: [
              {
                country: "United Kingdom",
                countryCode: "GB",
                city: "London",
                region: "England",
                hidden: false,
              },
            ],
            description: "<p>Design fintech workflows.</p>",
          },
        ],
      });
    },
  );
  expect(wk.status).toBe("success");
  expect(wk.skipped).toBe(0);
  expect(wk.jobs).toHaveLength(1);
  expect(wk.jobs[0].source_published_at).toBe("2026-12-07T00:00:00.000Z");
  expect(wk.jobs[0].apply_url).toBe(
    "https://apply.workable.com/j/WK558C/apply",
  );
  const wkNorm = normalizer.normalizeJob(wk.jobs[0]);
  expect(wkNorm.workplace_type).toBe("remote");
  expect(wkNorm.employment_type).toBe("full_time");
  expect(wkNorm.remote_eligible_countries).toEqual(["US", "GB"]);

  // Teamtailor (NA region + TELECOMMUTE applicantLocationRequirements + next_url pagination)
  let ttCalls = 0;
  const tt = await extractJobs(
    {
      id: randomUUID(),
      company_id: companyId,
      provider: "teamtailor",
      board_identifier: "native",
      api_region: "na",
    },
    async (url) => {
      ttCalls++;
      if (ttCalls === 1) {
        expect(url).toBe("https://native.na.teamtailor.com/jobs.json");
        return Response.json(
          {
            next_url: "https://native.na.teamtailor.com/jobs.json?page=2",
            items: [
              {
                id: "tt-1",
                title: "UX Researcher",
                url: "https://native.na.teamtailor.com/jobs/1-ux",
                date_published: "2026-12-01T10:00:00Z",
                content_html: "<p>Run user studies.</p>",
                _jobposting: {
                  employmentType: "FULL_TIME",
                  jobLocationType: "TELECOMMUTE",
                  applicantLocationRequirements: {
                    "@type": "Country",
                    name: "United Kingdom",
                  },
                  jobLocation: [
                    {
                      address: {
                        addressLocality: "Wilmington",
                        addressCountry: "US",
                      },
                    },
                  ],
                },
              },
            ],
          },
          { headers: { "Content-Type": "application/feed+json" } },
        );
      }
      expect(url).toBe("https://native.na.teamtailor.com/jobs.json?page=2");
      return Response.json(
        {
          items: [
            {
              id: "tt-2",
              title: "Frontend Developer",
              url: "https://native.na.teamtailor.com/jobs/2-fe",
              date_published: "2026-12-02T10:00:00Z",
              content_html: "<p>Build UI.</p>",
              _jobposting: {
                employmentType: "CONTRACTOR",
                jobLocation: [
                  {
                    address: {
                      addressLocality: "Toronto",
                      addressRegion: "Ontario",
                      addressCountry: "CA",
                    },
                  },
                ],
              },
            },
          ],
        },
        { headers: { "Content-Type": "application/feed+json" } },
      );
    },
  );
  expect(tt.status).toBe("success");
  expect(tt.jobs).toHaveLength(2);
  const ttRemoteNorm = normalizer.normalizeJob(tt.jobs[0]);
  expect(ttRemoteNorm.workplace_type).toBe("remote");
  expect(ttRemoteNorm.remote_eligible_countries).toEqual(["GB"]);
  expect(normalizer.normalizeJob(tt.jobs[1]).employment_type).toBe("contract");

  // SmartRecruiters (list + detail enrichment)
  const sr = await extractJobs(
    {
      id: randomUUID(),
      company_id: companyId,
      provider: "smartrecruiters",
      board_identifier: "Xplor",
      api_region: "global",
    },
    async (url) => {
      if (url.endsWith("/postings/744000164022619")) {
        return Response.json({
          id: "744000164022619",
          name: "Backend Engineer",
          postingUrl: "https://jobs.smartrecruiters.com/Xplor/744000164022619",
          applyUrl:
            "https://jobs.smartrecruiters.com/Xplor/744000164022619?oga=true",
          active: true,
          jobAd: {
            sections: {
              jobDescription: {
                title: "Role",
                text: "<p>Build scalable APIs.</p>",
              },
              qualifications: {
                title: "Requirements",
                text: "<p>PostgreSQL and TypeScript.</p>",
              },
            },
          },
        });
      }
      expect(url).toBe(
        "https://api.smartrecruiters.com/v1/companies/Xplor/postings?offset=0&limit=100",
      );
      return Response.json({
        totalFound: 1,
        content: [
          {
            id: "744000164022619",
            name: "Backend Engineer",
            refNumber: "REF99",
            releasedDate: "2026-11-27T12:24:36.467Z",
            location: {
              city: "London",
              region: "England",
              country: "gb",
              remote: false,
              hybrid: true,
              fullLocation: "London, England, United Kingdom",
            },
            department: { label: "Engineering" },
            typeOfEmployment: { label: "Full-time" },
          },
        ],
      });
    },
  );
  expect(sr.status).toBe("success");
  expect(sr.jobs).toHaveLength(1);
  expect(sr.jobs[0].apply_url).toBe(
    "https://jobs.smartrecruiters.com/Xplor/744000164022619?oga=true",
  );
  expect(sr.jobs[0].description_text).toContain("Build scalable APIs.");
  const srNorm = normalizer.normalizeJob(sr.jobs[0]);
  expect(srNorm.workplace_type).toBe("hybrid");
  expect(srNorm.employment_type).toBe("full_time");

  // Recruitee (exclude draft + UTC timestamps + hybrid + salary)
  const rc = await extractJobs(
    {
      id: randomUUID(),
      company_id: companyId,
      provider: "recruitee",
      board_identifier: "zensai",
      api_region: "global",
    },
    async (url) => {
      expect(url).toBe("https://zensai.recruitee.com/api/offers/");
      return Response.json({
        offers: [
          {
            id: 2793056,
            title: "Product Marketing Manager",
            status: "published",
            department: "Marketing",
            location: "Copenhagen, Denmark",
            city: "Copenhagen",
            country: "Denmark",
            country_code: "DK",
            remote: false,
            hybrid: true,
            on_site: false,
            employment_type_code: "fulltime_permanent",
            careers_url:
              "https://zensai.recruitee.com/o/product-marketing-manager-1",
            careers_apply_url:
              "https://zensai.recruitee.com/o/product-marketing-manager-1/c/new",
            published_at: "2026-10-21 16:22:55 UTC",
            description: "<p>Lead product launches.</p>",
            requirements: "<p>B2B SaaS marketing.</p>",
            salary: {
              min: 90000,
              max: 110000,
              currency: "EUR",
              period: "year",
            },
          },
          {
            id: 9999,
            title: "Hidden Draft",
            status: "draft",
          },
        ],
      });
    },
  );
  expect(rc.status).toBe("success");
  expect(rc.excluded_records).toBe(1);
  expect(rc.jobs).toHaveLength(1);
  expect(rc.jobs[0].source_published_at).toBe("2026-10-21T16:22:55.000Z");
  const rcNorm = normalizer.normalizeJob(rc.jobs[0]);
  expect(rcNorm.workplace_type).toBe("hybrid");
  expect(rcNorm.salary_currency).toBe("EUR");

  // BambooHR (list + detail enrichment + locationType codes)
  const bb = await extractJobs(
    {
      id: randomUUID(),
      company_id: companyId,
      provider: "bamboohr",
      board_identifier: "uphold",
      api_region: "global",
    },
    async (url) => {
      if (url.endsWith("/careers/871/detail")) {
        return Response.json({
          meta: {},
          result: {
            jobOpening: {
              jobOpeningName: "Senior Software Engineer",
              jobOpeningStatus: "Open",
              jobOpeningShareUrl: "https://uphold.bamboohr.com/careers/871",
              departmentLabel: "Engineering",
              employmentStatusLabel: "Full-Time",
              locationType: "1",
              atsLocation: { country: "Hungary", city: "Budapest" },
              description: "<p>Build financial APIs.</p>",
              compensation: "$",
              datePosted: "2026-08-27",
              minimumExperience: "Senior",
            },
          },
        });
      }
      expect(url).toBe("https://uphold.bamboohr.com/careers/list");
      return Response.json({
        meta: { totalCount: 1 },
        result: [
          {
            id: "871",
            jobOpeningName: "Senior Software Engineer",
            departmentLabel: "Engineering",
            employmentStatusLabel: "Full-Time",
            location: { city: null, state: null },
            atsLocation: { country: "Hungary", city: "Budapest" },
            locationType: "1",
          },
        ],
      });
    },
  );
  expect(bb.status).toBe("success");
  expect(bb.jobs).toHaveLength(1);
  expect(bb.jobs[0].source_published_at).toBe("2026-08-27T00:00:00.000Z");
  expect(bb.jobs[0].salary_raw).toBeNull();
  expect(bb.jobs[0].description_text).toContain("Build financial APIs.");
  const bbNorm = normalizer.normalizeJob(bb.jobs[0]);
  expect(bbNorm.workplace_type).toBe("remote");
  expect(bbNorm.remote_eligible_countries).toEqual(["HU"]);
});
