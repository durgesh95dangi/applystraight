import { Pool } from "pg";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";
const url = postgresUrlConfiguration(
  process.env,
  "SYNC_DATABASE_URL",
  "the private worker connection string",
);
const pool = new Pool({
  connectionString: url,
  options: "-c role=directapply_worker",
  connectionTimeoutMillis: 5000,
  max: 1,
});
try {
  const {
    rows: [data],
  } = await pool.query(`select
 (select count(*)::int from public.sync_workers where kind='worker' and stopped_at is null and heartbeat_at>clock_timestamp()-make_interval(secs=>(select (configuration->>'worker_unavailable_seconds')::int from public.admin_settings where id))) active_workers,
 (select count(*)::int from public.sync_runs where status in ('pending','retry')) sync_backlog,
 (select count(*)::int from public.admin_tasks where status in ('pending','retry')) admin_backlog,
 (select count(*)::int from public.sync_runs where status='running' and lease_expires_at<clock_timestamp())+(select count(*)::int from public.admin_tasks where status='running' and lease_expires_at<clock_timestamp()) expired_attempts,
 (select max(scheduler_last_at) from public.sync_workers where stopped_at is null) scheduler_last_at,
 (select (configuration->>'scheduler_warning_seconds')::int from public.admin_settings where id) scheduler_threshold_seconds,
 (select sampled_at from public.monitoring_snapshots where id) monitoring_sampled_at`);
  const healthy =
    data.active_workers > 0 &&
    data.expired_attempts === 0 &&
    data.scheduler_last_at &&
    Date.now() - +new Date(data.scheduler_last_at) <
      data.scheduler_threshold_seconds * 1000;
  console.log(
    JSON.stringify({ healthy: Boolean(healthy), database: "healthy", ...data }),
  );
  if (!healthy) process.exitCode = 1;
} catch {
  console.log(
    JSON.stringify({
      healthy: false,
      code: "DATABASE_UNAVAILABLE",
      database: "unavailable",
    }),
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
