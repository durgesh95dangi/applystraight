// node --experimental-strip-types --test src/shared/period.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePeriod, periodRangeLabel, periodStart } from "./period.ts";

// India is UTC+05:30, so 00:00 India time is 18:30 UTC the day before.
const at = (iso: string) => new Date(iso);
const start = (period: Parameters<typeof periodStart>[0], now: string) =>
  periodStart(period, at(now))?.toISOString() ?? null;

test("today starts at 00:00 India time", () => {
  // Tue 29 Dec 2026, 17:00 India.
  assert.equal(
    start("today", "2026-12-29T11:30:00Z"),
    "2026-12-28T18:30:00.000Z",
  );
  // 00:10 India on the 29th is still 28 Dec in UTC.
  assert.equal(
    start("today", "2026-12-28T18:40:00Z"),
    "2026-12-28T18:30:00.000Z",
  );
  // 23:50 India on the 28th belongs to the 28th.
  assert.equal(
    start("today", "2026-12-28T18:20:00Z"),
    "2026-12-27T18:30:00.000Z",
  );
});

test("this week starts on Monday, also when today is Monday or Sunday", () => {
  // Tuesday 29 Dec → Monday 28 Dec.
  assert.equal(
    start("week", "2026-12-29T11:30:00Z"),
    "2026-12-27T18:30:00.000Z",
  );
  // Monday 28 Dec 09:00 India → that same Monday.
  assert.equal(
    start("week", "2026-12-28T03:30:00Z"),
    "2026-12-27T18:30:00.000Z",
  );
  // Sunday 3 Jan 2027 22:00 India → Monday 28 Dec 2026.
  assert.equal(
    start("week", "2027-01-03T16:30:00Z"),
    "2026-12-27T18:30:00.000Z",
  );
  // Monday 4 Jan 2027 00:05 India (still Sunday in UTC) → 4 Jan.
  assert.equal(
    start("week", "2027-01-03T18:35:00Z"),
    "2027-01-03T18:30:00.000Z",
  );
});

test("this month and this year start on the 1st and on 1 January", () => {
  assert.equal(
    start("month", "2026-12-29T11:30:00Z"),
    "2026-11-30T18:30:00.000Z",
  );
  assert.equal(
    start("year", "2026-12-29T11:30:00Z"),
    "2025-12-31T18:30:00.000Z",
  );
  // 1 Jan 2027 00:30 India is still 2026 in UTC: the new year has begun.
  assert.equal(
    start("year", "2026-12-31T19:00:00Z"),
    "2026-12-31T18:30:00.000Z",
  );
  assert.equal(
    start("month", "2026-12-31T19:00:00Z"),
    "2026-12-31T18:30:00.000Z",
  );
});

test("all time has no start; unknown values are refused", () => {
  assert.equal(periodStart("all"), null);
  assert.equal(parsePeriod(null), "all");
  assert.equal(parsePeriod(""), "all");
  assert.equal(parsePeriod("week"), "week");
  assert.equal(parsePeriod("decade"), null);
  assert.equal(parsePeriod("constructor"), null);
});

test("the range label names the days covered", () => {
  const now = at("2026-12-29T11:30:00Z");
  assert.equal(periodRangeLabel("all", now), "");
  assert.equal(periodRangeLabel("today", now), "Tue 29 Dec 2026");
  assert.equal(periodRangeLabel("week", now), "Mon 28 Dec – Tue 29 Dec 2026");
  assert.equal(periodRangeLabel("month", now), "Tue 1 Dec – Tue 29 Dec 2026");
  // On a Monday the week is one day.
  assert.equal(
    periodRangeLabel("week", at("2026-12-28T03:30:00Z")),
    "Mon 28 Dec 2026",
  );
});
