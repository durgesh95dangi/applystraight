import assert from "node:assert/strict";
import test from "node:test";
import { createEventProxy } from "./event-proxy.ts";

const HOST = "https://posthog.test";

function recorder(answer: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const send = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return answer();
  }) as unknown as typeof fetch;
  return { calls, send };
}

const event = (path = "/api/s/i/v0/e/?ip=0&compression=gzip-js", init = {}) =>
  new Request(`https://applystraight.com${path}`, {
    method: "POST",
    headers: {
      "content-type": "text/plain",
      "user-agent": "Visitor browser",
      "cf-connecting-ip": "203.0.113.7",
      cookie: "better-auth.session_token=secret",
      authorization: "Bearer secret",
      "x-applystraight-aid": "random-id",
    },
    body: new Uint8Array([31, 139, 0, 255]),
    ...init,
  });

test("an event goes on unchanged, with the visitor's IP and browser only", async () => {
  const { calls, send } = recorder(() => Response.json({ status: 1 }));
  const answer = await createEventProxy(HOST, send)(event(), "/api/s/i/v0/e");
  assert.equal(answer.status, 200);
  assert.deepEqual(await answer.json(), { status: 1 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${HOST}/i/v0/e/?ip=0&compression=gzip-js`);
  assert.deepEqual(Object.fromEntries(calls[0].init.headers as Headers), {
    "content-type": "text/plain",
    "user-agent": "Visitor browser",
    "x-forwarded-for": "203.0.113.7",
    "x-real-ip": "203.0.113.7",
  });
  assert.deepEqual(
    [...new Uint8Array(calls[0].init.body as ArrayBuffer)],
    [31, 139, 0, 255],
  );
});

test("PostHog's cookies never reach the visitor", async () => {
  const { send } = recorder(
    () => new Response("{}", { headers: { "set-cookie": "ph=1" } }),
  );
  const answer = await createEventProxy(HOST, send)(event(), "/api/s/i/v0/e");
  assert.equal(answer.headers.get("set-cookie"), null);
});

test("nothing but events passes", async () => {
  const { calls, send } = recorder(() => new Response("{}"));
  const proxy = createEventProxy(HOST, send);
  for (const path of [
    "/api/s",
    "/api/s/flags",
    "/api/s/../x",
    "/api/s/static/a.js",
  ])
    assert.equal((await proxy(event(), path)).status, 404);
  const get = new Request("https://applystraight.com/api/s/i/v0/e/");
  assert.equal((await proxy(get, "/api/s/i/v0/e")).status, 405);
  const big = event(undefined, { body: new Uint8Array(1024 * 1024 + 1) });
  assert.equal((await proxy(big, "/api/s/i/v0/e")).status, 413);
  assert.equal(calls.length, 0);
});

test("one address can't flood it, and others still pass", async () => {
  const { send } = recorder(() => new Response("{}"));
  const proxy = createEventProxy(HOST, send);
  const statuses = new Set<number>();
  for (let i = 0; i < 1300; i++)
    statuses.add((await proxy(event(), "/api/s/i/v0/e")).status);
  assert.deepEqual([...statuses], [200, 429]);
  const other = event();
  other.headers.set("cf-connecting-ip", "203.0.113.8");
  assert.equal((await proxy(other, "/api/s/i/v0/e")).status, 200);
});

test("PostHog down gives 502, and without a host events are dropped", async () => {
  const { send } = recorder(() => Promise.reject(new Error("down")));
  const down = await createEventProxy(HOST, send)(event(), "/api/s/i/v0/e");
  assert.equal(down.status, 502);
  const off = await createEventProxy(null, send)(event(), "/api/s/i/v0/e");
  assert.equal(off.status, 204);
});
