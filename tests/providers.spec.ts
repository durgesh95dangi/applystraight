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
  boardConfig,
  detectBoard,
  type Provider,
} from "../src/shared/ats";
import {
  capgeminiPreset,
  JsonApiConfigError,
  validateJsonApiConfig,
  type JsonApiConfig,
} from "../src/shared/json-api";
import { setPublicHostResolver } from "../server/ats/public-host";
import { parseHtmlDate } from "../server/ats/extraction/html-page";
import { testConnection } from "../server/ats/tester";
import { extractionMethods } from "../src/shared/extraction-methods";
import type { HtmlPageConfig } from "../src/shared/html-page";
import { requestAtsJson } from "../server/ats/http";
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
    expect(job).not.toHaveProperty("teams_raw");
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
      // The provider's own record is read, never stored.
      expect(raw.raw_source_data).toBeNull();
      expect(JSON.stringify(raw)).not.toContain("private-provider-payload");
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

// JSON API (custom): one method configured per board (source_config).
test.describe("JSON API (custom) method", () => {
  let restoreResolver: () => void;
  test.beforeAll(() => {
    // No real DNS in tests: every name resolves to one public address.
    restoreResolver = setPublicHostResolver(async () => ["93.184.216.34"]);
  });
  test.afterAll(() => restoreResolver());
  const jsonBoard = (source_config: unknown, id = "example-jobs") => ({
    provider: "json_api" as const,
    board_identifier: id,
    api_region: "global" as const,
    source_config: source_config as JsonApiConfig,
    id: randomUUID(),
    company_id: randomUUID(),
  });
  const capgeminiRecords = Array.from({ length: 100 }, (_, index) => ({
    id: `job-${index}`,
    title: `Role ${index}`,
    location: "Bengaluru",
    description: "<p>Role details</p><script>bad()</script>",
    updated_at: "2026-12-10T09:52:07.000Z",
    wp_url: null,
    apply_job_url: "https://careers.capgemini.com/apply/1",
    contract_type: "Permanent",
    status: "1",
    deleted_at: "",
    wp_deleted_at: "",
  }));

  test("Capgemini preset pages the feed, skips deleted or inactive jobs and maps the fields", async () => {
    const pages = (endpoint: string) =>
      Response.json(
        new URL(endpoint).searchParams.get("page") === "1"
          ? {
              count: 104,
              data: [
                ...capgeminiRecords.slice(0, 97),
                { ...capgeminiRecords[97], deleted_at: "2026-12-01" },
                { ...capgeminiRecords[98], wp_deleted_at: "2026-12-01" },
                { ...capgeminiRecords[99], status: "0" },
              ],
            }
          : {
              count: 104,
              data: [{ id: "job-final", title: "Final role", status: "1" }],
            },
      );
    const requests: string[] = [];
    const preset = await extractJobs(
      jsonBoard(capgeminiPreset("in-en"), "capgemini-in-en"),
      async (endpoint) => {
        requests.push(endpoint);
        return pages(endpoint);
      },
    );
    expect(requests).toEqual([
      "https://cg-jobstream-api.azurewebsites.net/api/job-search?country_code=in-en&page=1&size=100",
      "https://cg-jobstream-api.azurewebsites.net/api/job-search?country_code=in-en&page=2&size=100",
    ]);
    // 97 live jobs on page 1 (3 skipped: deleted_at, wp_deleted_at, status 0) + 1 on page 2.
    expect(preset).toMatchObject({
      status: "success",
      snapshot_complete: true,
      extracted: 98,
      excluded_records: 3,
    });
    expect(preset.jobs[0]).toMatchObject({
      external_job_id: "job-0",
      title: "Role 0",
      location_raw: "Bengaluru",
      source_job_url: "https://careers.capgemini.com/apply/1",
      apply_url: "https://careers.capgemini.com/apply/1",
      employment_type_raw: "Permanent",
      source_updated_at: null,
    });
    expect(preset.jobs[0].description_html).not.toContain("<script");
    expect(preset.jobs.at(-1)).toMatchObject({
      external_job_id: "job-final",
      title: "Final role",
      source_job_url: null,
      apply_url: null,
    });
    expect(preset.jobs[0].description_text).toBe("Role details");
    expect(preset.jobs[0].source_published_at).toBeNull();
    expect(preset.jobs.map((job) => job.external_job_id)).not.toContain(
      "job-97",
    );
  });

  test("page and offset paging stop on a short page or the reported total", async () => {
    const records = (from: number, count: number) =>
      Array.from({ length: count }, (_, index) => ({
        key: from + index,
        name: "Job " + (from + index),
      }));
    const base = {
      list_url: "https://api.example.com/v1/jobs?team=all",
      records_path: "result.items",
      fields: { id: "key", title: "name" },
    };
    const pageRequests: string[] = [];
    const paged = await extractJobs(
      jsonBoard({
        ...base,
        pagination: {
          type: "page",
          page_param: "p",
          size_param: "per",
          first_page: 0,
          page_size: 2,
          max_pages: 5,
        },
      }),
      async (endpoint) => {
        pageRequests.push(endpoint);
        const page = Number(new URL(endpoint).searchParams.get("p"));
        return Response.json({
          result: { items: records(page * 2, page < 2 ? 2 : 1) },
        });
      },
    );
    expect(pageRequests).toEqual([
      "https://api.example.com/v1/jobs?team=all&p=0&per=2",
      "https://api.example.com/v1/jobs?team=all&p=1&per=2",
      "https://api.example.com/v1/jobs?team=all&p=2&per=2",
    ]);
    expect(paged).toMatchObject({ status: "success", extracted: 5 });
    expect(paged.jobs[0].external_job_id).toBe("0");

    const offsetRequests: string[] = [];
    const offset = await extractJobs(
      jsonBoard({
        ...base,
        records_path: "jobs",
        total_path: "meta.total",
        pagination: { type: "offset", offset_param: "start", page_size: 3 },
      }),
      async (endpoint) => {
        offsetRequests.push(endpoint);
        const start = Number(new URL(endpoint).searchParams.get("start"));
        return Response.json({ jobs: records(start, 3), meta: { total: 6 } });
      },
    );
    expect(offsetRequests).toEqual([
      "https://api.example.com/v1/jobs?team=all&start=0",
      "https://api.example.com/v1/jobs?team=all&start=3",
    ]);
    expect(offset).toMatchObject({ status: "success", extracted: 6 });

    // The page limit leaves the list unfinished: partial, never complete.
    const capped = await extractJobs(
      jsonBoard({
        ...base,
        records_path: "jobs",
        pagination: { type: "page", page_size: 2, max_pages: 2 },
      }),
      async (endpoint) =>
        Response.json({
          jobs: records(
            Number(new URL(endpoint).searchParams.get("page")) * 10,
            2,
          ),
        }),
    );
    expect(capped).toMatchObject({
      status: "partial",
      snapshot_complete: false,
      extracted: 4,
    });
  });

  test("records and total paths are checked and the field map is applied", async () => {
    const config = {
      list_url: "https://jobs.example.org/api/open",
      pagination: { type: "none" },
      records_path: "payload.list",
      total_path: "payload.size",
      fields: {
        id: "ref",
        title: "headline",
        location: "where.city",
        description_text: "summary",
        url: "links.0",
        posted_at: "dates.posted",
        updated_at: "dates.changed",
        department: "team.name",
      },
    };
    const run = await extractJobs(jsonBoard(config), async () =>
      Response.json({
        payload: {
          size: 2,
          list: [
            {
              ref: 77,
              headline: "Data Analyst",
              where: { city: "Pune" },
              summary: "Line one\n\n<script>bad()</script>Line two",
              links: ["https://jobs.example.org/77"],
              dates: { posted: "2026-12-20", changed: "not a date" },
              team: { name: "Analytics" },
            },
            { ref: "no-title" },
          ],
        },
      }),
    );
    // A record without a title is skipped and an unreadable date is reported,
    // so the run is honest about it: partial, not a complete snapshot.
    expect(run.status).toBe("partial");
    expect(run.skipped).toBe(1);
    expect(run.extracted).toBe(1);
    expect(run.jobs[0]).toMatchObject({
      external_job_id: "77",
      title: "Data Analyst",
      location_raw: "Pune",
      source_job_url: "https://jobs.example.org/77",
      apply_url: "https://jobs.example.org/77",
      source_published_at: "2026-12-20T00:00:00.000Z",
      source_updated_at: null,
      source_departments: [{ name: "Analytics" }],
    });
    // Plain text is wrapped in paragraphs and sanitized like any description.
    expect(run.jobs[0].description_text).toContain("Line one");
    expect(run.jobs[0].description_text).toContain("Line two");
    expect(run.jobs[0].description_html).not.toContain("<script");
    for (const body of [
      { payload: { size: 1, list: "not an array" } },
      { payload: { size: "1", list: [] } },
      { other: [] },
    ]) {
      const failed = await extractJobs(jsonBoard(config), async () =>
        Response.json(body),
      );
      expect(failed.status).toBe("failed");
      expect(failed.error?.code).toBe("INVALID_RESPONSE");
    }
  });

  test("unsafe settings and paths are refused", () => {
    const valid = {
      list_url: "https://api.example.com/jobs",
      pagination: { type: "none" },
      records_path: "data",
      fields: { id: "id", title: "title" },
    };
    expect(validateJsonApiConfig(valid).fields).toEqual({
      id: "id",
      title: "title",
    });
    for (const list_url of [
      "http://api.example.com/jobs",
      "https://127.0.0.1/jobs",
      "https://10.0.0.8/jobs",
      "https://[::1]/jobs",
      "https://localhost/jobs",
      "https://api.example.com:8443/jobs",
      "https://user:pass@api.example.com/jobs",
      "https://intranet.internal/jobs",
    ])
      expect(() => validateJsonApiConfig({ ...valid, list_url })).toThrow(
        JsonApiConfigError,
      );
    for (const path of [
      "__proto__",
      "data.constructor",
      "a.prototype.b",
      "data[0]",
      "data..id",
      "$(rm)",
      "a.b.c.d.e.f.g.h.i",
      "x".repeat(201),
    ])
      expect(() =>
        validateJsonApiConfig({ ...valid, fields: { id: path, title: "t" } }),
      ).toThrow(JsonApiConfigError);
    expect(() =>
      validateJsonApiConfig({ ...valid, script: "return 1" }),
    ).toThrow(JsonApiConfigError);
    expect(() =>
      validateJsonApiConfig({ ...valid, fields: { id: "id" } }),
    ).toThrow(JsonApiConfigError);
    expect(() =>
      validateJsonApiConfig({
        ...valid,
        pagination: { type: "page", page_size: 500 },
      }),
    ).toThrow(JsonApiConfigError);
    expect(() =>
      validateJsonApiConfig({
        ...valid,
        exclude: Array.from({ length: 6 }, () => ({
          path: "x",
          op: "present",
        })),
      }),
    ).toThrow(JsonApiConfigError);
    expect(() =>
      boardConfig({
        provider: "json_api",
        board_identifier: "Bad Name",
        api_region: "global",
        source_config: valid,
      }),
    ).toThrow();
    // Other providers never carry JSON API settings.
    expect(
      boardConfig({
        provider: "greenhouse",
        board_identifier: "example",
        source_config: valid,
      }),
    ).toEqual({
      provider: "greenhouse",
      board_identifier: "example",
      api_region: "global",
    });
  });

  test("skip rules leave out matching jobs", async () => {
    const run = await extractJobs(
      jsonBoard({
        list_url: "https://api.example.com/jobs",
        pagination: { type: "none" },
        records_path: "",
        fields: { id: "id", title: "title" },
        exclude: [
          { path: "closed", op: "present" },
          { path: "kind", op: "equals", value: "internal" },
          { path: "state", op: "not_equals", value: "open" },
        ],
      }),
      async () =>
        Response.json([
          { id: "a", title: "Kept", state: "open" },
          { id: "b", title: "Kept, no state" },
          { id: "c", title: "Closed", closed: true, state: "open" },
          { id: "d", title: "Internal", kind: "internal", state: "open" },
          { id: "e", title: "Draft", state: "draft" },
          { id: "f", title: "Not closed", closed: "", state: "open" },
        ]),
    );
    expect(run.status).toBe("success");
    expect(run.jobs.map((job) => job.external_job_id)).toEqual(["a", "b", "f"]);
    expect(run.excluded_records).toBe(3);
  });

  test("hosts that resolve to private or local addresses are never requested", async () => {
    for (const addresses of [
      ["127.0.0.1"],
      ["10.1.2.3"],
      ["93.184.216.34", "192.168.1.5"],
      ["169.254.169.254"],
      ["100.64.0.1"],
      ["::1"],
      [],
    ]) {
      const restore = setPublicHostResolver(async () => addresses);
      let called = false;
      try {
        const run = await extractJobs(
          jsonBoard({
            list_url: "https://jobs.attacker.example/feed",
            pagination: { type: "none" },
            records_path: "",
            fields: { id: "id", title: "title" },
          }),
          async () => {
            called = true;
            return Response.json([]);
          },
        );
        expect(run.status).toBe("failed");
        expect(run.error?.code).toBe("UNSAFE_HOST");
      } finally {
        restore();
      }
      expect(called).toBe(false);
    }
    // Non-JSON-API providers keep the fixed allowlist and never use DNS here.
    await expect(
      requestAtsJson("https://jobs.attacker.example/feed", async () =>
        Response.json([]),
      ),
    ).rejects.toThrow("Unapproved ATS endpoint");
  });

  test("newest-first JSON API lists stop at a page of seen jobs and count the skipped pages", async () => {
    const requested: string[] = [];
    const result = await extractJobs(
      jsonBoard({
        list_url: "https://jobs.example.com/api/jobs",
        sort: "newest_first",
        pagination: {
          type: "page",
          page_param: "page",
          first_page: 1,
          page_size: 2,
          max_pages: 10,
        },
        records_path: "data",
        total_path: "count",
        fields: { id: "id", title: "title" },
      }),
      async (endpoint) => {
        requested.push(endpoint);
        const page = Number(new URL(endpoint).searchParams.get("page"));
        return Response.json({
          count: 10,
          data: [
            { id: `j${page * 2 - 1}`, title: "Role" },
            { id: `j${page * 2}`, title: "Role" },
          ],
        });
      },
      {
        greenhouseListingContext: async () => ({
          baseline: false,
          enabledRoleIds: new Set<string>(),
          listings: new Map([
            ["j3", { is_baseline: false, role_ids: [] }],
            ["j4", { is_baseline: false, role_ids: [] }],
          ]),
        }),
      },
    );
    expect(requested).toHaveLength(2);
    expect(result).toMatchObject({
      status: "success",
      snapshot_complete: false,
    });
    // 10 jobs at 2 per page = 5 pages; 2 read, 3 skipped.
    expect(result.incremental).toMatchObject({
      early_stopped: true,
      pages_skipped: 3,
    });
  });
  test("Capgemini country pages are detected as JSON API boards with the preset", () => {
    for (const [url, country] of [
      [
        "https://www.capgemini.com/in-en/careers/join-capgemini/job-search/?page=1&size=11&country_code=in-en",
        "in-en",
      ],
      ["https://www.capgemini.com/us-en/join-us/?country_code=us-en", "us-en"],
    ]) {
      const detected = detectBoard(url);
      expect(detected.status).toBe("supported");
      if (detected.status !== "supported") continue;
      expect(detected.config).toMatchObject({
        provider: "json_api",
        board_identifier: "capgemini-" + country,
        source_config: capgeminiPreset(country),
      });
      expect(detected.api_url).toBe(
        "https://cg-jobstream-api.azurewebsites.net/api/job-search?country_code=" +
          country,
      );
    }
    expect(
      detectBoard(
        "https://www.capgemini.com/in-en/careers/join-capgemini/job-search/?country_code=us-en",
      ).status,
    ).toBe("invalid");
  });
});

// HTML page (custom): careers pages read as plain HTML (JSON-LD or selectors).
test.describe("HTML page (custom) method", () => {
  let restoreResolver: () => void;
  test.beforeAll(() => {
    restoreResolver = setPublicHostResolver(async () => ["93.184.216.34"]);
  });
  test.afterAll(() => restoreResolver());
  const htmlBoard = (
    source_config: Record<string, unknown>,
    id = "acme-careers",
  ) => ({
    provider: "html_page" as const,
    board_identifier: id,
    api_region: "global" as const,
    source_config: {
      pagination: { type: "none", max_pages: 1 },
      ...source_config,
    } as unknown as HtmlPageConfig,
    id: randomUUID(),
    company_id: randomUUID(),
  });
  const html = (body: string, status = 200) =>
    new Response(body, {
      status,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  const robots = (text = "") =>
    new Response(text, { headers: { "content-type": "text/plain" } });
  const ld = (value: unknown) =>
    `<script type="application/ld+json">${JSON.stringify(value)}</script>`;
  const day = 86_400_000,
    iso = (daysAgo: number) =>
      new Date(Date.now() - daysAgo * day).toISOString().slice(0, 10);
  const posting = (id: string, title: string, extra: object = {}) => ({
    "@type": "JobPosting",
    title,
    url: `https://careers.acme.com/jobs/${id}`,
    datePosted: iso(1),
    jobLocation: {
      "@type": "Place",
      address: { addressLocality: "Pune", addressCountry: "IN" },
    },
    ...extra,
  });

  test("JSON-LD JobPosting lists are read from ItemList and @graph", async () => {
    const page = `<html><body>${ld({
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: [
        { "@type": "ListItem", position: 1, item: posting("101", "Designer") },
        { "@type": "ListItem", position: 2, item: posting("102", "Engineer") },
      ],
    })}${ld({ "@graph": [{ "@type": "Organization" }, posting("103", "Analyst")] })}</body></html>`;
    const result = await extractJobs(
      htmlBoard({ list_url: "https://careers.acme.com/jobs" }),
      async (url) => (url.endsWith("/robots.txt") ? robots() : html(page)),
    );
    expect(result).toMatchObject({
      status: "success",
      snapshot_complete: true,
      extracted: 3,
    });
    expect(result.jobs.map((job) => job.external_job_id)).toEqual([
      "101",
      "102",
      "103",
    ]);
    expect(result.jobs[0]).toMatchObject({
      title: "Designer",
      location_raw: "Pune, IN",
      source_job_url: "https://careers.acme.com/jobs/101",
      source_published_at: iso(1) + "T00:00:00.000Z",
    });
  });

  test("selector mode reads page-number paging and next links, and drops off-site links", async () => {
    const item = (id: string, title: string, href = `/jobs/${id}`) =>
      `<li class="job" data-id="${id}"><a class="link" href="${href}"><h3>${title}</h3></a><span class="loc">Remote</span><time datetime="${iso(2)}">x</time></li>`;
    const selectors = {
      item: "li.job",
      title: "h3",
      link: "a.link",
      location: ".loc",
      date: "time",
    };
    const requested: string[] = [];
    const paged = await extractJobs(
      htmlBoard({
        list_url: "https://www.acme.com/careers",
        mode: "selectors",
        selectors,
        pagination: {
          type: "page",
          page_param: "p",
          first_page: 1,
          max_pages: 5,
        },
      }),
      async (url) => {
        requested.push(url);
        if (url.endsWith("/robots.txt")) return robots();
        const p = new URL(url).searchParams.get("p");
        return html(
          p === "1"
            ? `<ul>${item("1", "One")}${item("2", "Two", "https://evil.example/jobs/2")}</ul>`
            : p === "2"
              ? `<ul>${item("3", "Three")}</ul>`
              : "<ul></ul>",
        );
      },
    );
    expect(paged.jobs.map((job) => job.external_job_id)).toEqual(["1", "3"]);
    expect(paged.jobs[0]).toMatchObject({
      location_raw: "Remote",
      source_job_url: "https://www.acme.com/jobs/1",
    });
    expect(requested.filter((url) => !url.endsWith("robots.txt"))).toEqual([
      "https://www.acme.com/careers?p=1",
      "https://www.acme.com/careers?p=2",
      "https://www.acme.com/careers?p=3",
    ]);
    // robots.txt is read once per host per run.
    expect(requested.filter((url) => url.endsWith("robots.txt"))).toHaveLength(
      1,
    );

    const linked = await extractJobs(
      htmlBoard({
        list_url: "https://www.acme.com/careers",
        mode: "selectors",
        selectors,
        pagination: {
          type: "next_link",
          next_link_selector: "a[rel=next]",
          max_pages: 5,
        },
      }),
      async (url) => {
        if (url.endsWith("/robots.txt")) return robots();
        return url.endsWith("/careers")
          ? html(
              `<ul>${item("1", "One")}</ul><a rel="next" href="/careers/2">Next</a>`,
            )
          : html(`<ul>${item("2", "Two")}</ul>`);
      },
    );
    expect(linked).toMatchObject({
      status: "success",
      snapshot_complete: true,
    });
    expect(linked.jobs.map((job) => job.external_job_id)).toEqual(["1", "2"]);
  });

  test("job IDs come from the link's last part, a pattern or an attribute", async () => {
    const page = `<div class="job" data-req="R-77"><a href="/careers/jobs/4521/apply?src=x">Role</a></div>`;
    const read = async (config: Record<string, unknown>) =>
      (
        await extractJobs(
          htmlBoard({
            list_url: "https://www.acme.com/careers",
            mode: "selectors",
            selectors: { item: ".job", title: "a", link: "a" },
            ...config,
          }),
          async (url) => (url.endsWith("/robots.txt") ? robots() : html(page)),
        )
      ).jobs.map((job) => job.external_job_id);
    expect(await read({ id_from: "url_path_last" })).toEqual(["4521"]);
    expect(
      await read({ id_from: "url_regex", id_regex: "jobs/(\\d+)" }),
    ).toEqual(["4521"]);
    expect(
      await read({ id_from: "attribute", id_attribute: "data-req" }),
    ).toEqual(["R-77"]);
  });

  test("relative and day-first dates are parsed; no date means the date is unknown", () => {
    const now = Date.UTC(2026, 11, 22, 10);
    expect(parseHtmlDate("Posted today", "relative", now)).toBe(
      "2026-12-22T00:00:00.000Z",
    );
    expect(parseHtmlDate("Yesterday", "relative", now)).toBe(
      "2026-12-21T00:00:00.000Z",
    );
    expect(parseHtmlDate("2 days ago", "relative", now)).toBe(
      "2026-12-20T00:00:00.000Z",
    );
    expect(parseHtmlDate("Posted 30+ days ago", "relative", now)).toBe(
      "2026-11-21T00:00:00.000Z",
    );
    expect(parseHtmlDate("05/11/2026", "dd/mm/yyyy", now)).toBe(
      "2026-11-05T00:00:00.000Z",
    );
    expect(parseHtmlDate("05/11/2026", "mm/dd/yyyy", now)).toBe(
      "2026-05-11T00:00:00.000Z",
    );
    expect(parseHtmlDate("3 Dec 2026", "d mmm yyyy", now)).toBe(
      "2026-12-03T00:00:00.000Z",
    );
    expect(parseHtmlDate("31/02/2026", "dd/mm/yyyy", now)).toBeNull();
    expect(parseHtmlDate(null, "relative", now)).toBeNull();
  });

  test("job pages are read only for unseen, role-matching jobs", async () => {
    const list = `<div class="job"><a href="/jobs/1">Designer</a></div><div class="job"><a href="/jobs/2">Accountant</a></div><div class="job"><a href="/jobs/3">Known designer</a></div>`;
    const details: string[] = [];
    const result = await extractJobs(
      htmlBoard({
        list_url: "https://www.acme.com/careers",
        mode: "selectors",
        selectors: { item: ".job", title: "a", link: "a" },
        detail: { enabled: true, use_jsonld: true },
      }),
      async (url) => {
        if (url.endsWith("/robots.txt")) return robots();
        if (url.endsWith("/careers")) return html(list);
        details.push(url);
        return html(
          ld({
            ...posting("1", "Designer"),
            description: "<p>Design things</p><img src=x onerror=alert(1)>",
            employmentType: "FULL_TIME",
            baseSalary: {
              "@type": "MonetaryAmount",
              currency: "INR",
              value: { minValue: 100, maxValue: 200, unitText: "YEAR" },
            },
          }),
        );
      },
      {
        needsPostingDate: async (job) =>
          job.external_job_id !== "3" && /designer/i.test(job.title),
      },
    );
    expect(details).toEqual(["https://www.acme.com/jobs/1"]);
    const designer = result.jobs.find((job) => job.external_job_id === "1")!;
    expect(designer.description_html).toContain("Design things");
    expect(designer.description_html).not.toContain("onerror");
    expect(designer).toMatchObject({
      employment_type_raw: "FULL_TIME",
      source_published_at: iso(1) + "T00:00:00.000Z",
    });
    expect(designer.salary_raw).toContain("INR");
  });

  test("early stop on a newest-first list leaves the snapshot incomplete and counts skipped pages", async () => {
    const pages = [
      [posting("10", "New role")],
      [posting("9", "Seen one"), posting("8", "Seen two")],
      [posting("7", "Old")],
    ];
    const requested: string[] = [];
    const result = await extractJobs(
      htmlBoard({
        list_url: "https://careers.acme.com/jobs",
        sort: "newest_first",
        pagination: {
          type: "page",
          page_param: "page",
          first_page: 1,
          max_pages: 5,
        },
      }),
      async (url) => {
        if (url.endsWith("/robots.txt")) return robots();
        requested.push(url);
        const index = Number(new URL(url).searchParams.get("page")) - 1;
        return html(ld(pages[index] ?? []));
      },
      {
        greenhouseListingContext: async () => ({
          baseline: false,
          enabledRoleIds: new Set(["designer"]),
          listings: new Map([
            ["9", { is_baseline: false, role_ids: [] }],
            ["8", { is_baseline: false, role_ids: [] }],
          ]),
        }),
      },
    );
    expect(requested).toHaveLength(2);
    expect(result).toMatchObject({
      status: "success",
      snapshot_complete: false,
    });
    expect(result.incremental).toMatchObject({
      early_stopped: true,
      pages_skipped: 3,
    });
    expect(result.jobs.map((job) => job.external_job_id)).toEqual([
      "10",
      "9",
      "8",
    ]);
  });

  test("robots.txt disallow, private hosts and ATS-backed pages are refused clearly", async () => {
    const blocked = await extractJobs(
      htmlBoard({ list_url: "https://www.acme.com/careers" }),
      async (url) =>
        url.endsWith("/robots.txt")
          ? robots("User-agent: *\nDisallow: /careers")
          : html(ld(posting("1", "Role"))),
    );
    expect(blocked.status).toBe("failed");
    expect(blocked.error?.code).toBe("ROBOTS_DISALLOWED");

    const restore = setPublicHostResolver(async () => ["10.0.0.5"]);
    let called = false;
    try {
      const run = await extractJobs(
        htmlBoard({ list_url: "https://intranet.acme.com/careers" }),
        async () => {
          called = true;
          return html("");
        },
      );
      expect(run.error?.code).toBe("UNSAFE_HOST");
    } finally {
      restore();
    }
    expect(called).toBe(false);

    const tested = await testConnection(
      boardConfig(htmlBoard({ list_url: "https://www.acme.com/careers" })),
      async (url) =>
        url.endsWith("/robots.txt")
          ? robots()
          : html(
              `<p>Open roles</p><iframe src="https://job-boards.greenhouse.io/embed/job_board?for=acme"></iframe>`,
            ),
    );
    expect(tested.status).toBe("failed");
    expect(tested.suggestion).toMatchObject({
      provider: "greenhouse",
      board_identifier: "acme",
    });
    expect(tested.error_message).toBe(
      "This page uses Greenhouse; add it with that method instead.",
    );
  });

  test("a run recipe is written for every provider", () => {
    for (const provider of Object.keys(providers) as Provider[]) {
      const recipe = extractionMethods[provider].recipe;
      expect(recipe, provider).toBeTruthy();
      for (const key of [
        "list",
        "identity",
        "newness",
        "date",
        "details",
        "stop",
        "last24h",
      ] as const)
        expect(recipe[key].length, `${provider}.${key}`).toBeGreaterThan(1);
    }
    expect(extractionMethods.html_page.status).toBe("documented");
  });
});
