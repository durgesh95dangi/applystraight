import { testOrigin, testDatabasePort } from "./qa-env";
import { test, expect, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import {
  autoConnectBoard,
  detectCompanyBoard,
  missingBoards,
} from "../server/ats/auto-board";
import { validateImportRow } from "../server/imports/csv";
import {
  RETEST_MAX_ATTEMPTS,
  backfillWaitingBoards,
  retestDueBoards,
  waitingBoards,
} from "../server/ats/board-retest";
import { createSyncRepository } from "../server/sync/repository";

// Saving a company with a supported ATS link adds and tests its board.
const origin = testOrigin,
  db = new Pool({
    host: "127.0.0.1",
    port: testDatabasePort,
    user: "postgres",
    database: "postgres",
    password: process.env.DIRECTAPPLY_TEST_DB_PASSWORD,
  });
test.beforeEach(async () => {
  await db.query('delete from directapply_auth."rateLimit"');
});
test.afterAll(async () => {
  await db.end();
});
async function account(context: BrowserContext) {
  const email = `${randomUUID()}@example.test`,
    password = randomUUID() + "Aa1!";
  const signup = await context.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { email, password, name: "Auto board QA" },
  });
  expect(signup.status()).toBe(200);
  const { user } = await signup.json();
  await db.query(
    'update directapply_auth."user" set "emailVerified"=true,role=$1 where id=$2',
    ["admin", user.id],
  );
  expect(
    (
      await context.request.post("/api/auth/sign-in/email", {
        headers: { origin },
        data: { email, password },
      })
    ).status(),
  ).toBe(200);
  return user.id as string;
}
async function company(context: BrowserContext, data = {}) {
  const response = await context.request.post("/api/admin/companies", {
    headers: { origin },
    data: {
      name: `Auto board ${randomUUID()}`,
      website_url: `https://${randomUUID()}.example.com`,
      ...data,
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  return response.json();
}
const greenhouse = (jobs: number) => async () =>
  Response.json({
    jobs: Array.from({ length: jobs }, (_, i) => ({
      id: i + 1,
      title: `Engineer ${i + 1}`,
    })),
    meta: { total: jobs },
  });
const boardsOf = async (id: string) =>
  (
    await db.query(
      "select b.provider,b.board_identifier,b.connection_status,b.last_error_code,public.board_status(b.connection_status,b.last_tested_at,b.last_successful_test_at,s.last_fetch_ok_at,s.last_failed_at) status from public.company_boards b left join public.sync_board_settings s on s.board_id=b.id where b.company_id=$1",
      [id],
    )
  ).rows;
const runsOf = async (board: string) =>
  (
    await db.query(
      "select trigger_type,lane,status from public.sync_runs where board_id=$1 order by scheduled_at",
      [board],
    )
  ).rows;
// minutes: rounded minutes until the next retest (null: retries stopped).
const retestOf = async (board: string) =>
  ((
    await db.query(
      "select attempts,last_error_code,round(extract(epoch from next_at-clock_timestamp())/60)::int minutes from public.board_retests where board_id=$1",
      [board],
    )
  ).rows[0] ?? null) as {
    attempts: number;
    last_error_code: string | null;
    minutes: number | null;
  } | null;

test("detects the board from the careers link, then the website", () => {
  expect(
    detectCompanyBoard({
      careers_url:
        "https://springernature.wd3.myworkdayjobs.com/SpringerNatureCareers",
    })?.config,
  ).toMatchObject({
    provider: "workday",
    board_identifier: "springernature.wd3/springernature/SpringerNatureCareers",
  });
  expect(
    detectCompanyBoard({
      careers_url: "https://example.com/careers",
      website_url: "https://jobs.lever.co/acme",
    })?.config,
  ).toMatchObject({ provider: "lever", board_identifier: "acme" });
  expect(
    detectCompanyBoard({ careers_url: "https://example.com/careers" }),
  ).toBeNull();
});

test("a passing test adds the board as Verified, once", async ({ context }) => {
  const actor = await account(context),
    saved = await company(context),
    slug = `qa-${randomUUID().slice(0, 8)}`,
    urls = {
      ...saved,
      careers_url: `https://job-boards.greenhouse.io/${slug}`,
    };
  const first = await autoConnectBoard(db, actor, urls, greenhouse(3));
  expect(first).toMatchObject({
    status: "created",
    provider: "greenhouse",
    board_identifier: slug,
    test: { status: "connected", job_count: 3 },
  });
  expect(await boardsOf(saved.id)).toEqual([
    expect.objectContaining({ board_identifier: slug, status: "verified" }),
  ]);
  // Verified: its first fetch is queued on the priority lane, no click needed.
  expect(first).toMatchObject({ first_fetch: "queued" });
  expect("message" in first && first.message).toContain("first fetch queued");
  expect(
    await runsOf(first.status === "created" ? first.board_id! : ""),
  ).toEqual([
    { trigger_type: "initial_sync", lane: "priority", status: "pending" },
  ]);
  // Saving again changes nothing and never adds a second board.
  expect((await autoConnectBoard(db, actor, urls, greenhouse(3))).status).toBe(
    "exists",
  );
  expect(await boardsOf(saved.id)).toHaveLength(1);
  // Another company with the same link is not given the board.
  const other = await company(context);
  expect(
    (
      await autoConnectBoard(
        db,
        actor,
        { ...other, careers_url: urls.careers_url },
        greenhouse(3),
      )
    ).status,
  ).toBe("conflict");
  expect(await boardsOf(other.id)).toHaveLength(0);
  // A different link adds the new board and keeps the old one.
  const next = `qa-${randomUUID().slice(0, 8)}`;
  await autoConnectBoard(
    db,
    actor,
    { ...saved, careers_url: `https://job-boards.greenhouse.io/${next}` },
    greenhouse(1),
  );
  expect(
    (await boardsOf(saved.id)).map((b) => b.board_identifier).sort(),
  ).toEqual([slug, next].sort());
});

test("a failing test keeps the board as Not verified with the error", async ({
  context,
}) => {
  const actor = await account(context),
    saved = await company(context),
    slug = `qa-${randomUUID().slice(0, 8)}`;
  const result = await autoConnectBoard(
    db,
    actor,
    { ...saved, careers_url: `https://jobs.lever.co/${slug}` },
    async () => new Response("missing", { status: 404 }),
  );
  expect(result).toMatchObject({
    status: "created",
    test: { status: "failed" },
  });
  expect("message" in result && result.message).toContain("test failed");
  expect(await boardsOf(saved.id)).toEqual([
    expect.objectContaining({ status: "not_verified" }),
  ]);
  // A retest is planned 15 minutes out, and no fetch is queued.
  const board = result.status === "created" ? result.board_id! : "";
  expect(result).toMatchObject({ retest_in_minutes: 15 });
  expect(await retestOf(board)).toMatchObject({ attempts: 0, minutes: 15 });
  expect(await runsOf(board)).toEqual([]);
});

test("failed boards are retested on a backoff, and a pass queues the first fetch", async ({
  context,
}) => {
  const actor = await account(context),
    saved = await company(context),
    slug = `qa-${randomUUID().slice(0, 8)}`;
  const added = await autoConnectBoard(
    db,
    actor,
    { ...saved, careers_url: `https://job-boards.greenhouse.io/${slug}` },
    async () => new Response("missing", { status: 404 }),
  );
  const board = added.status === "created" ? added.board_id! : "";
  const enqueue = createSyncRepository(db).enqueue;
  const due = () =>
    db.query(
      "update public.board_retests set next_at=clock_timestamp()-interval '1 second' where board_id=$1",
      [board],
    );
  const failing = async () => new Response("missing", { status: 404 });
  // 15 min, then 1 h, then 6 h, then daily.
  for (const [attempts, minutes] of [
    [1, 60],
    [2, 360],
    [3, 1440],
    [4, 1440],
  ]) {
    await due();
    await retestDueBoards(db, failing, enqueue, { boardIds: [board] });
    expect(await retestOf(board)).toMatchObject({ attempts, minutes });
  }
  expect((await retestOf(board))!.last_error_code).toBe("NOT_FOUND");
  expect(await runsOf(board)).toEqual([]);
  // A pass: Verified, retest cleared, first fetch queued.
  await due();
  await retestDueBoards(db, greenhouse(2), enqueue, { boardIds: [board] });
  expect(await boardsOf(saved.id)).toEqual([
    expect.objectContaining({ status: "verified" }),
  ]);
  expect(await retestOf(board)).toBeNull();
  expect(await runsOf(board)).toEqual([
    { trigger_type: "initial_sync", lane: "priority", status: "pending" },
  ]);
  // Retries stop after the last attempt and keep the reason.
  const other = await company(context);
  const second = await autoConnectBoard(
    db,
    actor,
    {
      ...other,
      careers_url: `https://job-boards.greenhouse.io/qa-${randomUUID().slice(0, 8)}`,
    },
    failing,
  );
  const stuck = second.status === "created" ? second.board_id! : "";
  await db.query(
    "update public.board_retests set attempts=$2,next_at=clock_timestamp() where board_id=$1",
    [stuck, RETEST_MAX_ATTEMPTS - 1],
  );
  await retestDueBoards(db, failing, enqueue, { boardIds: [stuck] });
  expect(await retestOf(stuck)).toMatchObject({
    attempts: RETEST_MAX_ATTEMPTS,
    minutes: null,
    last_error_code: "NOT_FOUND",
  });
});

test("the backfill queues first fetches and plans retests for waiting boards", async ({
  context,
}) => {
  const actor = await account(context);
  const verifiedCompany = await company(context),
    failedCompany = await company(context);
  // Boards added before this change: tested, but nothing queued or planned.
  const verified = await autoConnectBoard(
    db,
    actor,
    {
      ...verifiedCompany,
      careers_url: `https://job-boards.greenhouse.io/qa-${randomUUID().slice(0, 8)}`,
    },
    greenhouse(1),
  );
  const failed = await autoConnectBoard(
    db,
    actor,
    {
      ...failedCompany,
      careers_url: `https://jobs.lever.co/qa-${randomUUID().slice(0, 8)}`,
    },
    async () => new Response("missing", { status: 404 }),
  );
  const ids = [verified, failed].map((r) =>
    r.status === "created" ? r.board_id! : "",
  );
  // As if never queued: the save-time run is cancelled (rows are never deleted).
  await db.query(
    "update public.sync_runs set status='cancelled',completed_at=clock_timestamp() where board_id=$1",
    [ids[0]],
  );
  await db.query("delete from public.board_retests where board_id=$1", [
    ids[1],
  ]);
  const listed = (await waitingBoards(db)).filter((row) =>
    ids.includes(row.board_id),
  );
  expect(listed.map((row) => [row.status, row.action]).sort()).toEqual([
    ["not_verified", "retest"],
    ["verified", "first_fetch"],
  ]);
  const done = await backfillWaitingBoards(
    db,
    createSyncRepository(db).enqueue,
    null,
    ids,
  );
  expect(done.every((row) => row.ok)).toBe(true);
  expect(await runsOf(ids[0])).toEqual([
    { trigger_type: "initial_sync", lane: "priority", status: "cancelled" },
    { trigger_type: "initial_sync", lane: "priority", status: "pending" },
  ]);
  expect(await retestOf(ids[1])).toMatchObject({ attempts: 0, minutes: 0 });
  // Nothing waits any more.
  expect(
    (await waitingBoards(db)).filter((row) => ids.includes(row.board_id)),
  ).toEqual([]);
});

test("an unknown link adds nothing, and the backfill lists missing boards", async ({
  context,
}) => {
  const actor = await account(context),
    plain = await company(context);
  expect(
    await autoConnectBoard(
      db,
      actor,
      { ...plain, careers_url: "https://example.com/careers" },
      greenhouse(1),
    ),
  ).toEqual({ status: "none" });
  expect(await boardsOf(plain.id)).toHaveLength(0);
  // A company saved before this change: link stored, no board.
  const slug = `qa-${randomUUID().slice(0, 8)}`,
    old = await company(context);
  const client = await db.connect();
  try {
    await client.query("begin");
    await client.query("select set_config('directapply.actor_id',$1,true)", [
      actor,
    ]);
    await client.query(
      "update public.companies set careers_url=$2 where id=$1",
      [old.id, `https://job-boards.greenhouse.io/${slug}`],
    );
    await client.query("commit");
  } finally {
    client.release();
  }
  expect(
    (await missingBoards(db)).find((row) => row.company.id === old.id),
  ).toMatchObject({
    provider: "greenhouse",
    board_identifier: slug,
    action: "create",
  });
});

test("saving a company through the API connects its board", async ({
  context,
}) => {
  await account(context);
  const slug = `qa-${randomUUID().slice(0, 8)}`;
  const saved = await company(context, {
    careers_url: `https://job-boards.greenhouse.io/${slug}`,
  });
  // The QA server fetches for real, so the test itself may pass or fail.
  expect(saved.ats_board).toMatchObject({
    status: "created",
    provider: "greenhouse",
    board_identifier: slug,
  });
  expect(await boardsOf(saved.id)).toHaveLength(1);
  // Editing other fields doesn't touch boards.
  const edited = await context.request.patch(
    `/api/admin/companies/${saved.id}`,
    {
      headers: { origin },
      data: { expected_version: saved.version, industry: "Software" },
    },
  );
  expect(edited.status()).toBe(200);
  expect((await edited.json()).ats_board).toBeUndefined();
});

test("CSV import rows with an ATS careers link carry the board", () => {
  const columns = {
    company_name: "Springer Nature",
    website_url: "https://www.springernature.com/",
    careers_url:
      "https://springernature.wd3.myworkdayjobs.com/SpringerNatureCareers",
  };
  const row = validateImportRow(
    columns,
    Object.fromEntries(Object.keys(columns).map((key) => [key, key])),
    0,
  );
  expect(row.board).toMatchObject({
    provider: "workday",
    board_name: "Springer Nature careers",
  });
});
