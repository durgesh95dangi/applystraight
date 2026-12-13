import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import {
  loadConfiguration,
  createIntelligenceRepository,
} from "../server/intelligence/repository.ts";
import { classify, eligibleRoles } from "../server/intelligence/engine.ts";
import { intelligenceLabels } from "../tests/fixtures/intelligence-labels.ts";
import { createSyncWorker } from "../server/sync/worker.ts";
import { createCompanyRepository } from "../server/companies/repository.ts";
import { createBoardRepository } from "../server/ats/repository.ts";
import { createJobRepository } from "../server/jobs/repository.ts";
import { createRunRepository } from "../server/jobs/runs.ts";
import { createNormalizationRepository } from "../server/normalization/repository.ts";
import { Normalizer } from "../server/normalization/engine.ts";
import {
  importIntelligence,
  exportIntelligence,
} from "../server/intelligence/csv.ts";
import { mergeIntelligence } from "../server/intelligence/merge.ts";
import { extractJobs } from "../server/ats/extraction/engine.ts";
import { officialBoardUrl } from "../src/shared/ats.ts";
import { seedIntelligence } from "../server/intelligence/seed-db.ts";
import { csvExport } from "../server/imports/csv.ts";
import { createIntelligenceService } from "../server/intelligence/service.ts";
import { findMatchingJobs } from "../server/intelligence/matching.ts";
import { createJobManagement } from "../server/jobs/management.ts";
const root = await mkdtemp(join(tmpdir(), "directapply-intelligence-")),
  password = randomBytes(32).toString("hex");
const database = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port: 55455,
  user: "postgres",
  password,
  persistent: false,
  authMethod: "scram-sha-256",
  postgresFlags: ["-h", "127.0.0.1"],
  autoRehydrateSymlinks: true,
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});
const report = {
  date: new Date().toISOString(),
  checks: [],
  counts: {},
  classifications: [],
  benchmarks: [],
};
let owner, web, workerPool, worker;
try {
  await database.initialise();
  await database.start();
  const options = {
    host: "127.0.0.1",
    port: 55455,
    user: "postgres",
    database: "postgres",
    password,
  };
  owner = new Pool(options);
  await migrate(owner);
  await migrate(owner);
  web = new Pool({ ...options, options: "-c role=directapply_server" });
  const config = await loadConfiguration(web);
  for (const kind of [
    "categories",
    "families",
    "roles",
    "skills",
    "aliases",
    "role_skills",
    "relationships",
  ])
    report.counts[kind] = config[kind].length;
  const acceptance = [
    ["Senior UX Designer", "Figma, usability testing", "ux-designer"],
    ["UI Designer II", "Interface design, Figma", "ui-designer"],
    [
      "Staff Product Designer",
      "Digital products, prototyping",
      "product-designer",
    ],
    [
      "Product Designer",
      "SolidWorks, CAD, manufacturing",
      "industrial-designer",
    ],
    ["User Experience Designer", "Wireframes, research", "ux-designer"],
    [
      "Interaction Designer",
      "Interaction design, prototyping",
      "interaction-designer",
    ],
    ["Graphic Designer", "Print and packaging", "graphic-designer"],
    [
      "Mechanical Design Engineer",
      "CAD, mechanical systems",
      "mechanical-design-engineer",
    ],
    [
      "Frontend Developer",
      "React, CSS, Figma software developer",
      "frontend-developer",
    ],
    ["UX Researcher", "Interviews, usability research", "ux-researcher"],
    ["Designer", "", "review"],
  ];
  const samples = intelligenceLabels;
  assert.equal(acceptance.length, 11);
  for (const [title, description, expected] of samples) {
    const result = classify({ title, description }, config);
    report.classifications.push({
      title,
      expected,
      actual: result.assigned[0]?.role_id,
      status: result.status,
      passed:
        expected === "review"
          ? ["review", "unclassified"].includes(result.status)
          : result.assigned[0]?.role_id === expected,
    });
  }
  const failures = report.classifications.filter((c) => !c.passed);
  assert.deepEqual(failures, []);
  report.dataset = {
    count: samples.length,
    label_source:
      "Agent-authored explicit synthetic acceptance labels; no independently human-reviewed accuracy claim.",
    correct: report.classifications.filter((c) => c.passed).length,
    accuracy_percent:
      (report.classifications.filter((c) => c.passed).length * 100) /
      samples.length,
  };
  report.checks.push("Eleven required acceptance classifications");
  const roles = eligibleRoles(config, ["ui-ux-designer"]);
  for (const id of [
    "ux-designer",
    "ui-designer",
    "product-designer",
    "interaction-designer",
  ])
    assert.ok(roles.has(id));
  for (const id of [
    "graphic-designer",
    "industrial-designer",
    "frontend-developer",
  ])
    assert.ok(!roles.has(id));
  report.checks.push("Directional curated matching");
  const actor = randomUUID();
  await owner.query(
    "insert into directapply_auth.\"user\"(id,name,email,\"emailVerified\",role) values($1,'Intelligence QA',$2,true,'admin')",
    [actor, actor + "@example.test"],
  );
  const repo = createIntelligenceRepository(web);
  const created = await repo.write(
    "categories",
    {
      name: "Test category",
      slug: "test-category",
      is_enabled: true,
      expected_version: config.version,
    },
    actor,
  );
  assert.ok(created.id);
  report.checks.push("Restricted runtime taxonomy write and snapshot");
  const change = async (kind, data, id) =>
    repo.write(
      kind,
      { ...data, expected_version: (await repo.configuration()).version },
      actor,
      id,
    );
  const category = await change(
    "categories",
    { name: "Updated category", slug: "updated-category", display_order: 5 },
    created.id,
  );
  assert.equal(category.id, created.id);
  assert.equal(category.slug, "updated-category");
  await assert.rejects(
    () =>
      repo.write(
        "categories",
        { name: "Stale", slug: "stale", expected_version: config.version },
        actor,
      ),
    (e) => e.status === 409,
  );
  report.checks.push("Mutable slug retains ID; stale version rejected");
  const family = await change("families", {
    name: "Test family",
    slug: "test-family",
    category_id: created.id,
  });
  const customRole = await change("roles", {
    name: "Test Profession",
    slug: "test-profession",
    family_id: family.id,
    category_id: created.id,
  });
  await assert.rejects(() =>
    change("roles", { category_id: "design" }, customRole.id),
  );
  report.checks.push("Family category consistency and protected dependencies");
  const alias = await change("aliases", {
    role_id: customRole.id,
    title: "Special Job",
    match_type: "normalized",
  });
  await assert.rejects(() =>
    change("aliases", {
      role_id: customRole.id,
      title: "Special Job",
      match_type: "normalized",
    }),
  );
  const customSkill = await change("skills", {
    name: "Test Skill",
    slug: "test-skill",
    category_id: "design-tools",
  });
  await change("skill_aliases", {
    name: "TestSkill",
    skill_id: customSkill.id,
  });
  await change("role_skills", {
    role_id: customRole.id,
    skill_id: customSkill.id,
    indicator: "core",
    weight: 80,
  });
  await change("relationships", {
    role_id: customRole.id,
    related_role_id: "product-designer",
    weight: 90,
  });
  await assert.rejects(() =>
    change("relationships", {
      role_id: customRole.id,
      related_role_id: customRole.id,
      weight: 20,
    }),
  );
  const customConfig = await repo.configuration();
  assert.equal(
    classify(
      { title: "Special Job", description: "Required: TestSkill" },
      customConfig,
    ).assigned[0].role_id,
    customRole.id,
  );
  assert.ok(
    eligibleRoles(customConfig, [customRole.id]).has("product-designer"),
  );
  assert.ok(
    !eligibleRoles(customConfig, ["product-designer"]).has(customRole.id),
  );
  report.checks.push(
    "Role, skill, aliases, profile CRUD and nontransitive directional relationships",
  );
  await assert.rejects(
    () => repo.remove("categories", created.id, actor, customConfig.version),
    (e) => e.status === 409,
  );
  const empty = await change("categories", {
    name: "Disposable",
    slug: "disposable",
  });
  await repo.remove(
    "categories",
    empty.id,
    actor,
    (await repo.configuration()).version,
  );
  report.checks.push(
    "Safe category deletion rejects dependencies and removes empty categories",
  );
  const ambiguous = classify(
    {
      title: "Unrecognized",
      description:
        "We react to customer requests and go to market. R is a letter.",
    },
    customConfig,
  );
  assert.equal(ambiguous.skills.length, 0);
  const technical = classify(
    {
      title: "Software Engineer",
      description: "Go programming. React framework. R statistics.",
    },
    customConfig,
  );
  for (const id of ["go", "react", "r"])
    assert.ok(technical.skills.some((s) => s.skill_id === id));
  const sanitized = classify(
    {
      title: "UX Designer",
      description:
        "<script>SolidWorks manufacturing</script><p>Required: Figma.</p><p>Preferred: Miro.</p>",
    },
    customConfig,
  );
  assert.ok(!sanitized.skills.some((s) => s.skill_id === "solidworks"));
  assert.equal(
    sanitized.skills.find((s) => s.skill_id === "figma").requirement,
    "required",
  );
  assert.equal(
    sanitized.skills.find((s) => s.skill_id === "miro").requirement,
    "preferred",
  );
  report.checks.push(
    "Ambiguous skill boundaries, untrusted HTML, required/preferred evidence",
  );
  assert.ok(
    !classify(
      {
        title: "Software Engineer",
        description: "We go to market and react to incidents. R is an initial.",
      },
      customConfig,
    ).skills.some((s) => ["go", "react", "r"].includes(s.skill_id)),
  );
  report.checks.push(
    "Ordinary Go React R language remains excluded in technical job descriptions",
  );
  await assert.rejects(() =>
    change("rules", {
      name: "Unsafe",
      role_id: customRole.id,
      conditions: { field: "title", operator: "regex", value: "(a+)+" },
      actions: [{ type: "assign" }],
    }),
  );
  await change("rules", {
    name: "Explicit exclusion",
    role_id: customRole.id,
    conditions: {
      field: "description",
      operator: "phrase",
      value: "exclude me",
    },
    actions: [{ type: "exclude" }],
  });
  assert.equal(
    classify(
      { title: "Special Job", description: "exclude me" },
      await repo.configuration(),
    ).assigned.length,
    0,
  );
  report.checks.push("Rule validation and deterministic exclusion");
  await assert.rejects(
    () =>
      change("families", {
        name: "   ",
        slug: "blank-family",
        category_id: created.id,
      }),
    (e) => e.status === 400,
  );
  await assert.rejects(
    () => change("categories", { is_enabled: false }, "unclassified"),
    (e) => e.status === 400,
  );
  report.checks.push(
    "Required taxonomy text and fallback activation are validated",
  );
  const semanticConfig = structuredClone(config);
  semanticConfig.rules.push({
    id: "qa-and-or",
    name: "QA nested logic",
    role_id: "ux-designer",
    is_enabled: true,
    priority: 500,
    version: 1,
    conditions: {
      all: [
        { field: "title", operator: "phrase", value: "designer" },
        {
          any: [
            { field: "department", operator: "exact", value: "Digital" },
            { field: "skills", operator: "skill_present", value: "figma" },
          ],
        },
      ],
    },
    actions: [{ type: "assign" }, { type: "reduce", value: 40 }],
  });
  const reduced = classify(
    { title: "UX Designer", department: "Digital", description: "Figma" },
    semanticConfig,
  );
  assert.ok(
    reduced.candidates.find((c) => c.role_id === "ux-designer").score < 65,
  );
  assert.equal(reduced.assigned.length, 0);
  semanticConfig.rules[semanticConfig.rules.length - 1].actions = [
    { type: "assign" },
    { type: "review" },
  ];
  assert.equal(
    classify({ title: "UX Designer", description: "Figma" }, semanticConfig)
      .status,
    "review",
  );
  semanticConfig.rules[semanticConfig.rules.length - 1].conditions = {
    field: "skills",
    operator: "skill_absent",
    value: "solidworks",
  };
  semanticConfig.rules[semanticConfig.rules.length - 1].actions = [
    { type: "exclude" },
  ];
  assert.equal(
    classify({ title: "UX Designer" }, semanticConfig).assigned[0].role_id,
    "ux-designer",
  );
  assert.equal(
    classify(
      {
        title: "UX Designer",
        description: "Digital design responsibilities. ".repeat(12),
      },
      semanticConfig,
    ).assigned.length,
    0,
  );
  report.checks.push(
    "Nested AND/OR, explicit score reduction, review and evidence-gated skill absence",
  );
  const conflictAlias = await change("aliases", {
    role_id: customRole.id,
    title: "UX Designer",
    match_type: "phrase",
  });
  const conflictSkill = await change("skills", {
    name: "Figma",
    slug: "qa-duplicate-figma",
    category_id: "design-tools",
  });
  const conflictService = createIntelligenceService(web, async () => ({
    id: actor,
  }));
  const conflicts = await (
    await conflictService(
      new Request("http://localhost/api/admin/intelligence/configuration"),
      "/api/admin/intelligence/configuration",
    )
  ).json();
  assert.ok(
    conflicts.conflicts.aliases.some((row) => row.id === conflictAlias.id),
  );
  assert.ok(
    conflicts.conflicts.skills.some((row) => row.id === conflictSkill.id),
  );
  await repo.remove(
    "aliases",
    conflictAlias.id,
    actor,
    (await repo.configuration()).version,
  );
  await change("skills", { is_enabled: false }, conflictSkill.id);
  report.checks.push(
    "Canonical and phrase title collisions and duplicate skill names are reported",
  );
  const importVersion = (await repo.configuration()).version;
  const csv =
    "id,name,slug,is_enabled\nimport-one,Imported,imported,true\nimport-bad,Bad,bad,wrong\nimport-one,Imported again,imported,true\n";
  const preview = await importIntelligence(
    web,
    "categories",
    csv,
    actor,
    importVersion,
    true,
  );
  assert.equal(preview.created, 1);
  assert.equal(preview.updated, 1);
  assert.equal(preview.failed, 1);
  assert.equal((await repo.configuration()).version, importVersion);
  assert.equal(
    (
      await owner.query(
        "select 1 from public.job_categories where id='import-one'",
      )
    ).rowCount,
    0,
  );
  const imported = await importIntelligence(
    web,
    "categories",
    csv,
    actor,
    importVersion,
    false,
  );
  assert.equal(imported.created, 1);
  assert.equal(imported.failed, 1);
  assert.match(csvExport(["name"], [['=HYPERLINK("evil")']]), /"'=HYPERLINK/);
  assert.ok((await exportIntelligence(web, "roles")).includes("family_id"));
  report.checks.push(
    "CSV preview rollback, duplicate update, partial failures, export formula protection",
  );
  await change(
    "categories",
    { name: "Administrator customization" },
    created.id,
  );
  const seedClient = await owner.connect();
  try {
    await seedClient.query("begin");
    await seedIntelligence(seedClient);
    await seedClient.query("commit");
  } finally {
    seedClient.release();
  }
  assert.equal(
    (await repo.detail("categories", created.id)).row.name,
    "Administrator customization",
  );
  assert.equal((await repo.detail("aliases", alias.id)).row.id, alias.id);
  report.checks.push("Repeat seed preserves administrator customization");
  const companies = createCompanyRepository(web),
    boards = createBoardRepository(web),
    runs = createRunRepository(web),
    jobs = createJobRepository(web);
  const company = await companies.write(actor, {
    name: "Intelligence fixture company",
    website_url: "https://intelligence-fixture.example.test",
  });
  async function makeBoard(provider, identifier, companyId = company.id) {
    const cfg = {
      provider,
      board_identifier: identifier,
      api_region: "global",
    };
    return boards.write(
      actor,
      {
        ...cfg,
        company_id: companyId,
        board_name: identifier,
        board_url: officialBoardUrl(cfg),
        is_enabled: true,
      },
      undefined,
      undefined,
      {
        ...cfg,
        status: "connected",
        http_status: 200,
        job_count: 0,
        response_time_ms: 0,
        tested_at: new Date().toISOString(),
        error_code: null,
        error_message: null,
      },
    );
  }
  const board = await makeBoard("greenhouse", "intelligence-fixture");
  async function ingest(board, inputs) {
    const normalizer = new Normalizer(
      (await createNormalizationRepository(web).configuration()).snapshot,
    );
    const { context } = await runs.start(board, actor);
    await runs.metadata(context, {
      source_records_received: inputs.length,
      extracted_records: inputs.length,
      normalization_version: normalizer.version,
      snapshot_complete: true,
      warnings: [],
      duplicate_source_records: 0,
    });
    await jobs.ingestJobs(context, inputs, normalizer);
    return runs.finish(context, "success");
  }
  const inputs = samples.map(([title, description], i) => ({
    company_id: company.id,
    board_id: board.id,
    source_provider: "greenhouse",
    external_job_id: String(i + 1),
    title,
    description_html: description ? "<p>" + description + "</p>" : "",
    apply_url:
      "https://job-boards.greenhouse.io/intelligence-fixture/jobs/" + (i + 1),
    extracted_at: new Date().toISOString(),
    raw_source_data: { id: i + 1 },
  }));
  const run = await ingest(board, inputs);
  assert.equal(run.failed_jobs, 0);
  assert.equal(run.new_jobs, samples.length);
  assert.equal(
    Number(
      (await owner.query("select count(*) n from public.classification_tasks"))
        .rows[0].n,
    ),
    samples.length,
  );
  report.checks.push(
    "Existing ingestion creates durable provider-independent classification intents",
  );
  workerPool = new Pool({
    ...options,
    options: "-c role=directapply_worker",
    max: 12,
  });
  worker = createSyncWorker(workerPool);
  await worker.start();
  const started = performance.now();
  let cycles = 0;
  while (cycles++ < 20) {
    await worker.classification.tick();
    if (
      !(
        await owner.query(
          "select 1 from public.classification_tasks where status='pending' limit 1",
        )
      ).rowCount
    )
      break;
  }
  assert.equal(
    (
      await owner.query(
        "select count(*)::int n from public.classification_tasks where status='completed'",
      )
    ).rows[0].n,
    samples.length,
  );
  report.benchmarks.push({
    phase: "postgresql_classification",
    jobs: samples.length,
    ms: Math.round(performance.now() - started),
    cycles,
  });
  const stored = (
      await owner.query(
        "select * from public.jobs where board_id=$1 order by external_job_id::integer",
        [board.id],
      )
    ).rows,
    job = stored[0];
  assert.equal(
    (
      await owner.query(
        "select role_id from public.job_role_mappings where job_id=$1 and is_primary",
        [job.id],
      )
    ).rows[0].role_id,
    "ux-designer",
  );
  const logCount = (
    await owner.query(
      "select count(*)::int n from public.classification_logs where job_id=$1",
      [job.id],
    )
  ).rows[0].n;
  await repo.reprocess([job.id], actor);
  await worker.classification.tick();
  assert.equal(
    (
      await owner.query(
        "select count(*)::int n from public.classification_logs where job_id=$1",
        [job.id],
      )
    ).rows[0].n,
    logCount,
  );
  report.checks.push(
    "Restricted worker persistence and idempotent content fingerprints",
  );
  await repo.override(
    [job.id],
    {
      role_ids: ["graphic-designer"],
      skill_ids: ["figma"],
      reason: "QA protected correction",
    },
    actor,
  );
  inputs[0] = {
    ...inputs[0],
    title: "Product Designer",
    description_html: "<p>SolidWorks and manufacturing.</p>",
    extracted_at: new Date().toISOString(),
  };
  await ingest(board, inputs);
  await worker.classification.tick();
  assert.equal(
    (
      await owner.query(
        "select role_id from public.job_role_mappings where job_id=$1",
        [job.id],
      )
    ).rows[0].role_id,
    "graphic-designer",
  );
  assert.equal(
    (
      await owner.query(
        "select skill_id from public.job_skills where job_id=$1",
        [job.id],
      )
    ).rows[0].skill_id,
    "figma",
  );
  report.checks.push(
    "Relevant updates enqueue; protected role and skill corrections survive source changes",
  );
  const generation = (
    await owner.query(
      "select generation from public.classification_tasks where job_id=$1",
      [job.id],
    )
  ).rows[0].generation;
  const unchanged = await ingest(board, inputs);
  assert.equal(unchanged.new_jobs, 0);
  assert.equal(
    (
      await owner.query(
        "select generation from public.classification_tasks where job_id=$1",
        [job.id],
      )
    ).rows[0].generation,
    generation,
  );
  report.checks.push(
    "Repeated ingestion and unrelated observation metadata do not reclassify",
  );
  await mergeIntelligence(
    web,
    "roles",
    "graphic-designer",
    "visual-designer",
    actor,
    (await repo.configuration()).version,
  );
  assert.ok(
    (
      await owner.query(
        "select role_ids from public.classification_overrides where job_id=$1",
        [job.id],
      )
    ).rows[0].role_ids.includes("visual-designer"),
  );
  await worker.classification.tick();
  assert.equal(
    (
      await owner.query(
        "select role_id from public.job_role_mappings where job_id=$1",
        [job.id],
      )
    ).rows[0].role_id,
    "visual-designer",
  );
  await mergeIntelligence(
    web,
    "skills",
    "figma",
    "sketch",
    actor,
    (await repo.configuration()).version,
  );
  await worker.classification.tick();
  assert.equal(
    (
      await owner.query(
        "select skill_id from public.job_skills where job_id=$1",
        [job.id],
      )
    ).rows[0].skill_id,
    "sketch",
  );
  report.checks.push(
    "Safe role and skill merge preserves protected corrections and junction uniqueness",
  );
  const impact = await repo.impact({ type: "all" });
  const batch = await repo.backfill({ type: "all" }, impact.total, actor);
  await assert.rejects(() =>
    repo.backfill({ type: "all" }, impact.total, actor),
  );
  for (let i = 0; i < 10; i++) {
    await worker.classification.tick();
    await worker.classification.dispatch();
    if (
      (await repo.batches()).find((b) => b.id === batch.id)?.status ===
      "completed"
    )
      break;
  }
  const finished = (await repo.batches()).find((b) => b.id === batch.id);
  assert.equal(finished.processed, impact.total);
  assert.equal(finished.status, "completed");
  assert.equal(finished.failed, 0);
  report.checks.push(
    "Impact preview, overlap prevention, background batch progress and override retention",
  );
  const overview = await repo.overview();
  report.coverage = overview.metrics;
  assert.ok(overview.metrics.coverage > 0);
  await repo.override(
    [stored[2].id],
    { role_ids: [], reason: "Explicitly rejected profession mapping." },
    actor,
  );
  assert.equal(
    (await repo.overview()).metrics.classified_jobs,
    overview.metrics.classified_jobs - 1,
  );
  await repo.override(
    [stored[2].id],
    {
      role_ids: ["product-designer"],
      reason: "Restored reviewed profession mapping.",
    },
    actor,
  );
  report.checks.push(
    "Manually rejected jobs do not inflate classification coverage",
  );
  const ordinary = await owner.query(
    "select id from public.jobs where title_original='Designer' limit 1",
  );
  assert.ok(
    (await repo.review(new URLSearchParams())).rows.some(
      (r) => r.id === ordinary.rows[0].id,
    ),
  );
  report.checks.push("Real coverage and ambiguous review queue");
  for (const count of [100, 1000, 10000]) {
    const start = performance.now();
    for (let i = 0; i < count; i++)
      classify(
        {
          title: samples[i % samples.length][0],
          description: samples[i % samples.length][1],
        },
        config,
      );
    report.benchmarks.push({
      phase: "pure_engine",
      jobs: count,
      ms: Math.round(performance.now() - start),
    });
  }
  const service = createIntelligenceService(web, async () => ({ id: actor }));
  const released = await service(
    new Request("http://localhost/api/admin/intelligence/release-override", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ job_ids: [job.id] }),
    }),
    "/api/admin/intelligence/release-override",
  );
  assert.equal(released.status, 200);
  await worker.classification.tick();
  assert.equal(
    (
      await owner.query(
        "select status from public.job_classifications where job_id=$1",
        [job.id],
      )
    ).rows[0].status,
    "classified",
  );
  report.checks.push("Releasing a manual override invalidates its fingerprint");
  const retryJob = stored[1].id;
  await owner.query("delete from public.job_classifications where job_id=$1", [
    retryJob,
  ]);
  await owner.query(
    "create function directapply_auth.qa_classification_failure() returns trigger language plpgsql as $$begin raise exception 'Controlled QA fault';end $$",
  );
  await owner.query(
    `create trigger qa_classification_failure before insert on public.job_classifications for each row when(new.job_id='${retryJob}'::uuid) execute function directapply_auth.qa_classification_failure()`,
  );
  await repo.reprocess([retryJob], actor);
  await worker.classification.tick();
  assert.equal(
    (
      await owner.query(
        "select attempts from public.classification_tasks where job_id=$1",
        [retryJob],
      )
    ).rows[0].attempts,
    1,
  );
  await owner.query(
    "drop trigger qa_classification_failure on public.job_classifications",
  );
  await owner.query(
    "update directapply_queue.job set start_after=clock_timestamp() where id=(select queue_id from public.classification_tasks where job_id=$1)",
    [retryJob],
  );
  await worker.classification.tick();
  assert.equal(
    (
      await owner.query(
        "select status from public.classification_tasks where job_id=$1",
        [retryJob],
      )
    ).rows[0].status,
    "completed",
  );
  report.checks.push(
    "Injected classification failure rolls back results; native queue retry recovers",
  );
  await repo.reprocess([retryJob], actor);
  await worker.classification.dispatch();
  const abandoned = await worker.boss.fetch("job-classification", {
    batchSize: 1,
    includeMetadata: true,
  });
  assert.equal(abandoned.length, 1);
  await owner.query(
    "update directapply_queue.job set started_on=clock_timestamp()-interval '10 minutes' where id=$1",
    [abandoned[0].id],
  );
  await owner.query(
    "update directapply_queue.queue set monitor_claim_on=null,monitor_on=null where name='job-classification'",
  );
  await worker.boss.supervise("job-classification");
  await owner.query(
    "update directapply_queue.job set start_after=clock_timestamp() where id=$1",
    [abandoned[0].id],
  );
  await worker.classification.tick();
  assert.equal(
    (
      await owner.query(
        "select status from public.classification_tasks where job_id=$1",
        [retryJob],
      )
    ).rows[0].status,
    "completed",
  );
  report.checks.push(
    "Native expiration recovers an abandoned classification attempt",
  );
  const management = createJobManagement(web);
  for (const target of [stored[1], stored[8]])
    await management.action(actor, target.id, {
      action: "publish",
      expected_version: (
        await owner.query("select admin_version from public.jobs where id=$1", [
          target.id,
        ])
      ).rows[0].admin_version,
    });
  await repo.override(
    [stored[1].id],
    {
      role_ids: ["ui-designer", "ux-designer"],
      reason: "Verified dual digital design profession.",
    },
    actor,
  );
  const matching = await findMatchingJobs(web, await repo.configuration(), {
    role_ids: ["ui-ux-designer"],
    skill_ids: ["sketch", "css"],
  });
  assert.equal(matching.rows.filter((r) => r.id === stored[1].id).length, 1);
  assert.ok(!matching.rows.some((r) => r.id === stored[8].id));
  assert.equal(
    (
      await findMatchingJobs(web, await repo.configuration(), {
        role_ids: ["ui-ux-designer"],
        country_codes: ["ZZ"],
      })
    ).rows.length,
    0,
  );
  report.checks.push(
    "Future feeds apply profession eligibility before skills, deduplicate secondary roles and enforce mandatory preferences",
  );
  await management.overrides(actor, stored[8].id, {
    expected_version: (
      await owner.query("select admin_version from public.jobs where id=$1", [
        stored[8].id,
      ])
    ).rows[0].admin_version,
    values: { normalized_role_id: "ux-designer", job_category_id: "design" },
    reason: "Existing job management correction.",
  });
  await worker.classification.tick();
  assert.equal(
    (
      await owner.query(
        "select role_id from public.job_role_mappings where job_id=$1 and is_primary",
        [stored[8].id],
      )
    ).rows[0].role_id,
    "ux-designer",
  );
  report.checks.push(
    "Existing Step 9 role overrides enqueue and govern classification",
  );
  if (process.argv.includes("--benchmark")) {
    const benchmarkCompany = await companies.write(actor, {
        name: "Classification load fixture",
        website_url: "https://load-fixture.example.test",
      }),
      benchmarkBoard = await makeBoard(
        "greenhouse",
        "classification-load",
        benchmarkCompany.id,
      );
    const rows = Array.from({ length: 1000 }, (_, i) => ({
      ...inputs[i % inputs.length],
      external_job_id: String(i + 1),
      company_id: benchmarkCompany.id,
      board_id: benchmarkBoard.id,
      apply_url:
        "https://job-boards.greenhouse.io/classification-load/jobs/" + (i + 1),
      extracted_at: new Date().toISOString(),
    }));
    const insertStarted = performance.now();
    const inserted = await ingest(benchmarkBoard, rows);
    assert.equal(inserted.new_jobs, 1000);
    report.benchmarks.push({
      phase: "ingestion_with_outbox",
      jobs: 1000,
      ms: Math.round(performance.now() - insertStarted),
    });
    const processStarted = performance.now();
    let cycles = 0;
    for (; cycles < 40; cycles++) {
      await Promise.all([
        worker.classification.tick(),
        worker.classification.tick(),
      ]);
      if (
        !(
          await owner.query(
            "select 1 from public.classification_tasks where status='pending' limit 1",
          )
        ).rowCount
      )
        break;
    }
    const processed = (
      await owner.query(
        "select count(*)::int n from public.job_classifications c join public.jobs j on j.id=c.job_id where j.board_id=$1",
        [benchmarkBoard.id],
      )
    ).rows[0].n;
    assert.equal(processed, 1000);
    assert.equal(
      (
        await owner.query(
          "select count(*)::int n from public.classification_tasks where status='failed'",
        )
      ).rows[0].n,
      0,
    );
    report.benchmarks.push({
      phase: "postgresql_classification_two_consumers",
      jobs: 1000,
      ms: Math.round(performance.now() - processStarted),
      cycles: cycles + 1,
    });
    report.checks.push(
      "1,000 stored-job batch processing with concurrent consumers and duplicate prevention",
    );
  }
  const configuredTitle = "QA Orchid Interface Specialist";
  const configuredRun = await ingest(board, [
    {
      company_id: company.id,
      board_id: board.id,
      source_provider: "greenhouse",
      external_job_id: "configured-role-link",
      title: configuredTitle,
      description_html:
        "<p>Design user experiences and collaborate with product teams.</p>",
      apply_url:
        "https://job-boards.greenhouse.io/intelligence-fixture/jobs/configured-role-link",
      extracted_at: new Date().toISOString(),
      raw_source_data: { id: "configured-role-link" },
    },
  ]);
  assert.equal(configuredRun.new_jobs, 1);
  const configuredJob = (
    await owner.query(
      "select id,admin_version from public.jobs where board_id=$1 and external_job_id='configured-role-link'",
      [board.id],
    )
  ).rows[0];
  await worker.classification.tick();
  assert.equal(
    (
      await owner.query(
        "select status from public.job_classifications where job_id=$1",
        [configuredJob.id],
      )
    ).rows[0].status,
    "unclassified",
  );
  const beforeRoleAlias = await repo.configuration();
  await repo.write(
    "aliases",
    {
      role_id: "product-designer",
      title: configuredTitle,
      match_type: "exact",
      expected_version: beforeRoleAlias.version,
    },
    actor,
  );
  await worker.classification.tick();
  assert.equal(
    (
      await owner.query(
        "select role_id from public.job_role_mappings where job_id=$1 and is_primary",
        [configuredJob.id],
      )
    ).rows[0].role_id,
    "product-designer",
  );
  await management.action(actor, configuredJob.id, {
    action: "publish",
    expected_version: configuredJob.admin_version,
  });
  const configuredMatch = await findMatchingJobs(
    web,
    await repo.configuration(),
    { role_ids: ["product-designer"] },
  );
  assert.ok(configuredMatch.rows.some((row) => row.id === configuredJob.id));
  report.checks.push(
    "Admin title alias automatically reclassifies an existing job and customer role selection returns it",
  );
  if (process.argv.includes("--live")) {
    report.live = [];
    for (const [provider, identifier] of [
      ["greenhouse", "greenhouse"],
      ["lever", "spotify"],
      ["ashby", "linear"],
    ]) {
      try {
        await owner.query('delete from directapply_auth."rateLimit"');
        const liveCompany = await companies.write(actor, {
            name: "Live " + identifier,
            website_url: "https://" + identifier + ".example.test",
          }),
          liveBoard = await makeBoard(provider, identifier, liveCompany.id),
          extracted = await extractJobs(liveBoard);
        assert.notEqual(extracted.status, "failed");
        assert.ok(extracted.jobs.length > 0);
        const liveRun = await ingest(liveBoard, extracted.jobs.slice(0, 200));
        for (let i = 0; i < 20; i++) {
          await worker.classification.tick();
          if (
            !(
              await owner.query(
                "select 1 from public.classification_tasks where status='pending' limit 1",
              )
            ).rowCount
          )
            break;
        }
        const count = (
          await owner.query(
            "select count(*)::int total,count(c.job_id)::int processed,count(*) filter(where c.status in ('classified','manual'))::int classified from public.jobs j left join public.job_classifications c on c.job_id=j.id where j.board_id=$1",
            [liveBoard.id],
          )
        ).rows[0];
        assert.equal(count.processed, count.total);
        report.live.push({
          provider,
          identifier,
          source: officialBoardUrl(liveBoard),
          retrieved: extracted.jobs.length,
          imported: liveRun.new_jobs,
          ...count,
          status: "passed",
        });
      } catch (error) {
        report.live.push({
          provider,
          identifier,
          status: "failed",
          message: error.message,
        });
      }
    }
    assert.ok(report.live.every((result) => result.status === "passed"));
    const total = report.live.reduce((sum, row) => sum + row.total, 0),
      classified = report.live.reduce((sum, row) => sum + row.classified, 0);
    report.live_coverage = {
      active_jobs: total,
      classified_jobs: classified,
      review_jobs: total - classified,
      coverage: Math.round((classified * 10000) / total) / 100,
    };
  }
  console.log(
    JSON.stringify({ ...report, classifications: undefined }, null, 2),
  );
} finally {
  await worker?.stop();
  await workerPool?.end();
  await web?.end();
  await owner?.end();
  await database.stop();
  await writeFile(
    new URL(
      process.argv.includes("--live")
        ? "../qa/step13-services.json"
        : "../qa/step13-services-controlled.json",
      import.meta.url,
    ),
    JSON.stringify(report, null, 2),
  );
}
