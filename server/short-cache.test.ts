import assert from "node:assert/strict";
import test from "node:test";
import { shortCache } from "./short-cache.ts";

test("a kept answer is reused, then given at once while it refreshes", async () => {
  let calls = 0;
  const load = () =>
    new Promise<number>((r) => setTimeout(() => r(++calls), 20));
  assert.equal(await shortCache("t1", 30, load), 1);
  assert.equal(await shortCache("t1", 30, load), 1, "inside the time, reused");
  await new Promise((r) => setTimeout(r, 40));
  const started = Date.now();
  assert.equal(await shortCache("t1", 30, load), 1, "old answer at once");
  assert.ok(Date.now() - started < 15, "no wait for the new query");
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(
    await shortCache("t1", 30_000, load),
    2,
    "refreshed answer kept",
  );
  assert.equal(calls, 2);
});

test("a failed query is not kept", async () => {
  await assert.rejects(
    shortCache("t2", 1000, () => Promise.reject(new Error("x"))),
  );
  assert.equal(await shortCache("t2", 1000, async () => 5), 5);
});
