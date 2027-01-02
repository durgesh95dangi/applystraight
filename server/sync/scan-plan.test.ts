import test from "node:test";
import assert from "node:assert/strict";
import { planScan } from "./scan-plan.ts";
import { newJobWindow } from "../jobs/admission.ts";
import { extractJobs } from "../ats/extraction/engine.ts";
import { detectBoard } from "../../src/shared/ats.ts";

const now = Date.parse("2026-12-30T12:00:00Z");
const ago = (hours: number) => new Date(now - hours * 3_600_000);
const base = {
  now,
  scheduled: true,
  lastFetchOkAt: ago(24),
  lastFullReadAt: ago(24),
  openListings: 500,
  resuming: false,
  storedEtag: null,
  stateKey: "k",
};

test("each provider gets its own way of reading less", () => {
  const etag = { etag: '"a"', state_key: "k" };
  for (const provider of ["greenhouse", "ashby", "teamtailor"] as const) {
    assert.equal(planScan({ ...base, provider }).mode, "full");
    const plan = planScan({ ...base, provider, storedEtag: etag });
    assert.equal(plan.mode, "etag");
    assert.equal(plan.etag, '"a"');
    // Another role or rule version: the same list may mean something else.
    assert.equal(
      planScan({ ...base, provider, storedEtag: etag, stateKey: "x" }).mode,
      "full",
    );
  }
  const filter = planScan({ ...base, provider: "smartrecruiters" });
  assert.equal(filter.mode, "date_filter");
  assert.equal(filter.releasedAfter, ago(72).toISOString());
  assert.equal(
    planScan({ ...base, provider: "smartrecruiters", openListings: 80 }).mode,
    "full",
  );
  for (const provider of ["workday", "successfactors"] as const)
    assert.equal(planScan({ ...base, provider }).mode, "newest_first");
  for (const provider of ["lever", "workable", "bamboohr"] as const)
    assert.equal(planScan({ ...base, provider }).mode, "full");
});

test("a full list is read once, and never again to look for closed jobs", () => {
  const provider = "smartrecruiters" as const;
  const mode = (change: object) =>
    planScan({ ...base, provider, ...change }).mode;
  assert.equal(mode({ lastFullReadAt: ago(24 * 60) }), "date_filter");
  assert.equal(mode({ lastFullReadAt: null }), "full");
  assert.equal(mode({ scheduled: false }), "full");
  assert.equal(mode({ resuming: true }), "full");
});

test("the age limit is two days, and grows after a gap in scans", () => {
  const days = (at: Date | null) =>
    planScan({ ...base, provider: "lever", lastFetchOkAt: at })
      .maxNewJobAgeDays;
  assert.equal(days(ago(24)), 2);
  assert.equal(days(ago(72)), 4);
  assert.equal(days(ago(24 * 90)), 30);
  assert.equal(days(null), 2);
});

test("new job window", () => {
  const w = (at: string, options = {}) => newJobWindow(at, now, options);
  assert.equal(w("2026-12-29T13:00:00Z"), "inWindow");
  assert.equal(w("2026-12-28T11:00:00Z"), "outsideWindow");
  // A date without a time counts to the end of that day.
  assert.equal(w("2026-12-28"), "inWindow");
  assert.equal(w("2026-12-27"), "outsideWindow");
  // Judged on the day we first saw it, for a week.
  assert.equal(
    w("2026-12-26T12:00:00Z", { firstSeenAt: "2026-12-27T00:00:00Z" }),
    "inWindow",
  );
  assert.equal(
    w("2026-12-20T12:00:00Z", { firstSeenAt: "2026-12-21T00:00:00Z" }),
    "outsideWindow",
  );
  // Without a date: new when unseen, never again once known for a week.
  const undated = (firstSeenAt?: string) =>
    newJobWindow(null, now, { firstSeenAt });
  assert.equal(undated(), "unknownDate");
  assert.equal(undated("2026-12-28T12:00:00Z"), "unknownDate");
  assert.equal(undated("2026-11-29T12:00:00Z"), "outsideWindow");
  assert.equal(w("2026-12-24T12:00:00Z", { baseline: true }), "inWindow");
  assert.equal(w("2026-12-26T12:00:00Z", { maxAgeDays: 4 }), "inWindow");
});

const board = (url: string) => {
  const found = detectBoard(url);
  if (found.status !== "supported") throw new Error("not detected " + url);
  return { ...found.config, id: "board", company_id: "company" };
};
const context = (known: string[]) => async () => ({
  baseline: false,
  listings: new Map(
    known.map((id) => [id, { is_baseline: false, role_ids: [] }]),
  ),
  enabledRoleIds: new Set<string>(),
});
/** A Workday site: `posted[i]` is the list text of job i. */
const workday = (posted: string[], offsets: number[]) =>
  (async (_url: string, init: RequestInit) => {
    const { offset, limit } = JSON.parse(String(init.body));
    offsets.push(offset);
    return Response.json({
      total: posted.length,
      jobPostings: posted.slice(offset, offset + limit).map((postedOn, i) => ({
        title: "Engineer",
        externalPath: `/job/Pune/Engineer_R-${offset + i}`,
        postedOn,
      })),
    });
  }) as never;
const site = "https://acme.wd1.myworkdayjobs.com/Careers";
const ids = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, i) => "R-" + (from + i));

test("Workday stops at a page of known jobs, with old jobs pinned on top", async () => {
  const posted = [
    "Posted 19 Days Ago",
    "Posted 27 Days Ago",
    ...Array(18).fill("Posted Today"),
    ...Array(20).fill("Posted 3 Days Ago"),
    ...Array(160).fill("Posted 9 Days Ago"),
  ];
  const offsets: number[] = [];
  const run = await extractJobs(board(site), workday(posted, offsets), {
    stopWhenKnown: true,
    greenhouseListingContext: context(ids(5, 200)),
    needsDetail: async () => false,
  });
  assert.deepEqual(offsets, [0, 20]);
  assert.equal(run.newest_only, true);
  assert.equal(run.status, "success");
  assert.equal(run.snapshot_complete, false);
});

test("a list that is not newest first is read to the end", async () => {
  const posted = Array.from({ length: 100 }, (_, i) =>
    i % 3 ? "Posted 20 Days Ago" : "Posted 5 Days Ago",
  );
  const offsets: number[] = [];
  const run = await extractJobs(board(site), workday(posted, offsets), {
    stopWhenKnown: true,
    greenhouseListingContext: context(ids(0, 100)),
    needsDetail: async () => false,
  });
  assert.equal(offsets.length, 6);
  assert.equal(run.newest_only, false);
  assert.equal(run.snapshot_complete, true);
});

test("SmartRecruiters is asked only for recent jobs", async () => {
  const asked: URL[] = [];
  const run = await extractJobs(
    board("https://jobs.smartrecruiters.com/Acme"),
    (async (url: string) => {
      asked.push(new URL(url));
      return Response.json({ totalFound: 0, content: [] });
    }) as never,
    { releasedAfter: ago(72).toISOString(), resumable: true },
  );
  assert.equal(asked.length, 1);
  assert.equal(
    asked[0].searchParams.get("releasedAfter"),
    ago(72).toISOString(),
  );
  assert.equal(run.status, "success");
  assert.equal(run.newest_only, true);
  assert.equal(run.snapshot_complete, false);
});

test("304 only counts when we sent an ETag", async () => {
  const sent: (string | null)[] = [];
  const fetcher = (async (_url: string, init: RequestInit) => {
    sent.push(new Headers(init.headers).get("if-none-match"));
    return new Response(null, { status: 304 });
  }) as never;
  const ashby = board("https://jobs.ashbyhq.com/acme");
  const same = await extractJobs(ashby, fetcher, { etag: '"v1"' });
  assert.equal(same.unchanged, true);
  assert.equal(same.snapshot_complete, true);
  assert.equal(same.request_count, 1);
  const odd = await extractJobs(ashby, fetcher);
  assert.equal(odd.unchanged, undefined);
  assert.equal(odd.status, "failed");
  assert.deepEqual(sent, ['"v1"', null]);
});
