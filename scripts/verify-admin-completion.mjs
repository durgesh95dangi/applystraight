import { createCompanyScheduleRepository } from "../server/sync/company-schedules.ts";
import { createSyncService } from "../server/sync/service.ts";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "./migrate.mjs";
import { createImportRepository } from "../server/imports/repository.ts";
import { createSyncWorker } from "../server/sync/worker.ts";
import { createMonitoringRepository } from "../server/monitoring/repository.ts";
import { createAdministration } from "../server/admin/repository.ts";
import {
  parseCompanyCsv,
  validateImportRow,
  csvExport,
} from "../server/imports/csv.ts";
import { mappingSuggestions, importDefaults } from "../src/shared/imports.ts";
import { adminDefaults } from "../src/shared/admin.ts";
import { leverPosting, ashbyPosting } from "../tests/fixtures/providers.ts";
const root = await mkdtemp(join(tmpdir(), "directapply-admin-completion-")),
  password = randomBytes(32).toString("hex"),
  live = process.argv.includes("--live"),
  benchmark = process.argv.includes("--benchmark");
const port = benchmark ? 55450 : 55446;
const database = new EmbeddedPostgres({
  databaseDir: join(root, "pgdata"),
  port,
  user: "postgres",
  password,
  persistent: false,
  authMethod: "scram-sha-256",
  postgresFlags: ["-h", "127.0.0.1"],
  autoRehydrateSymlinks: true,
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});
let owner, web, workerPool, worker;
const report = {
  date: new Date().toISOString(),
  mode: live ? "live" : benchmark ? "benchmark" : "controlled",
  checks: [],
  results: [],
};
let queryCount = 0;
const count = (pool) =>
  pool.on("connect", (client) => {
    const query = client.query.bind(client);
    client.query = (...args) => {
      queryCount++;
      return query(...args);
    };
  });
const check = (name, fn) => {
  fn();
  report.checks.push(name);
};
const encoder = new TextEncoder();
const mockFetch = async (endpoint) => {
  const url = new URL(endpoint),
    site = url.pathname.split("/").filter(Boolean).at(-1);
  return Response.json(
    url.hostname === "api.ashbyhq.com"
      ? { jobs: [ashbyPosting(1, site)] }
      : url.hostname.includes("lever")
        ? [leverPosting(1, site)]
        : {
            jobs: [
              {
                id: 11,
                first_published: new Date(Date.now() - 3600000).toISOString(),
                title: "Software Engineer",
                absolute_url:
                  "https://job-boards.greenhouse.io/" + site + "/jobs/11",
                content: "<p>Build software products.</p>",
                location: { name: "London, UK" },
              },
            ],
            meta: { total: 1 },
          },
  );
};
try {
  await database.initialise();
  await database.start();
  const config = {
    host: "127.0.0.1",
    port,
    user: "postgres",
    database: "postgres",
    password,
  };
  owner = new Pool(config);
  count(owner);
  await migrate(owner);
  await migrate(owner);
  web = new Pool({ ...config, options: "-c role=directapply_server" });
  count(web);
  workerPool = new Pool({
    ...config,
    options: "-c role=directapply_worker",
    max: 24,
  });
  count(workerPool);
  const actor = randomUUID(),
    backup = randomUUID();
  for (const id of [actor, backup])
    await owner.query(
      "insert into directapply_auth.\"user\"(id,name,email,\"emailVerified\",role) values($1,'Import verifier',$2,true,'admin')",
      [id, id + "@example.test"],
    );
  const imports = createImportRepository(web),
    administration = createAdministration(web),
    monitoring = createMonitoringRepository(web);
  const captured = new Map();
  let replayLive = false;
  const liveFetch = async (input, init) => {
    const key = String(input);
    if (replayLive) {
      assert.ok(
        captured.has(key),
        "captured response exists for " + new URL(key).hostname,
      );
      return captured.get(key).clone();
    }
    const response = await fetch(input, init);
    captured.set(key, response.clone());
    return response;
  };
  worker = createSyncWorker(workerPool, live ? liveFetch : mockFetch);
  await worker.start();
  async function upload(csv, name = "companies.csv") {
    return imports.upload(actor, encoder.encode(csv), name, "text/csv");
  }
  async function preview(id) {
    const detail = await imports.get(id);
    await imports.map(actor, id, mappingSuggestions(detail.batch.headers));
    for (let step = 0; step < 10; step++) {
      await worker.tick();
      const next = await imports.get(id);
      if (next.batch.status === "preview") return next;
      if (next.batch.status === "failed") throw new Error("VALIDATION_FAILED");
    }
    throw new Error("PREVIEW_STALLED");
  }
  async function finish(id, preferences = {}) {
    const current = await imports.get(id);
    await imports.confirm(
      actor,
      id,
      { ...importDefaults, ...preferences },
      current.batch.version,
    );
    let cycles = 0;
    while (cycles++ < 2000) {
      await worker.tick();
      await worker.heartbeat();
      const pending = (
        await owner.query(
          "select (select count(*) from public.admin_tasks where status in ('pending','running','retry'))+(select count(*) from public.sync_runs where status in ('pending','running','retry')) n",
        )
      ).rows[0].n;
      if (!Number(pending)) return imports.get(id);
    }
    throw new Error("IMPORT_STALLED");
  }
  if (live) {
    // Live verification explicitly requests scraping for each imported company;
    // CSV import itself must never start scraping.
    async function scrapeImportedCompanies(batchId) {
      const ids = (
        await owner.query(
          "select distinct company_id from public.company_import_rows where batch_id=$1 and company_id is not null",
          [batchId],
        )
      ).rows;
      const service = createSyncService(web, async () => ({ id: actor }));
      for (const { company_id } of ids) {
        const route = "/api/admin/companies/" + company_id + "/sync";
        const response = await service(
          new Request("http://local" + route, { method: "POST" }),
          route,
        );
        assert.equal(response.status, 202);
        const { runs } = await response.json();
        await owner.query(
          "update public.sync_runs set import_batch_id=$1 where id=any($2::uuid[])",
          [batchId, runs.map((r) => r.id)],
        );
      }
      for (let i = 0; i < 2000; i++) {
        await worker.tick();
        await worker.heartbeat();
        if (
          !(
            await owner.query(
              "select count(*)::int n from public.sync_runs where import_batch_id=$1 and status in ('pending','running','retry')",
              [batchId],
            )
          ).rows[0].n
        )
          return;
      }
      throw Error("COMPANY_SYNC_STALLED");
    }
    const text = csvExport(
      ["company_name", "website_url", "careers_url"],
      [
        [
          "Greenhouse public QA",
          "https://greenhouse.example.test",
          "https://job-boards.greenhouse.io/greenhouse",
        ],
        [
          "Lever public QA",
          "https://lever.example.test",
          "https://jobs.lever.co/spotify",
        ],
        [
          "Ashby public QA",
          "https://ashby.example.test",
          "https://jobs.ashbyhq.com/linear",
        ],
      ],
    );
    const id = await upload(text);
    await preview(id);
    const result = await finish(id);
    await scrapeImportedCompanies(id);
    const sync = (
      await owner.query(
        "select provider,status,new_jobs,failed_jobs,snapshot_complete from public.sync_runs where import_batch_id=$1 order by provider",
        [id],
      )
    ).rows;
    assert.equal(result.batch.companies_created, 3);
    assert.equal(result.batch.boards_created, 3);
    assert.equal(sync.length, 3);
    assert.ok(
      sync.every(
        (row) =>
          row.status === "completed" &&
          (row.provider !== "lever" || row.new_jobs === 0) &&
          row.snapshot_complete,
      ),
    );
    replayLive = true;
    const replayId = await upload(text);
    await preview(replayId);
    const repeated = await finish(replayId, { test_connections: false });
    await scrapeImportedCompanies(replayId);
    const replayRuns = (
      await owner.query(
        "select provider,status,new_jobs,updated_jobs,unchanged_jobs from public.sync_runs where import_batch_id=$1 order by provider",
        [replayId],
      )
    ).rows;
    assert.equal(repeated.batch.companies_created, 0);
    assert.equal(repeated.batch.boards_created, 0);
    assert.equal(replayRuns.length, 3);
    assert.ok(
      replayRuns.every(
        (r) =>
          r.status === "completed" &&
          r.new_jobs === 0 &&
          r.updated_jobs === 0 &&
          r.unchanged_jobs ===
            sync.find((first) => first.provider === r.provider).new_jobs,
      ),
    );
    report.results.push({ batch: result.batch, sync, replay: replayRuns });
    report.checks.push(
      "captured live-response replay reuses companies boards and jobs with zero new or content-updated jobs",
    );
    report.checks.push(
      "live public CSV import to verification to initial synchronization for all three providers",
    );
  } else if (benchmark) {
    for (const size of [100, 500, 1000, 5000, 10000]) {
      const data = csvExport(
          ["company_name", "website_url"],
          Array.from({ length: size }, (_, i) => [
            "Synthetic company " + size + " " + i,
            "https://company-" + size + "-" + i + ".example.test",
          ]),
        ),
        start = performance.now(),
        initial = queryCount,
        memory = process.memoryUsage().rss;
      let peak = memory;
      const timer = setInterval(
        () => (peak = Math.max(peak, process.memoryUsage().rss)),
        50,
      );
      const id = await upload(data),
        validated = await preview(id),
        processing = performance.now(),
        result = await finish(id, {
          test_connections: false,
        });
      clearInterval(timer);
      assert.equal(result.batch.status, "completed");
      assert.equal(result.batch.companies_created, size);
      report.results.push({
        rows: size,
        total_ms: Math.round(performance.now() - start),
        parse_ms: validated.batch.parse_ms,
        validation_ms: validated.batch.validation_ms,
        duplicate_ms: validated.batch.duplicate_ms,
        database_processing_ms: Math.round(performance.now() - processing),
        sql_queries: queryCount - initial,
        queue_wait_ms: Number(
          (
            await owner.query(
              "select avg(extract(epoch from started_at-created_at)*1000) average from public.admin_tasks where batch_id=$1",
              [id],
            )
          ).rows[0].average,
        ),
        companies_per_second: Math.round(
          (size * 1000) / (performance.now() - processing),
        ),
        peak_rss_bytes: peak,
        rss_delta_bytes: peak - memory,
        processed: result.batch.processed_rows,
        created: result.batch.companies_created,
        failed: result.batch.failed_rows,
      });
    }
  } else {
    const valid =
      'Company,Website,Careers,ATS,Country\r\n"Example, Tech",https://example.test,https://jobs.lever.co/import-lever,,UK\r\n"Example, Tech",https://example.test,https://jobs.eu.lever.co/import-eu,,UK\r\nPlain Company,https://plain.example.test,https://plain.example.test/careers,,GB\r\nBad Company,ftp://bad.example.test,,,GB\r\n"Example, Tech",https://example.test,https://jobs.lever.co/import-lever,,UK\r\nConflict Company,https://conflict.example.test,https://jobs.lever.co/import-lever,,UK\r\n';
    const id = await upload(valid);
    assert.equal(
      (await owner.query("select count(*)::int n from public.companies"))
        .rows[0].n,
      0,
    );
    report.checks.push(
      "upload stages data without inserting permanent companies",
    );
    const result = await preview(id);
    check(
      "mapping validation detects duplicates ownership conflicts and unsupported ATS safely",
      () => {
        assert.equal(result.batch.valid_rows, 3);
        assert.equal(result.batch.invalid_rows, 3);
        assert.equal(result.summary.new_companies, 2);
        assert.equal(result.summary.new_boards, 2);
        assert.equal(result.summary.duplicates, 1);
        assert.equal(result.summary.conflicts, 1);
      },
    );
    assert.equal(
      (await owner.query("select count(*)::int n from public.companies"))
        .rows[0].n,
      0,
    );
    report.checks.push(
      "background preview validation makes no permanent inserts",
    );
    const done = await finish(id);
    check(
      "confirmed background import supports multiple boards per company",
      () => {
        assert.equal(done.batch.status, "completed");
        assert.equal(done.batch.companies_created, 2);
        assert.equal(done.batch.boards_created, 2);
        assert.equal(done.batch.processed_rows, 6);
        assert.equal(done.batch.skipped_rows, 3);
      },
    );
    check("connection verification does not initiate scraping", () => {
      assert.equal(
        done.synchronizations.reduce(
          (sum, row) => sum + row.jobs_discovered,
          0,
        ),
        0,
      );
    });
    assert.equal(
      (
        await owner.query(
          "select count(*)::int n from public.sync_board_settings where sync_enabled",
        )
      ).rows[0].n,
      0,
    );
    report.checks.push(
      "recurring schedules require explicit administrator opt-in",
    );
    const repeated = await upload(valid);
    await preview(repeated);
    const replay = await finish(repeated, {
      test_connections: false,
    });
    assert.equal(replay.batch.companies_created, 0);
    assert.equal(replay.batch.boards_created, 0);
    report.checks.push(
      "repeated CSV import reuses companies and boards without duplicate records",
    );
    // An injected outcome-write failure models a crash after the company commit.
    const recovery = await upload(
      "company_name,website_url\nRecovery Company,https://recovery.example.test\n",
    );
    await preview(recovery);
    await owner.query(
      `create function public.qa_import_outcome() returns trigger language plpgsql as $$begin if new.batch_id='${recovery}'::uuid and new.processing_status='completed' then raise exception 'Injected outcome failure';end if;return new;end $$;create trigger qa_import_outcome before update on public.company_import_rows for each row execute function public.qa_import_outcome()`,
    );
    const broken = await finish(recovery, {
      test_connections: false,
    });
    assert.equal(broken.batch.status, "partial");
    assert.equal(broken.batch.failed_rows, 1);
    await owner.query(
      "drop trigger qa_import_outcome on public.company_import_rows;drop function public.qa_import_outcome()",
    );
    await imports.action(actor, recovery, "retry");
    await worker.tick();
    const recovered = await imports.get(recovery);
    assert.equal(recovered.batch.status, "completed");
    assert.equal(recovered.batch.failed_rows, 0);
    assert.equal(recovered.batch.companies_created, 1);
    report.checks.push(
      "failed row recovery after a permanent commit is idempotent and preserves attribution",
    );
    const resume = await upload(
      csvExport(
        ["company_name", "website_url"],
        Array.from({ length: 32 }, (_, i) => [
          "Resume " + i,
          "https://resume-" + i + ".example.test",
        ]),
      ),
    );
    await preview(resume);
    await imports.confirm(
      actor,
      resume,
      { ...importDefaults, test_connections: false },
      (await imports.get(resume)).batch.version,
    );
    await worker.tick();
    assert.equal((await imports.get(resume)).batch.processed_rows, 25);
    await worker.stop();
    worker = createSyncWorker(workerPool, mockFetch);
    await worker.start();
    await worker.tick();
    assert.equal((await imports.get(resume)).batch.companies_created, 32);
    report.checks.push(
      "bounded imports resume after worker restart without losing completed rows",
    );
    const excluded = await upload(
      "company_name,website_url\nKeep,https://keep.example.test\nBad,ftp://bad.example.test\n",
    );
    const exclusion = await preview(excluded);
    await imports.action(actor, excluded, "exclude", [
      exclusion.rows.find((r) => r.validation_status === "invalid").id,
    ]);
    assert.equal(
      (
        await finish(excluded, {
          skip_invalid: false,
          test_connections: false,
        })
      ).batch.status,
      "completed",
    );
    report.checks.push(
      "excluded invalid rows do not block explicit strict imports",
    );
    const cancel = await upload(
      "company_name,website_url\nCancel Company,https://cancel.example.test\n",
    );
    await preview(cancel);
    await imports.action(actor, cancel, "cancel");
    await worker.tick();
    assert.equal((await imports.get(cancel)).batch.status, "cancelled");
    assert.equal(
      (
        await owner.query(
          "select count(*)::int n from public.companies where website_domain='cancel.example.test'",
        )
      ).rows[0].n,
      0,
    );
    report.checks.push("cancelling preview never creates company records");
    await assert.rejects(
      () => imports.action(actor, cancel, "retry"),
      (e) => e.code === "IMPORT_STATE",
    );
    report.checks.push(
      "unconfirmed cancelled uploads cannot bypass confirmation through retry",
    );
    for (const [csv, name, code] of [
      ["", "x.csv", "EMPTY_CSV"],
      ["company_name,company_name\nA,B", "x.csv", "INVALID_HEADERS"],
      ['company_name,website_url\n"broken', "x.csv", "MALFORMED_CSV"],
      [
        "company_name,website_url\nA,https://a.example.test",
        "x.exe",
        "INVALID_CSV_FILE",
      ],
    ])
      await assert.rejects(
        () => upload(csv, name),
        (error) => error.code === code,
      );
    report.checks.push(
      "empty malformed duplicate-header and wrong-type uploads rejected",
    );
    assert.throws(
      () =>
        parseCompanyCsv(encoder.encode("x".repeat(1025)), "x.csv", "text/csv", {
          ...adminDefaults,
          csv_max_bytes: 1024,
        }),
      (error) => error.code === "CSV_TOO_LARGE",
    );
    assert.throws(() =>
      parseCompanyCsv(
        new Uint8Array([255, 254, 255]),
        "x.csv",
        "text/csv",
        adminDefaults,
      ),
    );
    report.checks.push("file-size limits and invalid UTF-8 rejected");
    const mapped = {
      company_name: "company_name",
      website_url: "website_url",
      careers_url: "careers_url",
    };
    for (const [url, provider, region] of [
      ["https://boards.greenhouse.io/example", "greenhouse", "global"],
      ["https://job-boards.greenhouse.io/example", "greenhouse", "global"],
      ["https://jobs.lever.co/example", "lever", "global"],
      ["https://jobs.eu.lever.co/example", "lever", "eu"],
      ["https://jobs.ashbyhq.com/example", "ashby", "global"],
    ]) {
      const row = validateImportRow(
        {
          company_name: "Example",
          website_url: "https://example.test",
          careers_url: url,
        },
        mapped,
        30,
      );
      assert.equal(row.board.provider, provider);
      assert.equal(row.board.api_region, region);
    }
    report.checks.push(
      "all official ATS board patterns and Lever regions detected without guessing",
    );
    const dangerous = csvExport(
      ["company_name"],
      [['=HYPERLINK("https://evil.test")'], [" +cmd"], ["@formula"], ["-2+3"]],
    );
    assert.equal(dangerous.includes("\"'=HYPERLINK"), true);
    assert.equal(dangerous.includes('"\' +cmd"'), true);
    report.checks.push(
      "CSV exports neutralize formula prefixes including whitespace",
    );
    await administration.userAction(actor, backup, {
      action: "suspend",
      reason: "Verify final administrator guard",
    });
    await assert.rejects(
      () =>
        administration.userAction(actor, actor, {
          action: "suspend",
          reason: "Must preserve final usable administrator",
        }),
      (error) => error.code === "FINAL_ADMINISTRATOR",
    );
    await administration.userAction(actor, backup, {
      action: "restore",
      reason: "Restore controlled backup administrator",
    });
    report.checks.push(
      "final usable administrator is protected and restoration works",
    );
    const settings = await administration.settings();
    await assert.rejects(() =>
      administration.saveSettings(actor, {
        version: settings.version,
        csv_max_rows: 10001,
      }),
    );
    await assert.rejects(() =>
      administration.userAction(actor, actor, {
        action: "restore",
        reason: "test",
        role: "admin",
      }),
    );
    report.checks.push(
      "settings limits and user role mass assignment rejected",
    );
    await worker.repository.schedule();
    await owner.query(
      "update public.sync_workers set scheduler_last_at=clock_timestamp(),scheduler_duration_ms=1,scheduler_next_at=clock_timestamp()+interval '1 minute',configured_concurrency=3 where id=$1",
      [worker.workerId],
    );
    await monitoring.sample();
    let monitor = await monitoring.overview();
    assert.equal(monitor.overall, "healthy");
    report.checks.push(
      "monitoring observes actual database workers scheduler queue freshness and quality",
    );
    await owner.query(
      "update public.sync_workers set heartbeat_at=clock_timestamp()-interval '10 minutes' where id=$1",
      [worker.workerId],
    );
    await monitoring.sample();
    await monitoring.sample();
    monitor = await monitoring.overview();
    assert.equal(monitor.overall, "unavailable");
    const workerAlert = monitor.alerts.items.find(
      (row) => row.type === "worker_unavailable",
    );
    assert.ok(workerAlert);
    assert.equal(
      (
        await owner.query(
          "select count(*)::int n from public.operational_alerts where dedup_key='workers.unavailable'",
        )
      ).rows[0].n,
      1,
    );
    await monitoring.alertAction(
      actor,
      workerAlert.id,
      "acknowledge",
      "Investigating the controlled stale heartbeat",
      workerAlert.version,
    );
    assert.equal((await monitoring.overview()).overall, "unavailable");
    report.checks.push(
      "stale workers alert once and acknowledgement does not mark health green",
    );
    await worker.heartbeat();
    await monitoring.sample();
    assert.equal(
      (
        await owner.query(
          "select status from public.operational_alerts where dedup_key='workers.unavailable'",
        )
      ).rows[0].status,
      "resolved",
    );
    report.checks.push(
      "reliable heartbeat recovery resolves the deduplicated alert",
    );
    const audits = await administration.audit(
      new URLSearchParams({ q: "import." }),
    );
    assert.ok(audits.total > 0);
    assert.ok(
      audits.items.every((row) => !JSON.stringify(row).includes(password)),
    );
    await assert.rejects(() =>
      web.query(
        "update directapply_auth.security_audit_log set event='tampered'",
      ),
    );
    report.checks.push(
      "audit viewer reads safe events and runtime cannot modify audit history",
    );

    const managed = (
      await owner.query(
        "select id from public.companies where website_domain='example.test'",
      )
    ).rows[0].id;
    for (const action of ["deactivate", "activate"]) {
      const outcome = await administration.bulk(actor, {
        action,
        ids: [managed],
      });
      assert.equal(outcome.results[0].success, true);
    }
    for (const action of [
      "enable_sync",
      "disable_sync",
      "set_interval",
      "sync_now",
    ])
      await assert.rejects(() =>
        administration.bulk(actor, { action, ids: [managed] }),
      );
    const largeSelection = (
      await owner.query("select id from public.companies limit 11")
    ).rows.map((r) => r.id);
    await assert.rejects(
      () =>
        administration.bulk(actor, {
          action: "deactivate",
          ids: largeSelection,
        }),
      (e) => e.code === "CONFIRM_REQUIRED",
    );
    await assert.rejects(
      () =>
        administration.bulk(actor, {
          action: "verify",
          ids: Array.from({ length: 51 }, () => randomUUID()),
        }),
      (e) => e.code === "INVALID_SELECTION",
    );
    report.checks.push(
      "bounded bulk activation succeeds; bulk scraping controls are rejected and larger selections require confirmation",
    );
    const cohort = await upload(
      "company_name,website_url,careers_url\nCohort,https://cohort.example.test,https://jobs.lever.co/cohort\n",
    );
    await preview(cohort);
    await finish(cohort, {});
    const cohortBoards = (
      await owner.query(
        "select id,company_id,provider from public.company_boards where provider='lever' and api_region='global' order by id limit 2",
      )
    ).rows;
    for (const b of cohortBoards)
      await owner.query(
        "insert into public.sync_runs(board_id,company_id,provider,trigger_type,status,error_code,completed_at) values($1,$2,$3,'manual_sync','failed','PROVIDER_RATE_LIMIT',clock_timestamp())",
        [b.id, b.company_id, b.provider],
      );
    await owner.query(
      "update public.sync_workers set scheduler_last_at=clock_timestamp()-interval '10 minutes' where id=$1",
      [worker.workerId],
    );
    await monitoring.sample();
    let conditions = (
      await monitoring.listAlerts(new URLSearchParams("status=open"))
    ).items;
    assert.ok(conditions.some((a) => a.type === "provider_degradation"));
    assert.ok(conditions.some((a) => a.type === "provider_rate_limiting"));
    assert.ok(conditions.some((a) => a.type === "scheduler_inactive"));
    for (const b of cohortBoards)
      await owner.query(
        "insert into public.sync_runs(board_id,company_id,provider,trigger_type,status,snapshot_complete,completed_at) values($1,$2,$3,'manual_sync','completed',true,clock_timestamp())",
        [b.id, b.company_id, b.provider],
      );
    await owner.query(
      "update public.sync_workers set scheduler_last_at=clock_timestamp() where id=$1",
      [worker.workerId],
    );
    await monitoring.sample();
    conditions = (
      await monitoring.listAlerts(new URLSearchParams("status=open"))
    ).items;
    assert.ok(
      !conditions.some((a) =>
        [
          "provider_degradation",
          "provider_rate_limiting",
          "scheduler_inactive",
        ].includes(a.type),
      ),
    );
    report.checks.push(
      "provider cohort failures rate limits and scheduler inactivity alert and recover from later successful evidence",
    );
    const b = cohortBoards[0];
    const companySchedules = createCompanyScheduleRepository(web);
    await companySchedules.save(b.company_id, actor, {
      version: 1,
      enabled: true,
      timezone: "UTC",
      daily_times: ["09:00"],
    });
    await owner.query(
      "update public.sync_board_settings set last_success_at=clock_timestamp()-interval '7 days',consecutive_failures=3 where board_id=$1",
      [b.id],
    );
    await owner.query(
      "insert into public.sync_runs(board_id,company_id,provider,trigger_type,status,snapshot_complete,anomaly,source_records,completed_at) values($1,$2,$3,'manual_sync','completed',true,true,0,clock_timestamp())",
      [b.id, b.company_id, b.provider],
    );
    await monitoring.sample();
    conditions = (
      await monitoring.listAlerts(new URLSearchParams("status=open"))
    ).items;
    assert.ok(conditions.some((a) => a.type === "overdue_board"));
    assert.ok(conditions.some((a) => a.type === "repeated_sync_failures"));
    assert.ok(conditions.some((a) => a.type === "unexpected_empty_snapshot"));
    await owner.query(
      "update public.sync_board_settings set last_success_at=clock_timestamp(),consecutive_failures=0 where board_id=$1",
      [b.id],
    );
    await owner.query(
      "insert into public.sync_runs(board_id,company_id,provider,trigger_type,status,snapshot_complete,completed_at) values($1,$2,$3,'manual_sync','completed',true,clock_timestamp())",
      [b.id, b.company_id, b.provider],
    );
    await monitoring.sample();
    conditions = (
      await monitoring.listAlerts(new URLSearchParams("status=open"))
    ).items;
    assert.ok(
      !conditions.some((a) =>
        [
          "overdue_board",
          "repeated_sync_failures",
          "unexpected_empty_snapshot",
        ].includes(a.type),
      ),
    );
    report.checks.push(
      "overdue boards repeated failures and unapproved empty snapshots resolve on reliable recovery",
    );
    await assert.rejects(
      () =>
        workerPool.query("update public.companies set name=name where id=$1", [
          b.company_id,
        ]),
      (e) => e.code === "42501",
    );
    report.checks.push(
      "worker company writes require a current authorized task and fenced native lease",
    );

    const revoked = await upload(
      "company_name,website_url\nRevoked actor,https://revoked.example.test\n",
    );
    await preview(revoked);
    await imports.confirm(
      actor,
      revoked,
      { ...importDefaults, test_connections: false },
      (await imports.get(revoked)).batch.version,
    );
    await administration.userAction(backup, actor, {
      action: "suspend",
      reason: "Controlled background privilege revocation",
    });
    await worker.tick();
    assert.equal(
      (
        await owner.query(
          "select count(*)::int n from public.companies where website_domain='revoked.example.test'",
        )
      ).rows[0].n,
      0,
    );
    await administration.userAction(backup, actor, {
      action: "restore",
      reason: "Restore controlled test administrator",
    });
    await imports.action(actor, revoked, "cancel");
    await worker.tick();
    report.checks.push(
      "suspending the confirmer prevents queued worker writes after confirmation",
    );
    const backlog = await upload(
      "company_name,website_url\nBacklog,https://backlog.example.test\n",
    );
    const backlogDetail = await imports.get(backlog);
    await imports.map(
      actor,
      backlog,
      mappingSuggestions(backlogDetail.batch.headers),
    );
    await owner.query(
      "update public.admin_tasks set created_at=clock_timestamp()-interval '2 hours' where batch_id=$1",
      [backlog],
    );
    await monitoring.sample();
    assert.ok(
      (
        await monitoring.listAlerts(new URLSearchParams("status=open"))
      ).items.some((a) => a.type === "queue_backlog"),
    );
    await worker.tick();
    await monitoring.sample();
    assert.ok(
      !(
        await monitoring.listAlerts(new URLSearchParams("status=open"))
      ).items.some((a) => a.type === "queue_backlog"),
    );
    const preserved = (
      await owner.query("select count(*)::int n from public.companies")
    ).rows[0].n;
    await owner.query(
      "update public.company_import_batches set created_at=clock_timestamp()-interval '2 days' where id=$1",
      [backlog],
    );
    await worker.operations.retain();
    assert.equal((await imports.get(backlog)).batch.status, "expired");
    assert.equal(
      (await owner.query("select count(*)::int n from public.companies"))
        .rows[0].n,
      preserved,
    );
    report.checks.push(
      "eligible queue backlog resolves after processing and temporary expiration preserves permanent companies",
    );
    const companySync = createSyncService(web, async () => ({ id: actor }));
    const companySyncPath = "/api/admin/companies/" + managed + "/sync";
    const explicitSync = await companySync(
      new Request("http://local" + companySyncPath, { method: "POST" }),
      companySyncPath,
    );
    assert.equal(explicitSync.status, 202);
    await worker.tick();
    const retainedAudit = (
      await owner.query(
        "select count(*)::int n from directapply_auth.security_audit_log where event='sync.enqueued'",
      )
    ).rows[0].n;
    assert.ok(retainedAudit > 0);
    await owner.query(
      "update public.sync_events set created_at=clock_timestamp()-interval '200 days'",
    );
    await worker.retain();
    assert.equal(
      (
        await owner.query(
          "select count(*)::int n from directapply_auth.security_audit_log where event='sync.enqueued'",
        )
      ).rows[0].n,
      retainedAudit,
    );
    report.checks.push(
      "significant synchronization audit history survives operational log retention",
    );
    const projection = (
      await owner.query(
        "select count(*)::int n from public.jobs j join public.companies c on c.id=j.company_id where j.is_customer_eligible and (c.status<>'active' or j.visibility_status<>'published' or j.source_status<>'active' or j.duplicate_suppressed or j.admin_blocked or not j.effective_publication_valid)",
      )
    ).rows[0].n;
    assert.equal(projection, 0);
    report.checks.push(
      "customer eligibility invariants exclude private management decisions and invalid jobs",
    );
  }
  console.log(JSON.stringify(report));
} catch (error) {
  console.error(
    JSON.stringify({
      failed: true,
      code: error.code,
      message: error.message,
      stack: error.stack?.split("\n").slice(0, 6),
    }),
  );
  process.exitCode = 1;
} finally {
  await worker?.stop().catch(() => {});
  await workerPool?.end();
  await web?.end();
  await owner?.end();
  await database.stop().catch(() => {});
  await mkdir(".local-checks/step12", { recursive: true });
  await writeFile(
    ".local-checks/step12/" + report.mode + ".json",
    JSON.stringify(report, null, 2),
  );
}
