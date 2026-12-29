import assert from "node:assert/strict";
import test from "node:test";
import {
  AiLimitError,
  aiClassifierConfig,
  createGeminiClassifier,
  suggestionKey,
} from "./ai-classifier.ts";
import { compileRules } from "./title-tagging.ts";

const rules = compileRules([
  { id: "graphic-designer", name: "Graphic Designer", aliases: [] },
  { id: "product-designer", name: "Product Designer", aliases: [] },
]);
const input = (title: string) => ({ title, description: null, hint: [] });
const reply = (items: unknown) =>
  new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(items) }] } }],
    }),
    { status: 200 },
  );

test("config: Gemini needs its own key and defaults to the Flash alias", () => {
  const off = aiClassifierConfig({
    ROLE_AI_CLASSIFIER: "on",
    ROLE_AI_PROVIDER: "gemini",
    ANTHROPIC_API_KEY: "x",
  });
  assert.equal(off.enabled, false);
  assert.equal(off.keyName, "GEMINI_API_KEY");
  const on = aiClassifierConfig({
    ROLE_AI_CLASSIFIER: "on",
    ROLE_AI_PROVIDER: "gemini",
    GEMINI_API_KEY: "k",
  });
  assert.equal(on.enabled, true);
  assert.equal(on.model, "gemini-flash-latest");
  assert.equal(on.batchSize, 20);
  assert.equal(on.dailyRequests, 500);
});

test("Gemini: one request for a batch, answers matched by job number", async () => {
  let calls = 0;
  let sentKey = "";
  const classify = createGeminiClassifier(
    rules,
    "gemini-flash-latest",
    "secret",
    async (_url, init) => {
      calls++;
      sentKey = new Headers(init?.headers).get("x-goog-api-key") ?? "";
      return reply([
        {
          job: 2,
          role_id: "none",
          new_role_name: "Motion Designer",
          new_role_definition: "Designs animation for screens.",
        },
        { job: 1, role_id: "graphic-designer" },
        { job: 3, role_id: "made-up-role" },
      ]);
    },
  );
  const answers = await classify([
    input("Senior Graphic Designer"),
    input("Motion Designer"),
    input("Designer"),
    input("Missing"),
  ]);
  assert.equal(calls, 1);
  assert.equal(sentKey, "secret");
  assert.equal(answers[0].role_id, "graphic-designer");
  assert.equal(answers[0].new_role, null);
  assert.equal(answers[1].role_id, null);
  assert.deepEqual(answers[1].new_role, {
    name: "Motion Designer",
    definition: "Designs animation for screens.",
  });
  assert.equal(answers[2].role_id, null, "unknown role ids are ignored");
  assert.equal(answers[3].raw, "no answer");
});

test("Gemini: a 429 stops the run instead of failing", async () => {
  const classify = createGeminiClassifier(
    rules,
    "m",
    "k",
    async () => new Response("{}", { status: 429 }),
  );
  await assert.rejects(classify([input("x")]), AiLimitError);
});

test("suggestion key ignores case and punctuation", () => {
  assert.equal(
    suggestionKey("Motion  Designer!"),
    suggestionKey("motion designer"),
  );
});
