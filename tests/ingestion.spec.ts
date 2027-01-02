import { currentFixturePublication } from "./fixtures/providers";
import { testOrigin, testDatabasePort } from "./qa-env";
import {
  test,
  expect,
  type BrowserContext,
  type APIRequestContext,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Pool } from "pg";
import { createBoardRepository } from "../server/ats/repository";
import { createJobRepository } from "../server/jobs/repository";
import { createRunRepository } from "../server/jobs/runs";
import { createNormalizationRepository } from "../server/normalization/repository";
import { createIngestionService } from "../server/jobs/service";
import { AccessError } from "../server/security";
import { Normalizer } from "../server/normalization/engine";
import { initialSnapshot } from "../server/normalization/seeds";
import {
  canonical,
  hashes,
  mergeSource,
  validateJobForStorage,
} from "../server/jobs/content";
import type { NormalizationInput } from "../src/shared/normalization";
import type { CompanyBoard } from "../src/shared/ats";
import type { IngestionRun } from "../src/shared/jobs";
const origin = testOrigin,
  config = {
    host: "127.0.0.1",
    port: testDatabasePort,
    user: "postgres",
    database: "postgres",
    password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
  };
const db = new Pool(config),
  runtime = new Pool({ ...config, options: "-c role=directapply_server" });
test.beforeEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
  await db.query(
    "do $$begin if not exists(select 1 from pg_roles where rolname='directapply_ingestion_browser') then create role directapply_ingestion_browser nologin;end if;end$$",
  );
});
test.afterAll(async () => {
  await runtime.end();
  await db.end();
});
async function account(context: BrowserContext, role = "admin") {
  const email = randomUUID() + "@example.test",
    password = randomUUID() + "Aa1!";
  const response = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { name: "Ingestion QA", email, password },
  });
  expect(response.ok()).toBeTruthy();
  const { user } = await response.json();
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
    ).ok(),
  ).toBeTruthy();
  return user.id as string;
}
async function setup(
  context: BrowserContext,
  identifier = "preview-ingestion-" + randomUUID(),
) {
  const actor = await account(context),
    company = await context.request.post("/api/admin/companies", {
      headers: { origin },
      data: {
        name: "Ingestion " + randomUUID(),
        website_url: "https://ingestion-" + randomUUID() + ".example.com",
      },
    });
  expect(company.status()).toBe(201);
  const organization = await company.json();
  const repository = createBoardRepository(runtime);
  const board = await repository.write(
    actor,
    {
      company_id: organization.id,
      board_name: "QA import board",
      provider: "greenhouse",
      board_identifier: identifier,
      api_region: "global",
      board_url: "https://job-boards.greenhouse.io/" + identifier,
      is_enabled: true,
    },
    undefined,
    undefined,
    {
      provider: "greenhouse",
      board_identifier: identifier,
      status: "connected",
      job_count: 2,
      http_status: 200,
      response_time_ms: 1,
      tested_at: new Date().toISOString(),
      error_code: null,
      error_message: null,
    },
  );
  return { actor, board, organization };
}
const recentPostingDate = currentFixturePublication();
function source(
  board: CompanyBoard,
  external = "1",
  extra: Partial<NormalizationInput> = {},
): NormalizationInput {
  return {
    company_id: board.company_id,
    board_id: board.id,
    source_provider: board.provider,
    external_job_id: external,
    title: "Senior Product Designer",
    location_raw: "London; Berlin",
    description_html: "<p>Build software safely.</p><script>unsafe()</script>",
    source_departments: [{ name: "Engineering" }],
    salary_ranges_raw: [
      {
        min: 100000,
        max: 150000,
        currency: "USD",
        period: "annual",
        location: "London",
      },
    ],
    apply_url: "https://job-boards.greenhouse.io/qa/jobs/" + external,
    source_job_url: "https://job-boards.greenhouse.io/qa/jobs/" + external,
    source_published_at: recentPostingDate,
    source_updated_at: "2026-01-02T00:00:00Z",
    extracted_at: new Date().toISOString(),
    raw_source_data: { private_token: "private-source-only", id: external },
    ...extra,
  };
}
async function importDirect(
  board: CompanyBoard,
  actor: string,
  inputs: NormalizationInput[],
  normalizer?: Normalizer,
) {
  const engine =
      normalizer ??
      new Normalizer(
        (await createNormalizationRepository(runtime).configuration()).snapshot,
      ),
    runs = createRunRepository(runtime),
    { context, rejected } = await runs.start(board, actor);
  expect(rejected).toBe(false);
  await runs.metadata(context, {
    source_records_received: inputs.length,
    extracted_records: inputs.length,
    normalization_version: engine.version,
    snapshot_complete: true,
    duplicate_source_records: 0,
    warnings: [],
  });
  await createJobRepository(runtime).ingestJobs(context, inputs, engine);
  return runs.finish(context, "success");
}
async function rows(board: CompanyBoard) {
  return (
    await db.query(
      "select * from public.jobs where board_id=$1 order by external_job_id",
      [board.id],
    )
  ).rows;
}
const post = (request: APIRequestContext, path: string, data: unknown) =>
  request.post(path, { headers: { origin }, data });
test("canonical hashes ignore clocks and set ordering; source field presence distinguishes missing from removal", () => {
  expect(canonical({ b: [2, 1], a: 3 })).toBe(canonical({ a: 3, b: [1, 2] }));
  expect(canonical({ é: 1, Z: 2, a: 3 })).toBe('{"Z":2,"a":3,"é":1}');
  const normalizer = new Normalizer(initialSnapshot()),
    original: NormalizationInput = {
      company_id: randomUUID(),
      board_id: randomUUID(),
      source_provider: "greenhouse",
      external_job_id: "1",
      title: "Software Engineer",
      description_html: "<p>Known</p>",
      extracted_at: new Date().toISOString(),
    };
  const incoming = {
    ...original,
    description_html: null,
    extracted_at: new Date(Date.now() + 1).toISOString(),
  };
  expect(mergeSource(original, incoming).description_html).toBe(
    original.description_html,
  );
  expect(
    mergeSource(original, {
      ...incoming,
      source_field_presence: { description_html: "removed" },
    }).description_html,
  ).toBeNull();
  const a = hashes(original, normalizer.normalizeJob(original)),
    b = hashes(
      { ...original, extracted_at: "2026-11-29T00:00:00Z" },
      normalizer.normalizeJob(original),
    );
  expect(a.source_content_hash).toBe(b.source_content_hash);
  expect(a.normalized_content_hash).toBe(b.normalized_content_hash);
  expect(() =>
    validateJobForStorage(
      { ...normalizer.normalizeJob(original), validation_mode: "playground" },
      original,
      original.company_id!,
      original.board_id!,
      "greenhouse",
    ),
  ).toThrow();
});
test("only the apply deadline of the provider's own record is stored, and removed fields never mark a stored job as updated", async ({
  context,
}) => {
  const { actor, board } = await setup(context),
    raw = {
      application_deadline: "2027-01-04 22:59:59 UTC",
      private_token: "private-source-only",
    },
    first = source(board, "kept", { raw_source_data: raw }),
    again = () => ({ ...first, extracted_at: new Date().toISOString() });
  await importDirect(board, actor, [first]);
  const [job] = await rows(board);
  const payload = async () =>
    (
      await db.query(
        "select * from directapply_auth.job_source_payloads where job_id=$1",
        [job.id],
      )
    ).rows[0];
  expect((await payload()).raw_source_data).toEqual({
    application_deadline: raw.application_deadline,
  });
  // A record as saved before 29 Dec 2026: the whole provider record, a team, a
  // second id, and a hash that counted them.
  const client = await db.connect();
  try {
    await client.query("begin");
    await client.query("set local session_replication_role=replica");
    await client.query(
      "update public.jobs set source_content_hash=repeat('a',64),source_internal_job_id='77',contract_type='permanent',normalized_content_hash=repeat('b',64) where id=$1",
      [job.id],
    );
    await client.query(
      "insert into public.job_departments(job_id,kind,original_names,normalized_name) values($1,'team',array['Platform'],'Platform')",
      [job.id],
    );
    await client.query(
      "update public.jobs set departments_hash=repeat('c',64) where id=$1",
      [job.id],
    );
    await client.query(
      `update directapply_auth.job_source_payloads set raw_source_data=$2,payload_hash=repeat('d',64),source_content_hash=repeat('a',64),accepted_input=accepted_input||'{"teams_raw":["Platform"],"source_internal_job_id":"77"}' where job_id=$1`,
      [job.id, JSON.stringify({ ...raw, id: 77 })],
    );
    await client.query("commit");
  } finally {
    client.release();
  }
  expect(await importDirect(board, actor, [again()])).toMatchObject({
    updated_jobs: 0,
    normalization_only_updates: 1,
  });
  const [after] = await rows(board);
  expect(after.last_content_change_at).toEqual(job.last_content_change_at);
  expect(after).toMatchObject({
    contract_type: "unknown",
    working_hours_type: "unknown",
  });
  expect(
    (
      await db.query(
        "select kind from public.job_departments where job_id=$1",
        [job.id],
      )
    ).rows,
  ).toEqual([{ kind: "department" }]);
  const stored = await payload();
  expect(stored.raw_source_data).toEqual({
    application_deadline: raw.application_deadline,
  });
  expect(stored.accepted_input).not.toHaveProperty("teams_raw");
  expect(stored.accepted_input).not.toHaveProperty("source_internal_job_id");
  // Still unchanged on the next scan, and a real change still counts.
  expect(await importDirect(board, actor, [again()])).toMatchObject({
    updated_jobs: 0,
    unchanged_jobs: 1,
  });
  expect(
    await importDirect(board, actor, [
      { ...again(), description_html: "<p>New responsibilities.</p>" },
    ]),
  ).toMatchObject({ updated_jobs: 1 });
});
test("the clean-up of saved records changes nothing without --apply and keeps the apply deadline", async ({
  context,
}) => {
  const { actor, board } = await setup(context),
    raw = {
      application_deadline: "2027-01-04 22:59:59 UTC",
      private_token: "private-source-only",
    },
    input = source(board, "trim", { raw_source_data: raw });
  await importDirect(board, actor, [input]);
  const [job] = await rows(board);
  await db.query(
    "update directapply_auth.job_source_payloads set raw_source_data=$2,payload_hash=repeat('d',64),accepted_input=accepted_input||'{\"teams_raw\":[\"Platform\"]}' where job_id=$1",
    [job.id, JSON.stringify(raw)],
  );
  const run = (...args: string[]) =>
    promisify(execFile)(
      process.execPath,
      [
        "--experimental-strip-types",
        "scripts/trim-job-source-data.mjs",
        ...args,
      ],
      {
        env: {
          ...process.env,
          DATABASE_URL: `postgresql://postgres:${process.env.DIRECTAPPLY_TEST_DB_PASSWORD}@127.0.0.1:${testDatabasePort}/postgres`,
        },
      },
    );
  const payload = async () =>
    (
      await db.query(
        "select raw_source_data,accepted_input,payload_hash from directapply_auth.job_source_payloads where job_id=$1",
        [job.id],
      )
    ).rows[0];
  expect((await run()).stdout).toContain("nothing written");
  expect((await payload()).raw_source_data).toEqual(raw);
  await run("--apply");
  const trimmed = await payload();
  expect(trimmed.raw_source_data).toEqual({
    application_deadline: raw.application_deadline,
  });
  expect(trimmed.accepted_input).not.toHaveProperty("teams_raw");
  expect(
    await importDirect(board, actor, [
      { ...input, extracted_at: new Date().toISOString() },
    ]),
  ).toMatchObject({ unchanged_jobs: 1, updated_jobs: 0 });
  expect((await payload()).payload_hash).toBe(trimmed.payload_hash);
});
test("role admission previews and imports enabled design roles and updates known jobs when all roles are disabled", async ({
  context,
}) => {
  const { actor, board } = await setup(context);
  const fresh = currentFixturePublication();
  const postings = [
    ["UI/UX Designer", fresh],
    ["Senior Product Designer", fresh],
    ["Software Engineer", fresh],
    [
      "Product Designer",
      new Date(Date.parse(fresh) - 86_400_000).toISOString(),
    ],
    ["Product Designer", null],
  ].map(([title, first_published], i) => ({
    ...examplePosting(i + 1),
    title,
    first_published,
  }));
  const path = "/api/admin/boards/" + board.id + "/import";
  const service = createIngestionService(
    runtime,
    async () => ({ id: actor }),
    randomUUID(),
    async () =>
      Response.json({ jobs: postings, meta: { total: postings.length } }),
  );
  const call = async (dry: boolean) => {
    const response = await service(
      new Request(origin + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expected_version: board.version,
          ...(dry ? { dry_run: true } : {}),
        }),
      }),
      path,
    );
    expect(response.status).toBe(200);
    return response.json();
  };
  expect(await call(true)).toMatchObject({
    enabledRoles: 2,
    counts: { admit: 2, roleMismatch: 1, unknownDate: 1, outsideWindow: 1 },
  });
  expect(await rows(board)).toHaveLength(0);
  expect(await call(false)).toMatchObject({
    new_jobs: 2,
    excluded_records: 3,
    status: "completed",
  });
  const api = "/api/admin/intelligence";
  async function toggle(id: string, enabled: boolean) {
    const cfg = await (
      await context.request.get(api + "/configuration")
    ).json();
    const res = await context.request.patch(api + "/roles/" + id, {
      headers: { origin },
      data: { expected_version: cfg.version, import_enabled: enabled },
    });
    expect(res.status(), await res.text()).toBe(200);
  }
  try {
    await toggle("ui-ux-designer", false);
    await toggle("product-designer", false);
    postings[0].title = "Updated unrelated role";
    postings[0].first_published = null;
    postings.push({ ...postings[1], id: 6 });
    expect(await call(true)).toMatchObject({
      enabledRoles: 0,
      counts: { admit: 0, existing: 2 },
    });
    expect(await call(false)).toMatchObject({
      new_jobs: 0,
      updated_jobs: 1,
      unchanged_jobs: 1,
    });
    expect((await rows(board)).map((r) => r.external_job_id)).toEqual([
      "1",
      "2",
    ]);
    await toggle("software-engineer", true);
    expect(await call(false)).toMatchObject({ new_jobs: 1 });
  } finally {
    await toggle("software-engineer", false);
    await toggle("ui-ux-designer", true);
    await toggle("product-designer", true);
  }
});
test("active posting date excludes only unseen jobs and preserves existing updates", async ({
  context,
}) => {
  const { actor, board } = await setup(context);
  await importDirect(board, actor, [source(board, "existing")]);
  const day = 24 * 60 * 60 * 1000;
  const run = await importDirect(board, actor, [
    source(board, "existing", {
      title: "Updated role",
      source_published_at: null,
    }),
    source(board, "fresh", {
      source_published_at: currentFixturePublication(),
    }),
    source(board, "old", {
      source_published_at: new Date(
        Date.parse(currentFixturePublication()) - day,
      ).toISOString(),
    }),
    source(board, "unknown", { source_published_at: null }),
    source(board, "future", {
      source_published_at: new Date(Date.now() + day).toISOString(),
    }),
    source(board, "invalid", { source_published_at: "bad date" }),
    source(board, "date-only", {
      source_published_at: currentFixturePublication().slice(0, 10),
    }),
  ]);
  expect(run).toMatchObject({
    status: "completed",
    new_jobs: 2,
    updated_jobs: 1,
    excluded_records: 4,
    normalized_records: 3,
    snapshot_complete: true,
  });
  expect((await rows(board)).map((row) => row.external_job_id)).toEqual([
    "date-only",
    "existing",
    "fresh",
  ]);
});
test("atomic source upserts preserve identity, discovery, visibility and children across insert, unchanged, changed and stale imports", async ({
  context,
}) => {
  const { actor, board } = await setup(context),
    input = source(board),
    first = await importDirect(board, actor, [input]);
  expect(first).toMatchObject({ status: "completed", new_jobs: 1 });
  const before = (await rows(board))[0];
  expect(before).toMatchObject({
    visibility_status: "draft",
    source_status: "active",
    is_customer_eligible: false,
  });
  expect(before.description_html_sanitized).not.toContain("script");
  const childBefore = (
    await db.query(
      "select id from public.job_locations where job_id=$1 order by id",
      [before.id],
    )
  ).rows;
  expect(childBefore.length).toBe(2);
  expect(
    (
      await db.query(
        "select count(*)::int n from public.job_departments where job_id=$1",
        [before.id],
      )
    ).rows[0].n,
  ).toBe(1);
  const noop = await importDirect(board, actor, [
    { ...input, extracted_at: new Date().toISOString() },
  ]);
  expect(noop).toMatchObject({
    new_jobs: 0,
    unchanged_jobs: 1,
    updated_jobs: 0,
  });
  let after = (await rows(board))[0];
  expect(after.id).toBe(before.id);
  expect(after.first_seen_at).toEqual(before.first_seen_at);
  expect(after.last_content_change_at).toEqual(before.last_content_change_at);
  expect(+after.last_seen_at).toBeGreaterThanOrEqual(+before.last_seen_at);
  expect(
    (
      await db.query(
        "select id from public.job_locations where job_id=$1 order by id",
        [before.id],
      )
    ).rows,
  ).toEqual(childBefore);
  const changed = await importDirect(board, actor, [
    {
      ...input,
      title: "Staff Software Engineer",
      location_raw: "Paris",
      source_updated_at: "2026-02-01T00:00:00Z",
      extracted_at: new Date().toISOString(),
    },
  ]);
  expect(changed.updated_jobs).toBe(1);
  after = (await rows(board))[0];
  expect(after.first_seen_at).toEqual(before.first_seen_at);
  expect(after.title_normalized).toBe("Staff Software Engineer");
  const stale = await importDirect(board, actor, [
    { ...input, extracted_at: "2026-01-03T00:00:00Z" },
  ]);
  expect(stale.skipped_jobs).toBe(1);
  expect((await rows(board))[0].title_normalized).toBe(
    "Staff Software Engineer",
  );
  expect(
    (
      await db.query(
        "select count(*)::int n from directapply_auth.job_source_payloads where job_id=$1",
        [before.id],
      )
    ).rows[0].n,
  ).toBe(1);
  const list = await context.request.get(
    "/api/admin/jobs?company_id=" + board.company_id,
  );
  expect(list.status()).toBe(200);
  expect(JSON.stringify(await list.json())).not.toMatch(
    /private-source-only|raw_source_data|accepted_input|lease_token/,
  );
});
test("normalization version-only reruns update normalized fields without changing source discovery or content clocks", async ({
  context,
}) => {
  const { actor, board } = await setup(context),
    input = source(board);
  await importDirect(board, actor, [input]);
  const before = (await rows(board))[0];
  const snapshot = (
    await createNormalizationRepository(runtime).configuration()
  ).snapshot;
  const engine = new Normalizer({
    ...snapshot,
    rules: [
      ...snapshot.rules,
      {
        id: "qa-extra-title",
        category: "title_alias",
        raw_pattern: "Senior Software Engineer",
        match_type: "exact",
        normalized_output: { value: "Senior Backend Engineer" },
        priority: 999,
        is_active: true,
        case_sensitive: false,
        description: "QA deterministic version",
        created_at: "",
        updated_at: "",
      },
    ],
  } as typeof snapshot);
  // A distinct engine revision uses the same current rule snapshot number in this controlled fixture.
  Object.defineProperty(engine, "version", { value: engine.version + "-qa" });
  const run = await importDirect(
    board,
    actor,
    [{ ...input, extracted_at: new Date().toISOString() }],
    engine,
  );
  expect(run.normalization_only_updates).toBe(1);
  const after = (await rows(board))[0];
  expect(after.source_content_hash).toBe(before.source_content_hash);
  expect(after.last_content_change_at).toEqual(before.last_content_change_at);
  expect(after.first_seen_at).toEqual(before.first_seen_at);
});
test("per-board leases, abandoned-run recovery and database constraints protect concurrent imports", async ({
  context,
}) => {
  const { actor, board } = await setup(context),
    runs = createRunRepository(runtime),
    attempts = await Promise.all([
      runs.start(board, actor),
      runs.start(board, actor),
    ]);
  expect(attempts.filter((run) => !run.rejected)).toHaveLength(1);
  expect(attempts.filter((run) => run.rejected)).toHaveLength(1);
  const running = attempts.find((run) => !run.rejected)!.context;
  await db.query(
    "update public.job_ingestion_runs set lease_expires_at=now()-interval '1 second' where id=$1",
    [running.id],
  );
  const recovered = await runs.start(board, actor);
  expect(recovered.rejected).toBe(false);
  expect((await runs.get(running.id)).error_code).toBe("LEASE_EXPIRED");
  await runs.finish(recovered.context, "failed", {
    code: "QA",
    message: "Fixture cleanup",
  });
  await importDirect(board, actor, [source(board)]);
  const row = (await rows(board))[0];
  const client = await runtime.connect();
  try {
    await client.query("begin");
    await client.query("select set_config('directapply.actor_id',$1,true)", [
      actor,
    ]);
    await expect(
      client.query(
        "update public.jobs set first_seen_at=first_seen_at-interval '1 day' where id=$1",
        [row.id],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await client.query("rollback");
    await expect(
      client.query("delete from public.jobs where id=$1", [row.id]),
    ).rejects.toMatchObject({ code: "42501" });
  } finally {
    client.release();
  }
  for (const table of [
    "jobs",
    "job_locations",
    "job_departments",
    "job_salary_ranges",
    "job_ingestion_runs",
    "job_duplicate_candidates",
  ]) {
    expect(
      (
        await db.query(
          "select relrowsecurity enabled from pg_class where oid=$1::regclass",
          ["public." + table],
        )
      ).rows[0].enabled,
    ).toBe(true);
    expect(
      (
        await db.query(
          "select has_table_privilege('directapply_ingestion_browser',$1,'SELECT') allowed",
          ["public." + table],
        )
      ).rows[0].allowed,
    ).toBe(false);
  }
});
test("one failing record rolls back its relationships while other records commit with accurate partial counts", async ({
  context,
}) => {
  const { actor, board } = await setup(context);
  await db.query(
    "create function public.qa_ingestion_failure() returns trigger language plpgsql as $$begin if new.title_original='Staff UI/UX Designer' then raise exception 'fixture failure' using errcode='23514';end if;return new;end$$;create trigger qa_ingestion_failure before insert on public.jobs for each row execute function public.qa_ingestion_failure()",
  );
  try {
    const run = await importDirect(board, actor, [
      source(board, "good"),
      source(board, "bad", { title: "Staff UI/UX Designer" }),
      source(board, "bad-json", { raw_source_data: { invalid: "\u0000" } }),
    ]);
    expect(run).toMatchObject({
      status: "partial",
      new_jobs: 1,
      failed_jobs: 2,
      normalized_records: 3,
    });
    expect((await rows(board)).map((row) => row.external_job_id)).toEqual([
      "good",
    ]);
    expect(
      (
        await db.query(
          "select count(*)::int n from directapply_auth.job_source_payloads p join public.jobs j on j.id=p.job_id where j.board_id=$1",
          [board.id],
        )
      ).rows[0].n,
    ).toBe(1);
  } finally {
    await db.query(
      "drop trigger qa_ingestion_failure on public.jobs;drop function public.qa_ingestion_failure()",
    );
  }
});
test("cross-board duplicate candidates are conservative, same-company and never merged", async ({
  context,
}) => {
  const { actor, board } = await setup(context),
    identifier = "qa-second-" + randomUUID(),
    other = await createBoardRepository(runtime).write(
      actor,
      {
        company_id: board.company_id,
        board_name: "Second board",
        provider: "greenhouse",
        board_identifier: identifier,
        board_url: "https://job-boards.greenhouse.io/" + identifier,
        api_region: "global",
        is_enabled: true,
      },
      undefined,
      undefined,
      {
        provider: "greenhouse",
        board_identifier: identifier,
        status: "connected",
        job_count: 1,
        http_status: 200,
        response_time_ms: 1,
        tested_at: new Date().toISOString(),
        error_code: null,
        error_message: null,
      },
    );
  await importDirect(board, actor, [source(board)]);
  const run = await importDirect(other, actor, [source(other)]);
  expect(run.potential_duplicate_candidates).toBe(1);
  expect(
    (
      await db.query(
        "select count(*)::int n from public.jobs where company_id=$1",
        [board.company_id],
      )
    ).rows[0].n,
  ).toBe(2);
  const again = await importDirect(other, actor, [source(other)]);
  expect(again.potential_duplicate_candidates).toBe(0);
});
test("protected live and preview APIs record outcomes, reject browser job records and preserve existing jobs on failure", async ({
  context,
  browser,
}) => {
  const { board } = await setup(context),
    request = context.request;
  expect(
    (
      await post(request, "/api/admin/boards/" + board.id + "/import", {
        expected_version: board.version,
        jobs: [],
      })
    ).status(),
  ).toBe(400);
  const unauthorized = await browser.newContext({ baseURL: origin });
  try {
    expect((await unauthorized.request.get("/api/admin/jobs")).status()).toBe(
      401,
    );
    expect(
      (
        await post(
          unauthorized.request,
          "/api/admin/boards/" + board.id + "/import",
          { expected_version: board.version },
        )
      ).status(),
    ).toBe(401);
  } finally {
    await unauthorized.close();
  }
  const path = "/api/admin/boards/" + board.id + "/import",
    first = await post(request, path, { expected_version: board.version });
  expect(first.status()).toBe(200);
  const firstRun = await first.json();
  expect(firstRun.new_jobs).toBe(2);
  expect(firstRun.snapshot_complete).toBe(true);
  const repeated = await (
    await post(request, path, { expected_version: board.version })
  ).json();
  expect(repeated).toMatchObject({ new_jobs: 0, unchanged_jobs: 2 });
  const extracted = await (
      await post(request, "/api/admin/boards/" + board.id + "/extract", {
        expected_version: board.version,
      })
    ).json(),
    previewPath =
      "/api/admin/ingestion/previews/" + extracted.normalization_preview_id;
  expect(
    (
      await (
        await post(request, previewPath, {
          expected_normalization_version: "fake",
        })
      ).json()
    ).status,
  ).toBe("failed");
  const normalized = await (
    await post(
      request,
      "/api/admin/normalization/extractions/" +
        extracted.normalization_preview_id,
      {},
    )
  ).json();
  const imported = await (
    await post(request, previewPath, {
      expected_normalization_version: normalized.version,
    })
  ).json();
  expect(imported.unchanged_jobs).toBe(2);
  const stale = await (
    await post(request, path, { expected_version: board.version + 1 })
  ).json();
  expect(stale).toMatchObject({
    status: "failed",
    error_code: "STALE_VERSION",
  });
  expect(await rows(board)).toHaveLength(2);
  expect(
    (
      await request.get(
        "/api/admin/jobs?company_id=" +
          board.company_id +
          "&page_size=10&provider=greenhouse&source_status=active&visibility_status=draft&q=engineer",
      )
    ).status(),
  ).toBe(200);
  expect(
    (
      await request.get("/api/admin/jobs?sort=title;drop%20table%20jobs")
    ).status(),
  ).toBe(400);
  const dashboard = await (await request.get("/api/admin/dashboard")).json();
  const count = (await db.query("select count(*)::int total from public.jobs"))
    .rows[0].total;
  expect(dashboard.jobs.total).toBe(count);
  expect(dashboard.jobs.today_timezone).toBe("Asia/Kolkata");
});
test("administrator imports, repeats, views stored jobs and reviews manual history on desktop and mobile", async ({
  context,
  page,
}, info) => {
  const { board } = await setup(context);
  await page.goto("/admin/companies/" + board.company_id + "?tab=ats");
  await page
    .getByRole("button", { name: "Actions for QA import board" })
    .click();
  await page
    .getByRole("menuitem", { name: "Import Jobs", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Import jobs to PostgreSQL" }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Import Jobs", exact: true })
    .click();
  await expect(
    dialog.getByRole("heading", { name: "Import completed" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Import again" }).click();
  await expect(
    dialog.getByText("Unchanged jobs", { exact: true }).locator(".."),
  ).toContainText("2");
  await dialog.getByRole("button", { name: "Close import" }).click();
  await page.getByRole("tab", { name: "Jobs", exact: true }).click();
  await expect(
    page.getByRole("link", { name: /^Product Designer$/i }),
  ).toBeVisible();
  await page.getByLabel("Search title or company").fill("Product");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Stored jobs" }).getByRole("row"),
  ).toHaveCount(2);
  await page.getByRole("tab", { name: "Synchronization" }).click();
  await expect(
    page.getByRole("heading", { name: "Ingestion history" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /QA import board · completed/ })
    .first()
    .click();
  await expect(
    page.getByRole("region", { name: "Ingestion result" }),
  ).toBeVisible();
  for (const width of [1440, 768, 390, 320]) {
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
  }
  await page.goto("/admin/jobs?company_id=" + board.company_id);
  await expect(
    page.getByRole("heading", { name: "Jobs", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("columnheader", { name: "Data quality", exact: true })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("columnheader", { name: "Data quality", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Filters/ }).click();
  await expect(page.getByLabel("Company", { exact: true })).toHaveAttribute(
    "data-value",
    board.company_id,
  );
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp("company_id=" + board.company_id));
  await expect(
    page.getByRole("region", { name: "Stored jobs" }).getByRole("row"),
  ).toHaveCount(3);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({
      path: info.outputPath("step8-jobs-" + width + ".png"),
      fullPage: true,
    });
  }
});
test("missing optional source fields preserve reliable values while explicit removal replaces relationship rows", async ({
  context,
}) => {
  const { actor, board } = await setup(context),
    input = source(board);
  await importDirect(board, actor, [input]);
  const before = (await rows(board))[0];
  const missing = await importDirect(board, actor, [
    {
      ...input,
      description_html: null,
      location_raw: null,
      source_departments: null,
      salary_ranges_raw: undefined,
      extracted_at: new Date().toISOString(),
      source_field_presence: {
        description_html: "unavailable",
        location_raw: "invalid",
        source_departments: "unavailable",
        salary_ranges_raw: "unavailable",
      },
    },
  ]);
  expect(missing.unchanged_jobs).toBe(1);
  expect((await rows(board))[0].description_text).toBe(before.description_text);
  const removed = await importDirect(board, actor, [
    {
      ...input,
      description_html: null,
      description_text: null,
      source_departments: [],
      locations_raw: [],
      location_raw: null,
      salary_ranges_raw: [],
      extracted_at: new Date().toISOString(),
      source_field_presence: {
        description_html: "removed",
        source_departments: "removed",
        locations_raw: "removed",
        location_raw: "removed",
        salary_ranges_raw: "removed",
      },
    },
  ]);
  expect(removed.updated_jobs).toBe(1);
  expect((await rows(board))[0].description_text).toBeNull();
  expect(
    (
      await db.query(
        "select count(*)::int n from public.job_locations where job_id=$1",
        [before.id],
      )
    ).rows[0].n,
  ).toBe(0);
  expect(
    (
      await db.query(
        "select count(*)::int n from public.job_salary_ranges where job_id=$1",
        [before.id],
      )
    ).rows[0].n,
  ).toBe(0);
});
test("duplicate source IDs are counted once, validation skips unsafe identity, and chunk reauthorization preserves committed work", async ({
  context,
}) => {
  const { actor, board } = await setup(context),
    duplicate = await importDirect(board, actor, [
      source(board),
      source(board),
      source(board, "spoof", { company_id: randomUUID() }),
    ]);
  expect(duplicate).toMatchObject({
    new_jobs: 1,
    duplicate_source_records: 1,
    skipped_jobs: 2,
    normalized_records: 2,
    status: "partial",
  });
  const runs = createRunRepository(runtime),
    { context: run } = await runs.start(board, actor),
    engine = new Normalizer(
      (await createNormalizationRepository(runtime).configuration()).snapshot,
    );
  let checks = 0;
  await runs.metadata(run, {
    source_records_received: 101,
    extracted_records: 101,
    normalization_version: engine.version,
    snapshot_complete: true,
    duplicate_source_records: 0,
    warnings: [],
  });
  await expect(
    createJobRepository(runtime).ingestJobs(
      run,
      Array.from({ length: 101 }, (_, index) =>
        source(board, "chunk-" + index),
      ),
      engine,
      async () => {
        checks++;
        if (checks === 2) throw new Error("Revoked fixture session");
      },
    ),
  ).rejects.toThrow("Revoked fixture session");
  const result = await runs.finish(run, "success", {
    code: "ACCESS_CHANGED",
    message: "Access changed",
  });
  expect(result).toMatchObject({
    status: "partial",
    new_jobs: 100,
    normalized_records: 100,
  });
  expect(await rows(board)).toHaveLength(101);
});
test("partial, failed and empty source imports preserve jobs and preview authorization is actor-bound", async ({
  context,
  browser,
}) => {
  const { actor, board } = await setup(context),
    failed = await setup(context, "preview-failure-" + randomUUID());
  await importDirect(failed.board, failed.actor, [source(failed.board)]);
  const failure = await (
    await post(
      context.request,
      "/api/admin/boards/" + failed.board.id + "/import",
      { expected_version: failed.board.version },
    )
  ).json();
  expect(failure).toMatchObject({
    status: "failed",
    error_code: "PROVIDER_RATE_LIMIT",
    new_jobs: 0,
  });
  expect(await rows(failed.board)).toHaveLength(1);
  // Set up() signs in another admin; use its current actor for this preview.
  const extracted = await (
    await post(context.request, "/api/admin/boards/" + board.id + "/extract", {
      expected_version: board.version,
    })
  ).json();
  const other = await browser.newContext({ baseURL: origin });
  try {
    await account(other);
    expect(
      (
        await post(
          other.request,
          "/api/admin/ingestion/previews/" + extracted.normalization_preview_id,
          { expected_normalization_version: "fake" },
        )
      ).status(),
    ).toBe(410);
  } finally {
    await other.close();
  }
  const invalid = await importDirect(board, actor, [
    source(board, "invalid", { company_id: randomUUID() }),
    source(board, "valid"),
  ]);
  expect(invalid).toMatchObject({
    status: "partial",
    skipped_jobs: 1,
    new_jobs: 1,
  });
  const empty = await importDirect(board, actor, []);
  expect(empty).toMatchObject({
    status: "completed",
    new_jobs: 0,
    normalized_records: 0,
  });
  expect(await rows(board)).toHaveLength(1);
  expect((await rows(board))[0].source_status).toBe("active");
});
test("imports preserve platform visibility and existing publication timestamps", async ({
  context,
}) => {
  const { actor, board } = await setup(context),
    input = source(board);
  await importDirect(board, actor, [input]);
  const before = (await rows(board))[0],
    client = await db.connect();
  try {
    await client.query("begin");
    await client.query(
      "alter table public.jobs disable trigger guard_job_write",
    );
    await client.query(
      "update public.jobs set visibility_status='hidden',hidden_at='2026-11-01T00:00:00Z',published_at='2026-10-01T00:00:00Z',source_status='closed' where id=$1",
      [before.id],
    );
    await client.query(
      "alter table public.jobs enable trigger guard_job_write",
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
  await importDirect(board, actor, [
    {
      ...input,
      title: "Principal Software Engineer",
      extracted_at: new Date().toISOString(),
    },
  ]);
  const after = (await rows(board))[0];
  expect(after).toMatchObject({
    id: before.id,
    visibility_status: "hidden",
    source_status: "active",
    is_customer_eligible: false,
  });
  expect(after.published_at.toISOString()).toBe("2026-10-01T00:00:00.000Z");
  expect(after.hidden_at.toISOString()).toBe("2026-11-01T00:00:00.000Z");
  expect(after.first_seen_at).toEqual(before.first_seen_at);
});
test("durable global admission caps independent boards at two simultaneous runs", async ({
  context,
}) => {
  const first = await setup(context),
    second = await setup(context),
    third = await setup(context),
    runs = createRunRepository(runtime),
    a = await runs.start(first.board, first.actor),
    b = await runs.start(second.board, second.actor);
  try {
    expect(a.rejected).toBe(false);
    expect(b.rejected).toBe(false);
    const c = await runs.start(third.board, third.actor);
    expect(c.rejected).toBe(true);
    expect((await runs.get(c.context.id)).error_code).toBe(
      "INGESTION_CONCURRENCY_LIMIT",
    );
  } finally {
    await runs.finish(a.context, "failed", {
      code: "QA",
      message: "Fixture completed",
    });
    await runs.finish(b.context, "failed", {
      code: "QA",
      message: "Fixture completed",
    });
  }
});
test("the import service reauthorizes after empty or failed provider responses and enforces interactive bounds", async ({
  context,
}) => {
  const { actor, board } = await setup(context),
    secret = randomUUID();
  let revoked = false;
  const service = createIngestionService(
    runtime,
    async () => {
      if (revoked)
        throw new AccessError(403, "Administrator access revoked", actor);
      return { id: actor };
    },
    secret,
    async () => {
      revoked = true;
      return Response.json({ jobs: [] });
    },
  );
  const path = "/api/admin/boards/" + board.id + "/import",
    request = () =>
      new Request(origin + path, {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify({ expected_version: board.version }),
      });
  await expect(service(request(), path)).rejects.toMatchObject({ status: 403 });
  expect(await rows(board)).toHaveLength(0);
  const bounded = createIngestionService(
    runtime,
    async () => ({ id: actor }),
    secret,
    async () =>
      Response.json({
        jobs: Array.from({ length: 1001 }, (_, id) => ({
          id: id + 1,
          title: "Software Engineer",
        })),
      }),
  );
  const result = await bounded(request(), path);
  expect(await result.json()).toMatchObject({
    status: "failed",
    error_code: "INTERACTIVE_LIMIT",
    extracted_records: 1001,
    new_jobs: 0,
  });
  expect(await rows(board)).toHaveLength(0);
});

function examplePosting(id: number, revision = "original") {
  return {
    id,
    title: "Product Designer",
    location: { name: "London, UK" },
    departments: [{ name: "Engineering" }],
    offices: [],
    metadata: [],
    content: `<p>${revision} responsibilities for posting ${id}.</p>`,
    absolute_url: "https://job-boards.greenhouse.io/example/jobs/" + id,
    first_published: recentPostingDate,
    updated_at: "2026-01-02T00:00:00Z",
  };
}
function exampleImporter(board: CompanyBoard, actor: string) {
  let postings: ReturnType<typeof examplePosting>[] = [],
    requests = 0;
  const service = createIngestionService(
    runtime,
    async () => ({ id: actor }),
    randomUUID(),
    async () => {
      requests++;
      return Response.json({
        jobs: postings,
        meta: { total: postings.length },
      });
    },
  );
  return {
    requests: () => requests,
    async import(next: ReturnType<typeof examplePosting>[]) {
      postings = next;
      const path = "/api/admin/boards/" + board.id + "/import";
      const response = await service(
        new Request(origin + path, {
          method: "POST",
          headers: { origin, "Content-Type": "application/json" },
          body: JSON.stringify({ expected_version: board.version }),
        }),
        path,
      );
      expect(response.status).toBe(200);
      const result = (await response.json()) as IngestionRun;
      expect(result).toMatchObject({
        status: "completed",
        snapshot_complete: true,
        skipped_jobs: 0,
        failed_jobs: 0,
        normalization_only_updates: 0,
        duplicate_source_records: 0,
      });
      return result;
    },
  };
}

test("provided example: three repeated imports receive 325 records but store 115 unique jobs", async ({
  context,
}, info) => {
  const { actor, board } = await setup(context),
    importer = exampleImporter(board, actor);
  const first = await importer.import(
    Array.from({ length: 100 }, (_, index) => examplePosting(index + 1)),
  );
  expect(first).toMatchObject({
    source_records_received: 100,
    new_jobs: 100,
    updated_jobs: 0,
    unchanged_jobs: 0,
  });
  const originals = new Map(
    (await rows(board)).map((row) => [row.external_job_id, row]),
  );
  const second = await importer.import(
    Array.from({ length: 110 }, (_, index) =>
      examplePosting(index + 1, index < 10 ? "day-two" : "original"),
    ),
  );
  expect(second).toMatchObject({
    source_records_received: 110,
    new_jobs: 10,
    updated_jobs: 10,
    unchanged_jobs: 90,
  });
  expect(await rows(board)).toHaveLength(110);
  const third = await importer.import(
    Array.from({ length: 115 }, (_, index) =>
      examplePosting(
        index + 1,
        index < 10 ? "day-two" : index < 15 ? "day-three" : "original",
      ),
    ),
  );
  expect(third).toMatchObject({
    source_records_received: 115,
    new_jobs: 5,
    updated_jobs: 5,
    unchanged_jobs: 105,
  });
  const stored = await rows(board);
  expect(stored).toHaveLength(115);
  for (const row of stored) {
    const original = originals.get(row.external_job_id);
    if (original) {
      expect(row.id).toBe(original.id);
      expect(row.first_seen_at).toEqual(original.first_seen_at);
      expect(row.created_at).toEqual(original.created_at);
      expect(row.source_published_at).toEqual(original.source_published_at);
    }
    expect(row.visibility_status).toBe("draft");
    expect(row.source_status).toBe("active");
  }
  const history = await (
    await context.request.get("/api/admin/ingestions?board_id=" + board.id)
  ).json();
  expect(history.items.map((run: IngestionRun) => run.id).sort()).toEqual(
    [first.id, second.id, third.id].sort(),
  );
  const totals = history.items.reduce(
    (
      sum: {
        received: number;
        new_jobs: number;
        updated_jobs: number;
        unchanged_jobs: number;
      },
      run: IngestionRun,
    ) => ({
      received: sum.received + (run.source_records_received ?? 0),
      new_jobs: sum.new_jobs + run.new_jobs,
      updated_jobs: sum.updated_jobs + run.updated_jobs,
      unchanged_jobs: sum.unchanged_jobs + run.unchanged_jobs,
    }),
    { received: 0, new_jobs: 0, updated_jobs: 0, unchanged_jobs: 0 },
  );
  expect(totals).toEqual({
    received: 325,
    new_jobs: 115,
    updated_jobs: 15,
    unchanged_jobs: 195,
  });
  expect(totals.received - stored.length).toBe(210);
  expect(
    (
      await db.query(
        "select count(*)::int total from directapply_auth.job_source_payloads p join public.jobs j on j.id=p.job_id where j.board_id=$1",
        [board.id],
      )
    ).rows[0].total,
  ).toBe(115);
  expect(importer.requests()).toBe(3);
  await info.attach("provided-history-example.json", {
    body: JSON.stringify(
      {
        runs: [first, second, third],
        totals,
        stored_jobs: stored.length,
        redundant_insertions_avoided: 210,
        provider_requests: importer.requests(),
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
});

test("provided example: 1000 stored and 500 incoming yield 100 new, 40 updated, 360 unchanged and 1100 stored", async ({
  context,
}, info) => {
  const { actor, board } = await setup(context),
    importer = exampleImporter(board, actor);
  const baseline = await importer.import(
    Array.from({ length: 1000 }, (_, index) => examplePosting(index + 1)),
  );
  expect(baseline.new_jobs).toBe(1000);
  const originals = new Map(
    (await rows(board)).map((row) => [row.external_job_id, row]),
  );
  const incoming = [
    ...Array.from({ length: 400 }, (_, index) =>
      examplePosting(index + 1, index < 40 ? "updated-content" : "original"),
    ),
    ...Array.from({ length: 100 }, (_, index) => examplePosting(1001 + index)),
  ];
  const result = await importer.import(incoming);
  expect(result).toMatchObject({
    source_records_received: 500,
    extracted_records: 500,
    normalized_records: 500,
    new_jobs: 100,
    updated_jobs: 40,
    unchanged_jobs: 360,
  });
  const stored = await rows(board);
  expect(stored).toHaveLength(1100);
  const changed: string[] = [];
  for (const row of stored) {
    const original = originals.get(row.external_job_id);
    if (original) {
      expect(row.id).toBe(original.id);
      expect(row.first_seen_at).toEqual(original.first_seen_at);
      expect(row.created_at).toEqual(original.created_at);
      if (row.source_content_hash !== original.source_content_hash)
        changed.push(row.external_job_id);
      if (Number(row.external_job_id) > 400) {
        expect(row.last_seen_at).toEqual(original.last_seen_at);
        expect(row.last_ingestion_run_id).toBe(baseline.id);
      }
    }
    expect(row.source_status).toBe("active");
    expect(row.visibility_status).toBe("draft");
  }
  expect(changed.sort((a, b) => Number(a) - Number(b))).toEqual(
    Array.from({ length: 40 }, (_, index) => String(index + 1)),
  );
  expect(
    stored.filter((row) => !originals.has(row.external_job_id)),
  ).toHaveLength(100);
  expect(result.updated_jobs + result.unchanged_jobs).toBe(400);
  const listing = await (
    await context.request.get("/api/admin/jobs?company_id=" + board.company_id)
  ).json();
  expect(listing.total).toBe(1100);
  expect(listing.summary).toMatchObject({
    total: 1100,
    active: 1100,
    draft: 1100,
  });
  expect(
    (
      await db.query(
        "select count(*)::int total from directapply_auth.job_source_payloads p join public.jobs j on j.id=p.job_id where j.board_id=$1",
        [board.id],
      )
    ).rows[0].total,
  ).toBe(1100);
  expect(importer.requests()).toBe(2);
  await info.attach("provided-simulator-example.json", {
    body: JSON.stringify(
      {
        starting_jobs: 1000,
        incoming_jobs: 500,
        matched_existing_jobs: 400,
        changed_fraction_of_matches: 0.1,
        result,
        stored_jobs: stored.length,
        redundant_insertions_avoided: 400,
        unseen_existing_jobs_preserved: 600,
        provider_requests: importer.requests(),
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
});

test("Step 8 audit fixes update a changed department, preserve timestamp watermarks and reject changed empty boards", async ({
  context,
}) => {
  const { actor, board } = await setup(context),
    first = source(board, "audit", {
      source_departments: [{ name: "Alpha" }],
      raw_source_data: null,
    });
  await importDirect(board, actor, [first]);
  await importDirect(board, actor, [
    {
      ...first,
      source_departments: [{ name: "Beta" }],
      source_updated_at: "2026-03-01T00:00:00Z",
      extracted_at: new Date().toISOString(),
    },
  ]);
  const children = (
    await db.query(
      "select d.kind,d.normalized_name from public.job_departments d join public.jobs j on j.id=d.job_id where j.board_id=$1 order by d.kind",
      [board.id],
    )
  ).rows;
  expect(children).toEqual([{ kind: "department", normalized_name: "Beta" }]);
  await importDirect(board, actor, [
    {
      ...first,
      source_departments: [{ name: "Beta" }],
      source_updated_at: null,
      extracted_at: new Date().toISOString(),
    },
  ]);
  expect((await rows(board))[0].source_updated_at.toISOString()).toBe(
    "2026-03-01T00:00:00.000Z",
  );
  const service = createIngestionService(
    runtime,
    async () => ({ id: actor }),
    randomUUID(),
    async () => {
      await createBoardRepository(runtime).write(
        actor,
        { is_enabled: false },
        board.id,
        board.version,
      );
      return Response.json({ jobs: [] });
    },
  );
  const path = "/api/admin/boards/" + board.id + "/import";
  const run = await (
    await service(
      new Request(origin + path, {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify({ expected_version: board.version }),
      }),
      path,
    )
  ).json();
  expect(run).toMatchObject({ status: "failed", error_code: "BOARD_DISABLED" });
});
