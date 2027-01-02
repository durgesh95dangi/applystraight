import assert from "node:assert/strict";
import test from "node:test";
import {
  AiLimitError,
  aiClassifierConfig,
  checkTechTitles,
  createOllamaClassifier,
  inHours,
  PENDING_DEFINITION,
  suggestionKey,
} from "./ai-classifier.ts";
import { compileRules } from "./title-tagging.ts";

const rules = compileRules([
  { id: "graphic-designer", name: "Graphic Designer", aliases: [] },
  { id: "product-designer", name: "Product Designer", aliases: [] },
]);
const input = (title: string) => ({ title, description: null, hint: [] });
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200 });
const options = {
  url: "http://ollama.test",
  model: "small",
  embedModel: "embed",
  threads: 1,
  minSimilarity: 0.5,
};
// Fake embeddings: one axis per kind of title.
const vector = (text: string) =>
  /graphic/i.test(text)
    ? [1, 0, 0]
    : /product/i.test(text)
      ? [0, 1, 0]
      : [0, 0, 1];

test("config: Ollama is the default, needs no key and has no daily cap", () => {
  const config = aiClassifierConfig({ ROLE_AI_CLASSIFIER: "on" });
  assert.equal(config.provider, "ollama");
  assert.equal(config.enabled, true);
  assert.equal(config.model, "qwen2.5:1.5b");
  assert.equal(config.threads, 1);
  assert.equal(config.dailyRequests, Number.POSITIVE_INFINITY);
  assert.deepEqual(config.backlogHours, [0, 7]);
  const claude = aiClassifierConfig({
    ROLE_AI_CLASSIFIER: "on",
    ROLE_AI_PROVIDER: "claude",
  });
  assert.equal(claude.enabled, false, "Claude still needs its key");
  assert.equal(aiClassifierConfig({}).enabled, false, "off unless turned on");
});

test("Ollama: a yes sets the role; no close role suggests a new one", async () => {
  const asked: string[] = [];
  const classify = createOllamaClassifier(rules, options, async (url, init) => {
    const body = JSON.parse(String(init?.body));
    if (String(url).endsWith("/api/embed"))
      return json({ embeddings: body.input.map(vector) });
    const user = body.messages[1].content as string;
    if (user.includes("\nRole: ")) {
      asked.push(`same? ${user.split("\nRole: ")[1]}`);
      return json({ message: { content: '{"same":"yes"}' } });
    }
    asked.push(`define ${user}`);
    return json({
      message: { content: '{"definition":"Delivers orders to customers."}' },
    });
  });
  const designer = await classify(input("Senior Graphic Designer (m/f/d)"));
  assert.equal(designer.role_id, "graphic-designer");
  assert.equal(designer.new_role, undefined);
  const driver = await classify(input("Delivery Driver (5356)"));
  assert.equal(driver.role_id, null, "no close role: never forced into one");
  assert.deepEqual(driver.new_role, {
    name: "Delivery Driver",
    definition: "Delivers orders to customers.",
  });
  await classify(input("Delivery Driver - Downtown Yakima, WA (7170)"));
  assert.deepEqual(
    asked,
    ["same? Graphic Designer", "define Job title: Delivery Driver"],
    "only the closest role is checked, and each new role is defined once",
  );
});

test("Ollama: a no keeps the job unmatched", async () => {
  const classify = createOllamaClassifier(rules, options, async (url, init) => {
    const body = JSON.parse(String(init?.body));
    if (String(url).endsWith("/api/embed"))
      return json({ embeddings: body.input.map(vector) });
    const user = body.messages[1].content as string;
    return json({
      message: {
        content: user.includes("\nRole: ")
          ? '{"same":"no"}'
          : '{"definition":""}',
      },
    });
  });
  const answer = await classify(input("Graphic Designer"));
  assert.equal(answer.role_id, null);
  assert.equal(answer.new_role, null, "no definition, no suggestion");
  assert.match(answer.raw, /graphic-designer 1\.00 no/);
});
test("Ollama: in the day a new role is saved without a definition call", async () => {
  const asked: string[] = [];
  const classify = createOllamaClassifier(
    rules,
    { ...options, defineNow: () => false },
    async (url, init) => {
      const body = JSON.parse(String(init?.body));
      if (String(url).endsWith("/api/embed"))
        return json({ embeddings: body.input.map(vector) });
      asked.push(body.messages[1].content);
      return json({ message: { content: '{"definition":"x"}' } });
    },
  );
  const driver = await classify(input("Delivery Driver"));
  assert.deepEqual(driver.new_role, {
    name: "Delivery Driver",
    definition: PENDING_DEFINITION,
  });
  assert.deepEqual(asked, [], "no model call for the definition");
});

test("Ollama: a title with a tech word is checked against a less close role", async () => {
  const asked: string[] = [];
  // 0.45 closeness: below the 0.5 floor, above it less the tech discount.
  const near = (text: string) =>
    /^graphic designer/i.test(text)
      ? [1, 0, 0]
      : /^product designer/i.test(text)
        ? [0, 1, 0]
        : [0.45, 0, Math.sqrt(1 - 0.45 ** 2)];
  const fetcher = async (url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    if (String(url).endsWith("/api/embed"))
      return json({ embeddings: body.input.map(near) });
    asked.push(body.messages[1].content);
    return json({ message: { content: '{"same":"no"}' } });
  };
  const classify = createOllamaClassifier(
    rules,
    { ...options, defineNow: () => false },
    fetcher,
  );
  await classify(input("Illustration Lead"));
  assert.equal(asked.length, 0, "no tech word: the 0.5 floor holds");
  await classify(input("UI Software Engineer"));
  assert.equal(asked.length, 1, "tech word: asked yes or no");
});

test("Ollama: not running stops the run quietly", async () => {
  const classify = createOllamaClassifier(rules, options, async () => {
    throw new TypeError("fetch failed");
  });
  await assert.rejects(classify(input("x")), AiLimitError);
});

test("quiet hours are read in India time", () => {
  // 20:00 UTC is 01:30 in India; 06:00 UTC is 11:30.
  assert.equal(inHours([0, 7], new Date("2026-12-30T20:00:00Z")), true);
  assert.equal(inHours([0, 7], new Date("2026-12-30T06:00:00Z")), false);
  assert.equal(inHours([22, 6], new Date("2026-12-30T17:00:00Z")), true);
});

test("suggestion key ignores case and punctuation", () => {
  assert.equal(
    suggestionKey("Motion  Designer!"),
    suggestionKey("motion designer"),
  );
});

test("title check: clear tech words import, weak titles follow the AI, no-word titles never import by themselves", async () => {
  const calls: { sql: string; params: unknown[] }[] = [];
  const db = {
    async query(sql: string, params: unknown[] = []) {
      calls.push({ sql, params });
      if (/from public\.job_listings l, en/.test(sql))
        return {
          rows: [
            {
              title_key: "kennel assistant",
              title: "Kennel Assistant",
              companies: ["c1"],
            },
            {
              title_key: "senior python developer",
              title: "Senior Python Developer",
              companies: ["c2"],
            },
            {
              title_key: "solutions engineer",
              title: "Solutions Engineer",
              companies: ["c3"],
            },
            {
              title_key: "talent partner",
              title: "Talent Partner",
              companies: ["c4"],
            },
          ],
        };
      return { rows: [], rowCount: 1 };
    },
  };
  const asked: string[] = [];
  const result = await checkTechTitles(db as never, {
    limit: 5,
    ask: async (title) => {
      asked.push(title);
      return title !== "Kennel Assistant";
    },
  });
  // The strong title is not asked; the weak one is asked first.
  assert.deepEqual(asked, [
    "Solutions Engineer",
    "Kennel Assistant",
    "Talent Partner",
  ]);
  const saved = Object.fromEntries(
    calls
      .filter((c) => /insert into public\.title_tech_checks/.test(c.sql))
      .map((c) => [c.params[0], { isTech: c.params[3], ai: c.params[4] }]),
  );
  assert.deepEqual(saved, {
    "senior python developer": { isTech: true, ai: null },
    "solutions engineer": { isTech: true, ai: true },
    "kennel assistant": { isTech: false, ai: false },
    "talent partner": { isTech: false, ai: true },
  });
  // Companies of the two tech titles are scanned again soon.
  const scans = calls
    .filter((c) => /company_sync_schedules/.test(c.sql))
    .map((c) => c.params[0]);
  assert.deepEqual(scans, [["c2"], ["c3"]]);
  assert.equal(result.tech, 2);
});
