import assert from "node:assert/strict";
import test from "node:test";
import {
  AiLimitError,
  aiClassifierConfig,
  createOllamaClassifier,
  inHours,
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
  /graphic/i.test(text) ? [1, 0, 0] : /product/i.test(text) ? [0, 1, 0] : [0, 0, 1];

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
  assert.deepEqual(asked, [
    "same? Graphic Designer",
    "define Job title: Delivery Driver",
  ], "only the closest role is checked, and each new role is defined once");
});

test("Ollama: a no keeps the job unmatched", async () => {
  const classify = createOllamaClassifier(rules, options, async (url, init) => {
    const body = JSON.parse(String(init?.body));
    if (String(url).endsWith("/api/embed"))
      return json({ embeddings: body.input.map(vector) });
    const user = body.messages[1].content as string;
    return json({
      message: {
        content: user.includes("\nRole: ") ? '{"same":"no"}' : '{"definition":""}',
      },
    });
  });
  const answer = await classify(input("Graphic Designer"));
  assert.equal(answer.role_id, null);
  assert.equal(answer.new_role, null, "no definition, no suggestion");
  assert.match(answer.raw, /graphic-designer 1\.00 no/);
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
