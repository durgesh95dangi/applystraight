import type { Pool } from "pg";
import { shortCache } from "../short-cache.ts";
import { CompanyError } from "../../src/shared/companies.ts";
import {
  boundedPage,
  requireUuid,
  type AdminConfiguration,
} from "../../src/shared/admin.ts";
import { adminAudit } from "../imports/repository.ts";
import { customerEligibility } from "../jobs/effective.ts";
type AlertCondition = {
  key: string;
  type: string;
  severity: "information" | "warning" | "critical";
  message: string;
  company_id?: string;
  board_id?: string;
  task_id?: string;
};
export function createMonitoringRepository(pool: Pool) {
  async function configuration(): Promise<AdminConfiguration> {
    return (
      await pool.query(
        "select configuration from public.admin_settings where id",
      )
    ).rows[0].configuration;
  }
  function range(params: URLSearchParams) {
    const from =
        params.get("from") ??
        new Date(Date.now() - 86400000).toISOString().slice(0, 10),
      to = params.get("to") ?? new Date().toISOString().slice(0, 10);
    for (const date of [from, to])
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date
      )
        throw new CompanyError(400, "INVALID_DATE", "Choose valid UTC dates.");
    if (from > to || Date.parse(to) - Date.parse(from) > 366 * 86400000)
      throw new CompanyError(
        400,
        "INVALID_DATE",
        "Choose a date range up to one year.",
      );
    return { from, to };
  }
  async function providers(params = new URLSearchParams()) {
    const dates = range(params);
    return (
      await pool.query(
        `with groups(provider,region) as(values('greenhouse','global'),('lever','global'),('lever','eu'),('ashby','global'),('workable','global'),('teamtailor','global'),('teamtailor','na'),('teamtailor','au'),('smartrecruiters','global'),('recruitee','global'),('bamboohr','global'),('greenhouse','eu'),('workday','global'),('rippling','global'),('gem','global')) select g.provider,g.region,
 (select count(*)::int from public.company_boards b where b.provider=g.provider and b.api_region=g.region) configured,
 (select count(*)::int from public.company_boards b where b.provider=g.provider and b.api_region=g.region and b.is_enabled) enabled,
 (select count(*)::int from public.company_boards b where b.provider=g.provider and b.api_region=g.region and b.last_successful_test_at is not null) verified,
 count(r.id)::int runs,count(r.id) filter(where r.status='completed')::int successes,count(r.id) filter(where r.status='failed')::int failures,count(distinct r.board_id) filter(where r.status in ('failed','retry') and not exists(select 1 from public.sync_runs newer where newer.board_id=r.board_id and newer.scheduled_at>r.scheduled_at and newer.status='completed'))::int failing_boards,count(distinct r.board_id)::int observed_boards,
 count(r.id) filter(where r.error_code='TIMEOUT')::int timeouts,count(r.id) filter(where r.error_code='PROVIDER_RATE_LIMIT')::int rate_limits,count(distinct r.board_id) filter(where r.error_code='PROVIDER_RATE_LIMIT' and not exists(select 1 from public.sync_runs newer where newer.board_id=r.board_id and newer.scheduled_at>r.scheduled_at and newer.status='completed'))::int active_rate_limited_boards,count(r.id) filter(where r.error_code in ('NOT_FOUND','ACCESS_DENIED','INVALID_CONFIG','SOURCE_CHANGED'))::int configuration_errors,
 case when sum(r.request_count)>0 then sum(r.retrieval_ms)/sum(r.request_count) end average_request_ms,max(r.completed_at) filter(where r.status='completed') last_success_at,max(r.completed_at) filter(where r.status='failed') last_failure_at
 from groups g left join public.company_boards b on b.provider=g.provider and b.api_region=g.region left join public.sync_runs r on r.board_id=b.id and r.scheduled_at>=$1::timestamptz and r.scheduled_at<$2::timestamptz+interval '1 day' group by g.provider,g.region order by g.provider,g.region`,
        [dates.from, dates.to],
      )
    ).rows.map((row) => ({
      ...row,
      success_rate:
        row.successes + row.failures
          ? Math.round(
              (row.successes * 10000) / (row.successes + row.failures),
            ) / 100
          : null,
    }));
  }
  async function queue(params = new URLSearchParams()) {
    const kind = params.get("task_type");
    if (
      kind &&
      ![
        "company_validate",
        "company_import",
        "connection_verify",
        "initial_sync",
        "scheduled",
        "manual_sync",
        "classification",
      ].includes(kind)
    )
      throw new CompanyError(
        400,
        "INVALID_TASK_TYPE",
        "Choose a supported task type.",
      );
    const rows = (
      await pool.query(
        `with tasks as(select r.id,r.trigger_type kind,r.status,r.scheduled_at created_at,r.started_at,r.completed_at,r.lease_expires_at,q.startafter,q.state native_state from public.sync_runs r left join directapply_auth.sync_queue_state() q on q.id=r.id union all select t.id,t.kind,t.status,t.created_at,t.started_at,t.completed_at,t.lease_expires_at,q.startafter,q.state from public.admin_tasks t left join directapply_auth.admin_queue_state() q on q.id=t.id) select kind,count(*) filter(where status='pending' and coalesce(startafter,created_at)<=clock_timestamp())::int pending,count(*) filter(where status in ('pending','retry') and startafter>clock_timestamp())::int scheduled,count(*) filter(where status='running' and lease_expires_at>clock_timestamp())::int running,count(*) filter(where status='retry')::int retrying,count(*) filter(where status='failed')::int failed,count(*) filter(where status='completed')::int completed,count(*) filter(where status='running' and lease_expires_at<=clock_timestamp())::int abandoned,
 extract(epoch from clock_timestamp()-min(created_at) filter(where status in ('pending','retry') and coalesce(startafter,created_at)<=clock_timestamp())) oldest_pending_seconds,avg(extract(epoch from started_at-created_at)) average_wait_seconds,avg(extract(epoch from completed_at-started_at)) average_processing_seconds,count(*) filter(where completed_at>=clock_timestamp()-interval '1 hour')::int processed_last_hour from tasks where ($1::text is null or kind=$1) group by kind order by kind`,
        [kind],
      )
    ).rows;
    if (!kind || kind === "classification") {
      const counts = (
        await pool.query(
          `select 'classification' kind,
 count(*) filter(where t.status='pending' and coalesce(q.state,'') not in ('active','retry') and coalesce(q.start_after,t.requested_at)<=clock_timestamp())::int pending,
 count(*) filter(where t.status='pending' and q.start_after>clock_timestamp())::int scheduled,
 count(*) filter(where t.status<>'completed' and q.state='active' and q.started_on+make_interval(secs=>q.expire_seconds)>clock_timestamp())::int running,
 count(*) filter(where t.status='pending' and q.state='retry')::int retrying,
 count(*) filter(where t.status='failed')::int failed,count(*) filter(where t.status='completed')::int completed,
 count(*) filter(where t.status<>'completed' and q.state='active' and q.started_on+make_interval(secs=>q.expire_seconds)<=clock_timestamp())::int abandoned,
 extract(epoch from clock_timestamp()-min(t.requested_at) filter(where t.status='pending' and coalesce(q.state,'')<>'active')) oldest_pending_seconds,
 avg(extract(epoch from q.started_on-t.requested_at)) average_wait_seconds,avg(extract(epoch from t.completed_at-q.started_on)) average_processing_seconds,
 count(*) filter(where t.completed_at>=clock_timestamp()-interval '1 hour')::int processed_last_hour
 from public.classification_tasks t left join directapply_auth.classification_queue_state() q on q.id=t.queue_id and t.generation=t.enqueued_generation`,
        )
      ).rows[0];
      rows.push(counts);
    }
    return rows;
  }
  async function quality(params = new URLSearchParams()) {
    const conditions: string[] = [],
      values: unknown[] = [];
    for (const field of [
      "company_id",
      "board_id",
      "source_provider",
      "job_category_id",
      "normalization_status",
    ]) {
      const value = params.get(field);
      if (value) {
        if (value.length > 100)
          throw new CompanyError(
            400,
            "INVALID_FILTER",
            "Filter value is too long.",
          );
        if (field.endsWith("_id") && field !== "job_category_id")
          requireUuid(value);
        values.push(value);
        conditions.push(`j.${field}=$${values.length}`);
      }
    }
    const where = conditions.length ? "where " + conditions.join(" and ") : "";
    // Reads every job: kept for a minute per filter (30 Dec 2026).
    const summary = await shortCache(
      `quality:${where}:${JSON.stringify(values)}`,
      60_000,
      async () =>
        (
          await pool.query(
            `select count(*)::int total,count(*) filter(where d.apply_url is not null and not('A usable official application URL is required.'=any(e.publication_errors)))::int valid_application_urls,count(*) filter(where d.apply_url is null)::int missing_application_urls,count(*) filter(where e.normalized_role_id is not null)::int classified_roles,count(*) filter(where e.normalized_role_id is null)::int unclassified_roles,count(*) filter(where coalesce(e.workplace_type,'')<>'remote' and not exists(select 1 from public.job_effective_locations l where l.job_id=j.id and (l.location_type='remote' or coalesce(l.country_code,'')<>'')))::int ambiguous_locations,count(*) filter(where e.workplace_type='unknown')::int unknown_workplace,count(*) filter(where e.employment_type='unknown')::int unknown_employment,count(*) filter(where nullif(btrim(d.description_text),'') is null)::int missing_descriptions,count(*) filter(where e.needs_review and exists(select 1 from public.companies ac where ac.id=j.company_id and ac.status='active'))::int needs_review,count(*) filter(where cardinality(e.publication_errors)>0)::int blocking_jobs,count(*) filter(where cardinality(e.publication_errors)>0 and j.source_status='active' and not j.duplicate_suppressed and not j.admin_blocked)::int active_blocking_jobs,count(*) filter(where j.duplicate_suppressed)::int suppressed_jobs,coalesce(sum(e.override_conflicts),0)::int override_conflicts,count(*) filter(where split_part(j.normalization_version,':',2)<>(select max(version)::text from public.normalization_rule_versions))::int outdated_normalization_versions from public.jobs j join public.job_effective_values e on e.job_id=j.id cross join lateral jsonb_to_record(e.data) d(apply_url text,description_text text) ${where}`,
            values,
          )
        ).rows[0],
    );
    const breakdown = params.get("breakdown") ?? "source_provider",
      column = [
        "company_id",
        "board_id",
        "source_provider",
        "job_category_id",
        "normalization_status",
      ].includes(breakdown)
        ? breakdown
        : "source_provider";
    const groups = (
      await pool.query(
        `select j.${column} group_key,count(*)::int jobs,count(*) filter(where e.needs_review and exists(select 1 from public.companies ac where ac.id=j.company_id and ac.status='active'))::int needs_review,count(*) filter(where cardinality(e.publication_errors)>0)::int blocking_jobs from public.jobs j join public.job_effective_values e on e.job_id=j.id ${where} group by j.${column} order by count(*) desc limit 100`,
        values,
      )
    ).rows;
    const candidates = (
      await pool.query(
        `select count(*)::int n from public.job_duplicate_candidates dc where review_status='pending' and exists(select 1 from public.jobs j where (j.id=dc.job_id or j.id=dc.candidate_job_id) ${conditions.length ? "and " + conditions.join(" and ") : ""})`,
        values,
      )
    ).rows[0].n;
    return {
      summary: {
        ...summary,
        potential_duplicates: candidates,
        missing_salary_is_blocking: false,
      },
      breakdown: column,
      groups,
    };
  }
  async function freshness() {
    return (
      await pool.query(
        `select count(*)::int total,count(*) filter(where j.first_seen_at>=date_trunc('day',clock_timestamp() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')::int discovered_today,count(*) filter(where j.first_seen_at>=clock_timestamp()-interval '24 hours')::int discovered_24h,count(*) filter(where j.first_seen_at>=clock_timestamp()-interval '7 days')::int discovered_7d,count(*) filter(where j.source_status='active')::int active,count(*) filter(where j.source_status='closed')::int closed,count(*) filter(where j.reopen_count>0)::int reopened,count(*) filter(where j.visibility_status='published')::int published,count(*) filter(where ${customerEligibility})::int customer_eligible,count(*) filter(where j.source_provider not in ('manual','smartrecruiters','workday','successfactors','json_api','html_page') and cs.enabled and j.last_seen_at<clock_timestamp()-interval '4 days')::int outdated_observations from public.jobs j join public.companies c on c.id=j.company_id left join public.company_sync_schedules cs on cs.company_id=j.company_id`,
      )
    ).rows[0];
  }
  // Counts over every board (the list below is capped), so the overview's
  // "overdue boards" and the overdue alert are exact.
  async function boardCounts() {
    const settings = await configuration();
    return (
      await pool.query(
        "select count(*)::int total,count(*) filter(where coalesce(cs.enabled,false) and b.is_enabled and b.last_successful_test_at is not null and c.status='active' and clock_timestamp()>coalesce(s.last_success_at,cs.updated_at,b.created_at)+make_interval(mins=>$1*1440))::int overdue from public.company_boards b join public.companies c on c.id=b.company_id join public.sync_board_settings s on s.board_id=b.id left join public.company_sync_schedules cs on cs.company_id=b.company_id",
        [settings.stale_interval_multiplier],
      )
    ).rows[0] as { total: number; overdue: number };
  }
  async function boards() {
    const settings = await configuration();
    return (
      await pool.query(
        "select b.id,b.company_id,b.board_name,b.provider,b.api_region,c.name company_name,s.consecutive_failures,s.last_failed_at,s.last_success_at,s.last_complete_snapshot_at,cs.next_run_at next_sync_at,s.consecutive_empty,coalesce(cs.enabled,false) sync_enabled,cs.daily_times,cs.timezone, coalesce(cs.enabled,false) and b.is_enabled and b.last_successful_test_at is not null and c.status='active' and clock_timestamp()>coalesce(s.last_success_at,cs.updated_at,b.created_at)+make_interval(mins=>$1*1440) stale from public.company_boards b join public.companies c on c.id=b.company_id join public.sync_board_settings s on s.board_id=b.id left join public.company_sync_schedules cs on cs.company_id=b.company_id order by s.last_success_at nulls first,b.id limit 10000",
        [settings.stale_interval_multiplier],
      )
    ).rows;
  }
  async function collect() {
    const config = await configuration(),
      started = performance.now();
    await pool.query("select 1");
    const databaseMs = performance.now() - started,
      workers = (
        await pool.query(
          "select id,kind,started_at,heartbeat_at,stopped_at,completed,failed,scheduler_last_at,scheduler_duration_ms,scheduler_next_at,configured_concurrency,extract(epoch from clock_timestamp()-heartbeat_at) age_seconds,extract(epoch from clock_timestamp()-started_at)::int uptime_seconds,(select count(*) from public.sync_runs r where r.worker_id=w.id and r.status='running' and r.lease_expires_at>clock_timestamp())+(select count(*) from public.admin_tasks t where t.worker_id=w.id and t.status='running' and t.lease_expires_at>clock_timestamp()) active_tasks from public.sync_workers w order by heartbeat_at desc limit 100",
        )
      ).rows.map((row) => ({
        ...row,
        // Shut down normally, or silent for over a day (left over from a
        // restart): history, not an outage.
        status:
          row.stopped_at || row.age_seconds > 86400
            ? "stopped"
            : row.age_seconds > config.worker_unavailable_seconds
              ? "unavailable"
              : row.age_seconds > config.worker_warning_seconds
                ? "degraded"
                : "healthy",
      }));
    const providerData = await providers(),
      queueData = await queue(),
      qualityData = await quality(),
      freshnessData = await freshness(),
      boardData = await boards(),
      boardTotals = await boardCounts(),
      // boards() is capped at 10,000 rows ordered oldest-success first, so the
      // newest success must come from the whole table, not that list.
      lastSuccessAt = (
        await pool.query(
          "select max(last_success_at) at from public.sync_board_settings",
        )
      ).rows[0].at as Date | null,
      imports = (
        await pool.query(
          "select status,count(*)::int batches,coalesce(sum(failed_rows),0)::int failed_rows from public.company_import_batches group by status",
        )
      ).rows;
    const lastScheduler = workers
      .filter((row) => row.scheduler_last_at && !row.stopped_at)
      .sort(
        (a, b) =>
          +new Date(b.scheduler_last_at) - +new Date(a.scheduler_last_at),
      )[0];
    const schedulerStatus = !lastScheduler
      ? "unknown"
      : Date.now() - +new Date(lastScheduler.scheduler_last_at) >
          config.scheduler_warning_seconds * 1000
        ? "unavailable"
        : "healthy";
    const conditions: AlertCondition[] = [];
    const live = workers.filter(
      (row) => !row.stopped_at && row.kind === "worker",
    );
    if (
      !live.some((row) => row.status === "healthy" || row.status === "degraded")
    )
      conditions.push({
        key: "workers.unavailable",
        type: "worker_unavailable",
        severity: "critical",
        message: "No current worker heartbeat is available.",
      });
    else if (live.some((row) => row.status === "degraded"))
      conditions.push({
        key: "workers.stale",
        type: "worker_stale",
        severity: "warning",
        message: "A worker heartbeat is delayed.",
      });
    if (schedulerStatus !== "healthy")
      conditions.push({
        key: "scheduler.inactive",
        type: "scheduler_inactive",
        severity: "critical",
        message:
          "The scheduler has not executed within its configured threshold.",
      });
    for (const row of queueData) {
      if (row.kind === "classification" && row.failed > 0)
        conditions.push({
          key: "classification.failures",
          type: "classification_failures",
          severity: "warning",
          message:
            "Job classification tasks exhausted their retry limit. Review and reprocess the failed jobs.",
        });
      if (Number(row.oldest_pending_seconds) > config.queue_warning_seconds)
        conditions.push({
          key: "queue.backlog:" + row.kind,
          type: "queue_backlog",
          severity: "warning",
          message:
            "Eligible " +
            row.kind +
            " tasks have exceeded the queue waiting threshold.",
        });
      if (row.abandoned)
        conditions.push({
          key: "queue.abandoned:" + row.kind,
          type: "abandoned_tasks",
          severity: "critical",
          message: "Expired " + row.kind + " attempts await queue recovery.",
        });
    }
    for (const b of boardData) {
      if (b.consecutive_failures >= config.board_failure_threshold)
        conditions.push({
          key: "board.failures:" + b.id,
          type: "repeated_sync_failures",
          severity: "warning",
          message: "The board has repeated synchronization failures.",
          company_id: b.company_id,
          board_id: b.id,
        });
    }
    // One summary alert, not one per board: a backlog after a large import
    // otherwise floods the alert list. Each board is listed under Freshness.
    const overdue = boardTotals.overdue;
    if (overdue)
      conditions.push({
        key: "boards.overdue",
        type: "overdue_board",
        severity: "warning",
        message: `${overdue.toLocaleString()} boards are overdue relative to their configured interval. See Monitoring → Freshness for the list.`,
      });
    for (const p of providerData) {
      if (p.active_rate_limited_boards)
        conditions.push({
          key: "provider.rate:" + p.provider + ":" + p.region,
          type: "provider_rate_limiting",
          severity: "warning",
          message:
            "Recent rate-limit responses were recorded for " +
            p.provider +
            " " +
            p.region +
            ".",
        });
      if (
        p.failing_boards >= config.provider_min_boards &&
        p.observed_boards &&
        (p.failing_boards * 100) / p.observed_boards >=
          config.provider_failure_percent
      )
        conditions.push({
          key: "provider.degraded:" + p.provider + ":" + p.region,
          type: "provider_degradation",
          severity: "warning",
          message:
            "Failures affect multiple " +
            p.provider +
            " " +
            p.region +
            " boards; inspect provider and configuration failures.",
        });
    }
    const anomalies = (
      await pool.query(
        "select distinct on(board_id) id,board_id,company_id,source_records,closed_jobs from public.sync_runs r where anomaly and anomaly_approved_at is null and scheduled_at>clock_timestamp()-interval '7 days' and not exists(select 1 from public.sync_runs newer where newer.board_id=r.board_id and newer.scheduled_at>r.scheduled_at and newer.status='completed' and newer.snapshot_complete and not newer.anomaly) order by board_id,scheduled_at desc limit 1000",
      )
    ).rows;
    for (const row of anomalies)
      conditions.push({
        key: "snapshot.anomaly:" + row.board_id,
        type:
          row.source_records === 0
            ? "unexpected_empty_snapshot"
            : "mass_closure_review",
        severity: "warning",
        message: "A complete snapshot needs administrator closure review.",
        company_id: row.company_id,
        board_id: row.board_id,
        task_id: row.id,
      });
    if (imports.some((row) => row.status === "failed" || row.failed_rows > 0))
      conditions.push({
        key: "imports.failed",
        type: "bulk_import_failure",
        severity: "warning",
        message: "Company imports contain failed batches or rows.",
      });
    if (
      qualityData.summary.total >= 10 &&
      (qualityData.summary.active_blocking_jobs * 100) /
        qualityData.summary.total >=
        config.quality_blocking_percent
    )
      conditions.push({
        key: "quality.blocking",
        type: "data_quality_deterioration",
        severity: "warning",
        message:
          "Active jobs with blocking publication issues exceed the quality threshold.",
      });
    const overall = conditions.some((c) => c.severity === "critical")
      ? "unavailable"
      : conditions.length
        ? "degraded"
        : schedulerStatus === "unknown"
          ? "unknown"
          : "healthy";
    return {
      data: {
        sampled_at: new Date().toISOString(),
        overall,
        database: {
          status: "healthy",
          query_ms: Math.round(databaseMs * 100) / 100,
        },
        workers,
        scheduler: {
          status: schedulerStatus,
          last_execution: lastScheduler?.scheduler_last_at ?? null,
          duration_ms: lastScheduler?.scheduler_duration_ms ?? null,
          next_expected: lastScheduler?.scheduler_next_at ?? null,
        },
        providers: providerData,
        queue: queueData,
        freshness: freshnessData,
        quality: qualityData,
        // The 200 boards longest without a successful sync; the full list
        // made every Monitoring response about 5 MB.
        boards: boardData.slice(0, 200),
        board_counts: boardTotals,
        imports,
        active_alert_conditions: conditions.length,
        last_success_at: lastSuccessAt,
      },
      conditions,
    };
  }
  async function sample() {
    const client = await pool.connect();
    try {
      await client.query("begin");
      if (
        !(
          await client.query(
            "select pg_try_advisory_xact_lock(681430170) locked",
          )
        ).rows[0].locked
      ) {
        await client.query("rollback");
        return;
      }
      const config = await configuration(),
        { data, conditions } = await collect();
      await client.query(
        "insert into public.monitoring_snapshots(id,sampled_at,data) values(true,clock_timestamp(),$1) on conflict(id) do update set sampled_at=excluded.sampled_at,data=excluded.data",
        [JSON.stringify(data)],
      );
      for (const condition of conditions)
        await client.query(
          "insert into public.operational_alerts(dedup_key,type,severity,message,company_id,board_id,task_id) values($1,$2,$3,$4,$5,$6,$7) on conflict(dedup_key) do update set severity=excluded.severity,message=excluded.message,last_detected_at=clock_timestamp(),occurrences=case when operational_alerts.last_notified_at<clock_timestamp()-make_interval(secs=>$8) then operational_alerts.occurrences+1 else operational_alerts.occurrences end,last_notified_at=case when operational_alerts.last_notified_at<clock_timestamp()-make_interval(secs=>$8) then clock_timestamp() else operational_alerts.last_notified_at end,status=case when operational_alerts.status='resolved' then 'open' else operational_alerts.status end,resolved_at=null,resolved_by=null,version=operational_alerts.version+1",
          [
            condition.key,
            condition.type,
            condition.severity,
            condition.message,
            condition.company_id ?? null,
            condition.board_id ?? null,
            condition.task_id ?? null,
            config.alert_cooldown_seconds,
          ],
        );
      await client.query(
        "update public.operational_alerts set status='resolved',resolved_at=clock_timestamp(),resolution_note='Reliable monitoring evidence indicates recovery.',version=version+1 where status<>'resolved' and dedup_key<>all($1::text[])",
        [conditions.map((c) => c.key)],
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  async function overview(params = new URLSearchParams()) {
    range(params);
    const saved = (
        await pool.query("select * from public.monitoring_snapshots where id")
      ).rows[0],
      config = await configuration();
    const alerts = await listAlerts(params);
    if (!saved)
      return {
        ...(await collect()).data,
        sampled_at: null,
        overall: "unknown",
        message: "No monitoring observation has been recorded yet.",
        alerts,
      };
    const stale =
      Date.now() - +new Date(saved.sampled_at) >
      config.monitor_poll_seconds * 2000;
    // Independent reads: run them together rather than one after another.
    const [providerRows, queueRows, qualityData] = await Promise.all([
      providers(params),
      queue(params),
      quality(params),
    ]);
    return {
      ...saved.data,
      overall: stale ? "unknown" : saved.data.overall,
      stale,
      alerts,
      providers: providerRows,
      queue: queueRows,
      quality: qualityData,
    };
  }
  async function listAlerts(params = new URLSearchParams()) {
    const page = boundedPage(params),
      filters: string[] = [],
      values: unknown[] = [];
    for (const key of ["status", "severity", "type"])
      if (params.get(key)) {
        values.push(params.get(key));
        filters.push(key + "=$" + values.length);
      }
    const where = filters.length ? "where " + filters.join(" and ") : "";
    return {
      items: (
        await pool.query(
          `select * from public.operational_alerts ${where} order by case severity when 'critical' then 0 when 'warning' then 1 else 2 end,last_detected_at desc,id limit 50 offset $${values.length + 1}`,
          [...values, (page - 1) * 50],
        )
      ).rows,
      total: (
        await pool.query(
          `select count(*)::int n from public.operational_alerts ${where}`,
          values,
        )
      ).rows[0].n,
      page,
      page_size: 50,
    };
  }
  async function alertAction(
    actor: string,
    id: string,
    action: string,
    note: unknown,
    version: unknown,
  ) {
    requireUuid(id);
    if (
      !["acknowledge", "resolve"].includes(action) ||
      typeof note !== "string" ||
      note.trim().length < 3 ||
      note.length > 1000 ||
      !Number.isInteger(version)
    )
      throw new CompanyError(
        400,
        "INVALID_ALERT_ACTION",
        "Choose an action and enter a note (3–1000 characters).",
      );
    const client = await pool.connect();
    try {
      await client.query("begin");
      const updated = await client.query(
        "update public.operational_alerts set status=$3,acknowledged_by=case when $3='acknowledged' then $2 else acknowledged_by end,acknowledged_at=case when $3='acknowledged' then clock_timestamp() else acknowledged_at end,resolved_by=case when $3='resolved' then $2 else null end,resolved_at=case when $3='resolved' then clock_timestamp() else null end,resolution_note=$4,version=version+1 where id=$1 and version=$5 returning id",
        [
          id,
          actor,
          action === "acknowledge" ? "acknowledged" : "resolved",
          note.trim(),
          version,
        ],
      );
      if (!updated.rowCount)
        throw new CompanyError(
          409,
          "VERSION_CONFLICT",
          "Reload this alert before changing it.",
        );
      await adminAudit(client, actor, "alert." + action, id, {}, note.trim());
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  return {
    configuration,
    collect,
    sample,
    overview,
    providers,
    queue,
    quality,
    freshness,
    boards,
    listAlerts,
    alertAction,
  };
}
