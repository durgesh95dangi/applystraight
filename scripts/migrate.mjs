import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Pool } from "pg";
import { getConstructionPlans } from "pg-boss";
import { seedNormalization } from "../server/normalization/seed-db.ts";
import { seedIntelligence } from "../server/intelligence/seed-db.ts";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";

export async function migrate(pool) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(681430112)");
    const result = await client.query(
      "select to_regclass('directapply_auth.schema_migrations') as history",
    );
    // Only the ordered PostgreSQL application migrations run on fresh/local DBs.
    // Historical identity-provider SQL is archived under database/legacy.
    const migrations = [
      ["better_auth_v1", "20261129140113_better_auth.sql"],
      ["admin_security_v1", "20261129150000_admin_security.sql"],
      ["companies_v1", "20261129160000_companies.sql"],
      ["company_boards_v1", "20261129170000_company_boards.sql"],
      ["extraction_activity_v1", "20261130010000_extraction_activity.sql"],
      ["normalization_v1", "20261130020000_normalization.sql"],
      ["job_ingestion_v1", "20261130030000_job_ingestion.sql"],
      ["job_management_v1", "20261130040000_job_management.sql"],
      [
        "ats_provider_extraction_v1",
        "20261201010000_ats_provider_extraction.sql",
      ],
      ["synchronization_v1", "20261201020000_synchronization.sql"],
      [
        "synchronization_controls_v2",
        "20261201030000_synchronization_controls.sql",
      ],
      [
        "synchronization_worker_lock_v3",
        "20261201040000_synchronization_worker_lock.sql",
      ],
      ["admin_completion_v1", "20261202010000_admin_completion.sql"],
      ["admin_audit_sync_v2", "20261202020000_admin_audit_sync.sql"],
      [
        "company_daily_schedules_v1",
        "20261204010000_company_daily_schedules.sql",
      ],
      [
        "company_only_scheduling_v1",
        "20261204020000_company_only_scheduling.sql",
      ],
      [
        "company_default_schedule_v1",
        "20261204030000_company_default_schedule.sql",
      ],
      ["job_intelligence_v1", "20261205010000_job_intelligence.sql"],
      ["customer_foundation_v1", "20261205020000_customer_foundation.sql"],
      ["customer_search_v1", "20261205030000_customer_search.sql"],
      ["customer_search_perf_v1", "20261205040000_customer_search_perf.sql"],
      ["customer_completion_v1", "20261206010000_customer_completion.sql"],
      [
        "ats_providers_expansion_v1",
        "20261209010000_ats_providers_expansion.sql",
      ],
      ["role_import_policy_v1", "20261209020000_role_import_policy.sql"],
      ["job_24h_retention_v1", "20261209030000_job_24h_retention.sql"],
      ["remove_saved_jobs_v1", "20261209040000_remove_saved_jobs.sql"],
      ["sap_career_sources_v1", "20261210010000_sap_career_sources.sql"],
      [
        "ashby_board_identifiers_v1",
        "20261210020000_ashby_board_identifiers.sql",
      ],
      [
        "fixed_daily_24h_window_v1",
        "20261210030000_fixed_daily_24h_window.sql",
      ],
    ];
    migrations.push([
      "oracle_hexaware_v1",
      "20261210040000_oracle_hexaware.sql",
    ]);
    migrations.push([
      "capgemini_country_sources_v1",
      "20261210050000_capgemini_country_sources.sql",
    ]);
    migrations.push([
      "capgemini_us_country_source_v1",
      "20261210060000_capgemini_us_country_source.sql",
    ]);
    migrations.push([
      "keep_jobs_no_pruning_v1",
      "20261211010000_keep_jobs_no_pruning.sql",
    ]);
    migrations.push([
      "job_listings_and_tiers_v1",
      "20261211020000_job_listings_and_tiers.sql",
    ]);
    migrations.push([
      "auto_publish_requirements_v1",
      "20261211030000_auto_publish_requirements.sql",
    ]);
    migrations.push([
      "schedule_guard_fast_v1",
      "20261211040000_schedule_guard_fast.sql",
    ]);
    migrations.push([
      "role_job_counts_index_v1",
      "20261212010000_role_job_counts_index.sql",
    ]);
    migrations.push([
      "job_listings_company_seen_index_v1",
      "20261212020000_job_listings_company_seen_index.sql",
    ]);
    migrations.push([
      "onboarding_events_v1",
      "20261213010000_onboarding_events.sql",
    ]);
    migrations.push([
      "consulting_role_relationships_v1",
      "20261213020000_consulting_role_relationships.sql",
    ]);
    migrations.push(["job_role_tags_v1", "20261213030000_job_role_tags.sql"]);
    migrations.push([
      "tech_only_roles_and_companies_v1",
      "20261214010000_tech_only_roles_and_companies.sql",
    ]);
    migrations.push([
      "workday_rippling_gem_greenhouse_eu_v1",
      "20261214020000_workday_rippling_gem_greenhouse_eu.sql",
    ]);
    migrations.push([
      "search_weights_dedupe_key_v1",
      "20261215010000_search_weights_dedupe_key.sql",
    ]);
    migrations.push([
      "posting_score_two_workers_v1",
      "20261215020000_posting_score_two_workers.sql",
    ]);
    migrations.push([
      "billing_subscriptions_v1",
      "20261219010000_billing_subscriptions.sql",
    ]);
    migrations.push([
      "json_api_method_v1",
      "20261222010000_json_api_method.sql",
    ]);
    migrations.push([
      "retire_capgemini_provider_v1",
      "20261222020000_retire_capgemini_provider.sql",
    ]);
    migrations.push(["board_status_v1", "20261222030000_board_status.sql"]);
    migrations.push([
      "html_page_method_v1",
      "20261222040000_html_page_method.sql",
    ]);
    migrations.push([
      "subscription_started_at_v1",
      "20261223010000_subscription_started_at.sql",
    ]);
    migrations.push([
      "google_indexing_log_v1",
      "20261226010000_google_indexing_log.sql",
    ]);
    migrations.push(["only_admin_v1", "20261228010000_only_admin.sql"]);
    migrations.push(["listing_cursor_v1", "20261229010000_listing_cursor.sql"]);
    migrations.push(["board_retest_v1", "20261229020000_board_retest.sql"]);
    migrations.push([
      "role_suggestions_v1",
      "20261229030000_role_suggestions.sql",
    ]);
    migrations.push([
      "tech_title_checks_v1",
      "20261230010000_tech_title_checks.sql",
    ]);
    migrations.push([
      "rippling_public_api_v1",
      "20261230020000_rippling_public_api.sql",
    ]);
    migrations.push([
      "telegram_new_jobs_v1",
      "20261230030000_telegram_new_jobs.sql",
    ]);
    migrations.push([
      "sap_career_site_v1",
      "20261230040000_sap_career_site.sql",
    ]);
    migrations.push([
      "free_trial_days_v1",
      "20261230050000_free_trial_days.sql",
    ]);
    migrations.push([
      "job_retention_v1",
      "20261230060000_retention_cleanup.sql",
    ]);
    migrations.push(["smart_scan_v1", "20261230070000_smart_scan.sql"]);
    migrations.push(["place_skipped_v1", "20261230080000_place_skipped.sql"]);
    migrations.push(["saved_jobs_v1", "20270102010000_saved_jobs.sql"]);
    for (const [version, file] of migrations) {
      if (result.rows[0].history || version !== "better_auth_v1") {
        const applied = await client.query(
          "select 1 from directapply_auth.schema_migrations where version=$1",
          [version],
        );
        if (applied.rowCount) continue;
      }
      const sql = await readFile(
        new URL(`../database/migrations/${file}`, import.meta.url),
        "utf8",
      );
      if (version === "synchronization_v1") {
        await client.query(getConstructionPlans("directapply_queue"));
        await client.query(
          'select directapply_queue.create_queue(\'board-sync\', \'{"policy":"standard","retryLimit":3,"retryDelay":300,"retryBackoff":true,"expireInSeconds":180,"heartbeatSeconds":60}\'::jsonb)',
        );
      }
      await client.query(sql);
      if (version === "normalization_v1") await seedNormalization(client);
      if (version === "job_intelligence_v1") await seedIntelligence(client);
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const args = process.argv.slice(2);
  if (args.some((argument) => argument !== "--local"))
    throw new Error("Usage: npm run db:migrate [-- --local]");
  let config;
  if (args.includes("--local")) {
    const workspace = createHash("sha256")
      .update(process.cwd())
      .digest("hex")
      .slice(0, 12);
    const root = join(
      process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
      "DirectApply",
      workspace,
    );
    const keys = JSON.parse(
      await readFile(join(root, "local-keys.json"), "utf8"),
    );
    config = {
      host: "127.0.0.1",
      port: 55433,
      database: "postgres",
      user: "postgres",
      password: keys.password,
    };
  } else {
    config = {
      connectionString: postgresUrlConfiguration(
        process.env,
        "DATABASE_URL",
        "a private .env file or secret file, or pass --local while npm run dev is running",
      ),
    };
  }
  const pool = new Pool(config);
  try {
    await migrate(pool);
    console.log("DirectApply database migrations verified.");
  } finally {
    await pool.end();
  }
}
