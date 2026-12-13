import { test, expect } from "@playwright/test";
import { extractJobs } from "../server/ats/extraction/engine";
import { extractionPreview } from "../server/ats/extraction/preview";
const board = {
  provider: "greenhouse",
  api_region: "global",
  board_identifier: "example",
  id: "board",
  company_id: "company",
} as const;
test("Greenhouse maps source fields independently and exposes only safe preview fields", async () => {
  const payload = {
    id: 123,
    internal_job_id: 12,
    requisition_id: "R-1",
    title: "Engineer",
    content:
      "&lt;p&gt;Working &amp;amp; learning&lt;/p&gt;&lt;script&gt;hidden()&lt;/script&gt;",
    updated_at: "2026-01-01T02:00:00+02:00",
    location: { name: "Remote" },
    first_published: "2025-03-01T00:00:00Z",
    absolute_url: "https://example.com/careers/123",
    departments: [{ id: 1, name: "Engineering" }],
    offices: [{ name: "Main", location: "UK" }],
    language: "en",
    metadata: [{ name: "Team", value: "Tools" }],
    unused_private_field: "private-marker",
  };
  let calls = 0;
  const run = await extractJobs(board, async (endpoint, init) => {
    calls++;
    expect(endpoint).toBe(
      "https://boards-api.greenhouse.io/v1/boards/example/jobs?content=true",
    );
    expect(init.redirect).toBe("manual");
    return Response.json({
      jobs: [payload, { id: 2, title: "Student" }],
      meta: { total: 2 },
    });
  });
  expect(calls).toBe(1);
  expect(run).toMatchObject({
    status: "success",
    received: 2,
    extracted: 2,
    skipped: 0,
    snapshot_complete: true,
    http_status: 200,
  });
  expect(run.jobs[0]).toMatchObject({
    external_job_id: "123",
    source_internal_job_id: "12",
    source_published_at: "2025-03-01T00:00:00.000Z",
    source_updated_at: "2026-01-01T00:00:00.000Z",
    description_text: "Working & learning",
    description_html: payload.content,
    source_departments: payload.departments,
    source_offices: payload.offices,
    source_metadata: payload.metadata,
    raw_source_data: payload,
    apply_url: payload.absolute_url,
    source_language: "en",
    requisition_id: "R-1",
    salary_raw: null,
    workplace_type_raw: null,
    employment_type_raw: null,
  });
  expect(run.jobs[1]).toMatchObject({
    source_updated_at: null,
    source_published_at: null,
    source_job_url: null,
    source_metadata: null,
    description_text: null,
  });
  const preview = extractionPreview(run, "Example", "Main");
  expect(preview.jobs[0].metadata).toEqual([{ name: "Team", value: "Tools" }]);
  expect(JSON.stringify(preview)).not.toMatch(
    /hidden\(\)|description_html|private-marker|raw_source_data/,
  );
});
test("Capgemini country feed paginates and keeps indexing timestamps out of posting dates", async () => {
  const records = Array.from({ length: 100 }, (_, index) => ({
    id: `job-${index}`,
    title: `Capgemini role ${index}`,
    location: "Bengaluru",
    description: "<p>Role details</p>",
    updated_at: "2026-12-10T09:52:07.000Z",
    wp_url: null,
    apply_job_url: "https://careers.capgemini.com/apply/1",
    contract_type: "Permanent",
    status: "1",
    deleted_at: "",
    wp_deleted_at: "",
  }));
  const capgeminiBoard = {
    ...board,
    provider: "capgemini",
    board_identifier: "in-en",
  } as const;
  const requests: string[] = [];
  const run = await extractJobs(capgeminiBoard, async (endpoint) => {
    requests.push(endpoint);
    const page = new URL(endpoint).searchParams.get("page");
    return Response.json(
      page === "1"
        ? { count: 101, data: records }
        : {
            count: 101,
            data: [{ id: "job-final", title: "Final role", status: "1" }],
          },
    );
  });
  expect(requests).toEqual([
    "https://cg-jobstream-api.azurewebsites.net/api/job-search?country_code=in-en&page=1&size=100",
    "https://cg-jobstream-api.azurewebsites.net/api/job-search?country_code=in-en&page=2&size=100",
  ]);
  expect(run).toMatchObject({
    status: "success",
    extracted: 101,
    snapshot_complete: true,
  });
  expect(run.jobs[0]).toMatchObject({
    source_published_at: null,
    source_updated_at: null,
    apply_url: "https://careers.capgemini.com/apply/1",
    source_job_url: "https://careers.capgemini.com/apply/1",
    employment_type_raw: "Permanent",
  });
});
test("Capgemini US feed uses its locale country code independently", async () => {
  const run = await extractJobs(
    { ...board, provider: "capgemini", board_identifier: "us-en" },
    async (endpoint) => {
      expect(endpoint).toBe(
        "https://cg-jobstream-api.azurewebsites.net/api/job-search?country_code=us-en&page=1&size=100",
      );
      return Response.json({
        count: 1,
        data: [{ id: "us-job", title: "US Designer", status: "1" }],
      });
    },
  );
  expect(run).toMatchObject({ status: "success", extracted: 1 });
  expect(run.jobs[0].source_published_at).toBeNull();
});
test("invalid rows, optional fields and incomplete envelopes have explicit outcomes", async () => {
  const get = (data: unknown) =>
    extractJobs(board, async () => Response.json(data));
  expect(await get({ jobs: [], meta: { total: 0 } })).toMatchObject({
    status: "success",
    received: 0,
    extracted: 0,
    snapshot_complete: true,
  });
  expect(await get({ records: [] })).toMatchObject({
    status: "failed",
    received: null,
    snapshot_complete: false,
  });
  const run = await get({
    jobs: [
      null,
      { id: 3, title: " " },
      {
        id: 2,
        title: "Valid title",
        first_published: "2026-02-30T00:00:00Z",
        updated_at: "yesterday",
        absolute_url: "javascript:invalid",
        departments: [null, { name: "Tools" }],
        offices: false,
        location: 5,
      },
    ],
    meta: { total: 4 },
  });
  expect(run).toMatchObject({
    status: "partial",
    skipped: 2,
    received: 3,
    extracted: 1,
    snapshot_complete: false,
  });
  expect(run.jobs[0]).toMatchObject({
    source_job_url: null,
    source_updated_at: null,
    source_published_at: null,
    source_departments: [{ name: "Tools" }],
    source_offices: null,
    location_raw: null,
  });
  expect(run.warning_count).toBeGreaterThan(4);
  expect(await get({ jobs: [], meta: { total: 5 } })).toMatchObject({
    status: "partial",
    snapshot_complete: false,
  });
});
test("extraction failure classification, request limits and bounded retries", async () => {
  for (const [status, code, attempts] of [
    [401, "ACCESS_DENIED", 1],
    [403, "ACCESS_DENIED", 1],
    [404, "NOT_FOUND", 1],
    [429, "PROVIDER_RATE_LIMIT", 1],
    [503, "PROVIDER_ERROR", 2],
    [302, "REDIRECT_BLOCKED", 1],
    [206, "INVALID_RESPONSE", 1],
  ] as const) {
    let n = 0;
    const result = await extractJobs(board, async () => {
      n++;
      return new Response(null, {
        status,
        headers: status === 429 ? { "retry-after": "60" } : {},
      });
    });
    expect(result).toMatchObject({
      status: "failed",
      snapshot_complete: false,
      received: null,
      error: { code },
      http_status: status,
    });
    expect(n).toBe(attempts);
  }
  for (const [make, code] of [
    [
      () =>
        new Response("bad", {
          headers: { "Content-Type": "application/json" },
        }),
      "INVALID_JSON",
    ],
    [() => new Response("bad"), "INVALID_CONTENT_TYPE"],
    [() => Response.json({ jobs: ["x".repeat(250)] }), "RESPONSE_TOO_LARGE"],
    [
      () => {
        throw Error("network");
      },
      "NETWORK_ERROR",
    ],
  ] as const) {
    expect(
      (await extractJobs(board, async () => make(), { maxBytes: 128 })).error
        ?.code,
    ).toBe(code);
  }
  expect(
    (await extractJobs(board, () => new Promise(() => {}), { timeoutMs: 5 }))
      .error?.code,
  ).toBe("TIMEOUT");
  let count = 0;
  expect(
    (
      await extractJobs(board, async () =>
        ++count === 1
          ? new Response(null, { status: 429, headers: { "Retry-After": "0" } })
          : Response.json({ jobs: [] }),
      )
    ).status,
  ).toBe("success");
  expect(count).toBe(2);
  let called = false;
  await expect(
    extractJobs({ ...board, board_identifier: "../invalid" }, async () => {
      called = true;
      return Response.json({});
    }),
  ).rejects.toMatchObject({ code: "INVALID_IDENTIFIER" });
  expect(called).toBe(false);
});
test("large boards process full snapshots with independently bounded previews", async () => {
  const records = Array.from({ length: 1500 }, (_, i) => ({
    id: i + 1,
    title: "Engineer " + i,
    content: "<p>" + "Description ".repeat(185) + "</p>",
  }));
  const run = await extractJobs(board, async () =>
    Response.json({ jobs: records, meta: { total: 1500 } }),
  );
  expect(run).toMatchObject({
    status: "success",
    extracted: 1500,
    snapshot_complete: true,
  });
  const preview = extractionPreview(run, "Example", "Main");
  expect(preview.jobs.length).toBe(100);
  expect(Buffer.byteLength(JSON.stringify(preview))).toBeLessThan(520 * 1024);
  expect(Date.parse(preview.expires_at) - Date.now()).toBeLessThanOrEqual(
    300000,
  );
});

test("duplicate posting IDs cannot produce a complete snapshot or inflate counts", async () => {
  const run = await extractJobs(board, async () =>
    Response.json({
      jobs: [
        { id: 123, title: "First posting" },
        { id: "123", title: "Repeated posting" },
        { id: 456, title: "Another posting" },
      ],
      meta: { total: 3 },
    }),
  );
  expect(run).toMatchObject({
    status: "partial",
    snapshot_complete: false,
    received: 3,
    extracted: 2,
    skipped: 1,
    warning_count: 1,
  });
  expect(run.jobs.map((job) => job.external_job_id)).toEqual(["123", "456"]);
  expect(run.warnings[0]).toContain("duplicate");
});

test("record ceilings, broken transfers and hostile source descriptions remain incomplete or safe", async () => {
  const jobs = Array.from({ length: 10001 }, (_, i) => ({
    id: i + 1,
    title: "Job",
  }));
  const capped = await extractJobs(board, async () =>
    Response.json({ jobs, meta: { total: jobs.length } }),
  );
  expect(capped).toMatchObject({
    received: 10001,
    extracted: 10000,
    skipped: 1,
    status: "partial",
    snapshot_complete: false,
  });
  const transfer = await extractJobs(
    board,
    async () =>
      new Response('{"jobs":[', {
        headers: { "Content-Type": "application/json" },
      }),
  );
  expect(transfer).toMatchObject({
    status: "failed",
    snapshot_complete: false,
    error: { code: "INVALID_JSON" },
  });
  for (const content of [
    "<p>Readable</p><script>window.__qaExecuted=true</script>",
    '<img src=x onerror="window.__qaExecuted=true"><p>Readable</p>',
    '<iframe src="https://untrusted.example.com"></iframe><p>Readable</p>',
    '&lt;p onclick="bad()"&gt;Readable&lt;/p&gt;',
    "<style>body{display:none}</style><p>Readable</p>",
  ]) {
    const run = await extractJobs(board, async () =>
      Response.json({
        jobs: [
          {
            id: 1,
            title: "Safe",
            content,
            absolute_url: "javascript:window.__qaExecuted=true",
          },
        ],
      }),
    );
    expect(run.jobs[0].description_text).toBe("Readable");
    const preview = extractionPreview(run, "Safe", "Board");
    expect(preview.jobs[0].source_job_url).toBeNull();
    expect(preview.jobs[0].apply_url).toBeNull();
    expect(preview.jobs[0]).not.toHaveProperty("description_html");
    expect(preview.jobs[0]).not.toHaveProperty("raw_source_data");
  }
});
