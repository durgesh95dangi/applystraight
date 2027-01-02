import assert from "node:assert/strict";
import { test } from "node:test";
import { newJobMsLeft } from "./new-job.ts";

const now = Date.parse("2026-12-26T12:00:00Z");
const found = (msAgo: number) => new Date(now - msAgo).toISOString();
const HOUR = 3_600_000;

test("a job is new for exactly 24 hours after we found it", () => {
  assert.equal(newJobMsLeft(found(0), now), 24 * HOUR);
  assert.equal(newJobMsLeft(found(24 * HOUR - 1), now), 1);
  assert.equal(newJobMsLeft(found(24 * HOUR), now), 0);
  assert.equal(newJobMsLeft(found(13 * 24 * HOUR), now), 0);
});

test("a missing or unreadable date is not new", () => {
  for (const value of [null, undefined, "", "soon"])
    assert.equal(newJobMsLeft(value, now), 0);
});
