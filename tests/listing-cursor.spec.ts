import { test, expect } from "@playwright/test";
import { extractJobs, runBudget } from "../server/ats/extraction/engine.ts";
import { saveListingCursor } from "../server/sync/worker.ts";
import { detectBoard } from "../src/shared/ats.ts";

// Resumable listing (29 Dec 2026): a Workday board too large for one run
// carries on from a stored offset, and only the run that reaches the end of the
// list has a complete snapshot (the only kind that may close jobs).
const detected = detectBoard(
  "https://acme.wd1.myworkdayjobs.com/en-US/Careers",
);
if (detected.status !== "supported") throw Error("Workday link not detected");
const board = { ...detected.config, id: "board", company_id: "company" };
const TOTAL = 90;
function workday(delayMs: number, seen: number[]) {
  return async (_url: string, init?: RequestInit) => {
    const { offset, limit } = JSON.parse(String(init?.body));
    seen.push(offset);
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    const jobPostings = Array.from(
      { length: Math.max(0, Math.min(limit, TOTAL - offset)) },
      (_, i) => ({
        title: "Designer " + (offset + i),
        externalPath: `/job/Remote/Designer_R-${1000 + offset + i}`,
        // Older than 30 days: no detail request.
        postedOn: "Posted 30+ Days Ago",
        locationsText: "Remote",
      }),
    );
    return Response.json({ total: TOTAL, jobPostings });
  };
}

test("Workday has its own run budget, kept in one place", () => {
  expect(runBudget.workday?.maxDurationMs).toBeGreaterThan(60000);
  expect(runBudget.workday?.maxDurationMs).toBeLessThan(180000);
});

test("a budget stop stores a cursor and the next run carries on to the end", async () => {
  const first: number[] = [];
  const one = await extractJobs(board, workday(150, first), {
    // A quarter is kept back: it stops after three pages, before a timeout.
    maxDurationMs: 600,
    resumable: true,
  });
  expect(one.cursor).toBeDefined();
  expect(one.cursor!.next_offset % 20).toBe(0);
  expect(one.cursor!.next_offset).toBeLessThan(TOTAL);
  // Incomplete: this run must not close jobs it did not reach.
  expect(one.snapshot_complete).toBe(false);
  expect(one.status).toBe("success");
  expect(one.cursor!.observed_ids).toHaveLength(one.cursor!.next_offset);

  const second: number[] = [];
  const two = await extractJobs(board, workday(1, second), {
    resume: one.cursor,
    resumable: true,
  });
  expect(second[0]).toBe(one.cursor!.next_offset);
  expect(two.cursor).toBeUndefined();
  expect(two.resumed_from).toBe(one.cursor!.next_offset);
  expect(two.snapshot_complete).toBe(true);
  // Every ID across both chunks, so closing sees the whole list.
  expect(new Set(two.observed_ids).size).toBe(TOTAL);
});

test("a resumed listing is incomplete when an earlier chunk had warnings", async () => {
  const run = await extractJobs(board, workday(1, []), {
    resume: { next_offset: 60, observed_ids: ["R-1000"], warning_count: 1 },
    resumable: true,
  });
  expect(run.snapshot_complete).toBe(false);
});

test("without resumable, a cursor is ignored and the listing starts at 0", async () => {
  const seen: number[] = [];
  const run = await extractJobs(board, workday(1, seen), {
    resume: { next_offset: 60, observed_ids: [], warning_count: 0 },
  });
  expect(seen[0]).toBe(0);
  expect(run.snapshot_complete).toBe(true);
  expect(run.cursor).toBeUndefined();
});

test("the worker stores a cursor, keeps it on failure and clears it at the end", async () => {
  const calls: { sql: string; values: unknown[] }[] = [];
  const db = {
    query: async (sql: string, values: unknown[]) => {
      calls.push({ sql, values });
      return { rows: [], rowCount: 0 };
    },
  } as never;
  const cursor = { next_offset: 40, observed_ids: ["a"], warning_count: 0 };
  await saveListingCursor(db, "b", { cursor, status: "success" }, false);
  await saveListingCursor(db, "b", { status: "failed" }, true);
  await saveListingCursor(db, "b", { status: "success" }, true);
  expect(calls).toHaveLength(2);
  expect(calls[0].sql).toMatch(/^insert into public.sync_listing_cursors/);
  expect(calls[0].values.slice(0, 2)).toEqual(["b", 40]);
  expect(calls[1].sql).toMatch(/^delete from public.sync_listing_cursors/);
});
