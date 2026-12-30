// New jobs to the administrator's Telegram chat, on a throwaway database and a
// pretend Telegram: nothing real is sent. Run: npm run test:telegram
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import {
  parseTelegramSettings,
  sendNewJobs,
} from "../server/admin/telegram-jobs.ts";

const token = `123456:${"a".repeat(35)}`;
const settings = parseTelegramSettings(token, "42");
assert.equal(parseTelegramSettings(undefined, undefined), null);
assert.equal(parseTelegramSettings("YOUR_TOKEN", "YOUR_ID"), null);
assert.throws(() => parseTelegramSettings(token, "-10012345"), /private chat/);
assert.throws(() => parseTelegramSettings(token, "@channel"), /private chat/);
assert.throws(
  () => parseTelegramSettings("secret-text", "42"),
  (error) => !error.message.includes("secret-text"),
);

const root = await mkdtemp(join(tmpdir(), "directapply-telegram-"));
const password = randomBytes(24).toString("hex");
const port = 55471;
const db = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port,
  user: "postgres",
  password,
  persistent: false,
  authMethod: "scram-sha-256",
  autoRehydrateSymlinks: true,
  postgresFlags: ["-h", "127.0.0.1"],
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});
let owner, pool;

const company = randomUUID();
/** One listed job, or a held one with published: false. */
async function addJob(title, { published = true, applyUrl, ago = "0" } = {}) {
  const id = randomUUID();
  const url = applyUrl ?? `https://company.example/apply/${id}?a=1&b=2`;
  const client = await owner.connect();
  try {
    await client.query("begin");
    // Only the reading side is under test: triggers and foreign keys are off.
    await client.query("set local session_replication_role = replica");
    await client.query(
      `insert into public.jobs (
        id, company_id, source_provider, title_original, title_normalized,
        job_category_id, seniority_level, workplace_type, remote_eligibility,
        employment_type, contract_type, working_hours_type, salary_period,
        first_seen_at, last_seen_at, last_source_observed_at,
        normalization_version, normalization_status, normalization_warnings,
        matched_rule_ids, field_provenance, missing_fields, invalid_fields,
        data_quality_score, source_content_hash, normalized_content_hash,
        locations_hash, departments_hash, salary_hash, apply_url,
        source_status, visibility_status, effective_publication_valid, admin_blocked)
       values ($1, $2, 'manual', $3, $3, 'engineering', 'mid', 'onsite', 'unknown',
        'full_time', 'permanent', 'full_time', 'unknown',
        clock_timestamp() - $4::interval, clock_timestamp(), clock_timestamp(), 'v1', 'normalized', '[]',
        '{}', '{}', '{}', '{}', 90, repeat('a', 64), repeat('b', 64),
        repeat('c', 64), repeat('d', 64), repeat('e', 64), $5, 'active', $6, true, false)`,
      [id, company, title, ago, url, published ? "published" : "draft"],
    );
    await client.query(
      `insert into public.job_effective_values (
        job_id, title_normalized, normalized_role_id, job_category_id,
        seniority_level, workplace_type, employment_type, contract_type,
        remote_eligibility, data_quality_score, normalization_status,
        has_overrides, needs_review, data)
       values ($1, $2, 'frontend-developer', 'engineering', 'mid', 'onsite',
        'full_time', 'permanent', 'unknown', 90, 'normalized', false, false, $3)`,
      [
        id,
        title,
        {
          apply_url: url,
          description_text: `Text of ${id}`,
          locations: [{ city: "Pune", country: "India", country_code: "IN" }],
          departments_normalized: [],
          salary_ranges: [],
        },
      ],
    );
    await client.query(
      `insert into public.job_role_tags
        (job_id, role_id, title_clean, rule_status, rules_version, match_source)
       values ($1, 'frontend-developer', 'job', 'matched', 'v1', 'rule')`,
      [id],
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
  return id;
}

let sent = [];
let answer = () => Response.json({ ok: true });
const telegram = async (url, init) => {
  assert.equal(url, `https://api.telegram.org/bot${token}/sendMessage`);
  const body = JSON.parse(init.body);
  assert.equal(body.chat_id, "42");
  assert.ok(body.text.length <= 4096);
  const response = answer(body);
  if (response.ok) sent.push(body.text);
  return response;
};
const round = async () => {
  sent = [];
  return sendNewJobs({
    pool,
    origin: "https://example.test",
    settings,
    fetch: telegram,
    betweenMs: 0,
  });
};

try {
  await db.initialise();
  await db.start();
  const config = {
    host: "127.0.0.1",
    port,
    user: "postgres",
    password,
    database: "postgres",
  };
  owner = new Pool(config);
  await migrate(owner);
  pool = new Pool({ ...config, options: "-c role=directapply_server", max: 3 });
  for (const each of [owner, pool]) each.on("error", () => {});
  await owner.query("set session_replication_role = replica");
  await owner.query(
    `insert into public.companies (id, name, slug, website_url, created_by, status)
     values ($1, 'Fish & Chips <Labs>', 'fish', 'https://fish.example', $2, 'active')`,
    [company, randomUUID()],
  );
  await owner.query("set session_replication_role = origin");

  // Jobs found before the first round are never sent.
  await addJob("Old job", { ago: "1 hour" });
  assert.deepEqual(await round(), {
    sent: 0,
    messages: 0,
    refused: 0,
    stopped: null,
  });

  // One new job is one message, and is sent once.
  const first = await addJob("Engineer <C++> & more");
  const held = await addJob("Held job", { published: false });
  assert.equal((await round()).sent, 1);
  assert.match(sent[0], /^<b>Engineer &lt;C\+\+&gt; &amp; more<\/b>\n/);
  assert.match(sent[0], /Onsite, Pune, India/);
  assert.ok(sent[0].includes(`https://example.test/jobs/`));
  assert.ok(sent[0].includes(`/apply/${first}?a=1&amp;b=2"`));
  console.log(`Example message:\n${sent[0]}\n`);
  assert.equal((await round()).sent, 0);

  // A held job is sent when it gets published.
  await owner.query(
    `begin; set local session_replication_role = replica;
     update public.jobs set visibility_status = 'published' where id = '${held}';
     commit;`,
  );
  assert.equal((await round()).sent, 1);
  assert.match(sent[0], /Held job/);

  // Many together share messages; an unusable address stops nothing.
  for (let n = 1; n <= 23; n += 1) await addJob(`Busy job ${n}`);
  await addJob("Too long", {
    applyUrl: `https://company.example/${"x".repeat(2100)}`,
  });
  // Telegram is busy after the first message: the rest waits for a later round.
  answer = () =>
    sent.length
      ? Response.json(
          { description: "Too Many Requests", parameters: { retry_after: 7 } },
          { status: 429 },
        )
      : Response.json({ ok: true });
  let run = await round();
  assert.equal(run.stopped.retryAfter, 7);
  assert.equal(run.refused, 1);
  const before = run.sent;
  answer = () => Response.json({ ok: true });
  run = await round();
  assert.equal(before + run.sent, 23);
  assert.ok(run.messages <= 4);
  assert.equal((await round()).sent, 0);

  // Bot blocked, wrong chat or no answer: nothing is lost.
  await addJob("Waiting job");
  answer = () => Response.json({ description: "blocked" }, { status: 403 });
  assert.equal((await round()).stopped.status, 403);
  answer = () =>
    Response.json(
      { description: "Bad Request: chat not found" },
      { status: 400 },
    );
  assert.equal((await round()).stopped.status, 400);
  answer = () => {
    throw new Error("network");
  };
  assert.equal((await round()).stopped.status, null);
  answer = () => Response.json({ ok: true });
  assert.equal((await round()).sent, 1);

  // Two processes at once send each job once.
  await addJob("Shared job");
  sent = [];
  const same = () =>
    sendNewJobs({
      pool,
      origin: "https://example.test",
      settings,
      fetch: telegram,
      betweenMs: 0,
    });
  await Promise.all([same(), same()]);
  assert.equal(sent.length, 1);
  console.log("verify-telegram-jobs passed.");
} finally {
  await pool?.end();
  await owner?.end();
  await db.stop();
  await rm(root, { recursive: true, force: true });
}
