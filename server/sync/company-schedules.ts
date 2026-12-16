import type { Pool, PoolClient } from "pg";
import { CompanyError } from "../../src/shared/companies.ts";
import { frequencyGrade, scheduleFrequencies } from "../../src/shared/sync.ts";
import { adminAudit } from "../imports/repository.ts";
const validId = (id: string) =>
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);
const frequencyOf = (row?: Record<string, any>) =>
  row?.frequency_mode === "fixed"
    ? "fixed"
    : row?.grade_override
      ? "grade_" + String(row.grade_override).toLowerCase()
      : "auto";
async function cycleHours(db: Pick<Pool, "query">) {
  const c = (
    await db.query("select configuration from public.sync_settings where id")
  ).rows[0].configuration;
  return {
    A: Number(c.grade_a_hours ?? 4),
    B: Number(c.grade_b_hours ?? 8),
    C: Number(c.grade_c_hours ?? 12),
    D: Number(c.daily_hours ?? 24),
  };
}
export function createCompanyScheduleRepository(pool: Pool) {
  async function get(id: string, db: Pick<Pool, "query"> | PoolClient = pool) {
    if (!validId(id))
      throw new CompanyError(400, "INVALID_INPUT", "Invalid company ID.");
    const company = (
      await db.query(
        "select id,name,status from public.companies where id=$1",
        [id],
      )
    ).rows[0];
    if (!company)
      throw new CompanyError(404, "NOT_FOUND", "Company not found.");
    const row = (
      await db.query(
        "select * from public.company_sync_schedules where company_id=$1",
        [id],
      )
    ).rows[0];
    return {
      ...(row ?? {
        company_id: id,
        enabled: false,
        timezone: "Asia/Kolkata",
        daily_times: ["09:00", "21:00"],
        version: 0,
        next_run_at: null,
        frequency_mode: "adaptive",
        tier: "normal",
        tier_override: null,
        new_jobs_14d: 0,
        posting_score: 0,
        score_grade: "D",
        grade: "D",
        grade_override: null,
        boost_until: null,
        new_jobs_7d: 0,
        new_jobs_30d: 0,
        priority_next_run_at: null,
        priority_last_queued_at: null,
      }),
      frequency: frequencyOf(row),
      company,
      // Cycle hours for each grade, so the admin page can explain the schedule.
      cycles: await cycleHours(db),
    };
  }
  async function save(
    id: string,
    actor: string,
    raw: unknown,
    transaction?: PoolClient,
  ) {
    if (!validId(id) || !raw || typeof raw !== "object" || Array.isArray(raw))
      throw new CompanyError(
        400,
        "INVALID_INPUT",
        "Submit a company schedule.",
      );
    const data = raw as Record<string, unknown>;
    if (
      Object.keys(data).some(
        (k) =>
          ![
            "version",
            "enabled",
            "timezone",
            "daily_times",
            "frequency",
          ].includes(k),
      ) ||
      (data.frequency !== undefined &&
        !(scheduleFrequencies as readonly unknown[]).includes(
          data.frequency,
        )) ||
      typeof data.enabled !== "boolean" ||
      !Number.isSafeInteger(data.version) ||
      Number(data.version) < 0 ||
      typeof data.timezone !== "string" ||
      data.timezone.length > 100 ||
      !Array.isArray(data.daily_times) ||
      data.daily_times.length < 1 ||
      data.daily_times.length > 3 ||
      data.daily_times.some(
        (t) => typeof t !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t),
      ) ||
      new Set(data.daily_times).size !== data.daily_times.length
    )
      throw new CompanyError(
        400,
        "INVALID_INPUT",
        "Choose one to three distinct daily times, a timezone and valid version.",
      );
    const times = (data.daily_times as string[]).slice().sort();
    const client = transaction ?? (await pool.connect());
    try {
      if (!transaction) await client.query("begin");
      await client.query("select pg_advisory_xact_lock(681430130)");
      await client.query("select set_config('directapply.actor_id',$1,true)", [
        actor,
      ]);
      if (
        !(
          await client.query(
            "select 1 from public.companies where id=$1 for share",
            [id],
          )
        ).rowCount
      )
        throw new CompanyError(404, "NOT_FOUND", "Company not found.");
      if (
        !(
          await client.query("select 1 from pg_timezone_names where name=$1", [
            data.timezone,
          ])
        ).rowCount
      )
        throw new CompanyError(
          400,
          "INVALID_INPUT",
          "Choose a valid IANA timezone.",
        );
      const minimum = Number(
        (
          await client.query(
            "select configuration->>'minimum_interval_minutes' minimum from public.sync_settings where id",
          )
        ).rows[0].minimum,
      );
      const minutes = times.map(
        (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)),
      );
      if (
        times.length > 1 &&
        minutes.some(
          (m, i) =>
            (minutes[(i + 1) % minutes.length] - m + 1440) % 1440 < minimum,
        )
      )
        throw new CompanyError(
          400,
          "INVALID_INPUT",
          `Daily runs must be at least ${minimum} minutes apart.`,
        );
      const previous = (
        await client.query(
          "select * from public.company_sync_schedules where company_id=$1 for update",
          [id],
        )
      ).rows[0];
      if ((previous?.version ?? 0) !== data.version)
        throw new CompanyError(
          409,
          "STALE_VERSION",
          "Schedule changed. Reload before saving.",
        );
      const frequency =
        (data.frequency as string | undefined) ??
        (previous
          ? frequencyOf(previous)
          : times.join(",") === "09:00,21:00"
            ? "auto"
            : "fixed");
      const mode = frequency === "fixed" ? "fixed" : "adaptive",
        override = frequencyGrade(frequency);
      // Fixed: next wall-clock slot. Adaptive: keep an existing due time, or
      // start within 30 minutes so a newly enabled company is scraped soon.
      await client.query(
        `insert into public.company_sync_schedules(company_id,enabled,timezone,daily_times,next_run_at,updated_by,frequency_mode,grade_override) values($1,$2,$3,$4::time[],case when not $2 then null when $6='fixed' then directapply_auth.next_company_sync($3,$4::time[],clock_timestamp()) else clock_timestamp()+random()*interval '30 minutes' end,$5,$6,$7) on conflict(company_id) do update set enabled=excluded.enabled,timezone=excluded.timezone,daily_times=excluded.daily_times,next_run_at=case when not excluded.enabled then null when excluded.frequency_mode='fixed' then excluded.next_run_at when company_sync_schedules.enabled and company_sync_schedules.frequency_mode='adaptive' and company_sync_schedules.next_run_at is not null then company_sync_schedules.next_run_at else excluded.next_run_at end,frequency_mode=excluded.frequency_mode,grade_override=excluded.grade_override,updated_by=excluded.updated_by,version=company_sync_schedules.version+1,updated_at=clock_timestamp()`,
        [id, data.enabled, data.timezone, times, actor, mode, override],
      );
      // Priority lane follows the effective grade; a new pin is scanned soon.
      await client.query(
        `update public.company_sync_schedules set priority_next_run_at=case
           when not enabled or directapply_auth.grade_rank(coalesce(grade_override,grade))=0 then null
           when priority_next_run_at is null or $2::boolean then clock_timestamp()+random()*interval '30 minutes'
           else priority_next_run_at end
         where company_id=$1`,
        [id, (previous?.grade_override ?? null) !== override],
      );
      await adminAudit(client, actor, "company.sync_schedule_updated", id, {
        enabled: data.enabled,
        timezone: data.timezone,
        daily_times: times,
        frequency,
      });
      if (!transaction) await client.query("commit");
    } catch (error) {
      if (!transaction) await client.query("rollback");
      throw error;
    } finally {
      if (!transaction) client.release();
    }
    return get(id, transaction ?? pool);
  }
  return { get, save };
}
