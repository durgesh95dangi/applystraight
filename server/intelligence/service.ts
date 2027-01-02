import type { Pool } from "pg";
import { shortCache } from "../short-cache.ts";
import { mostFlaggedTitles } from "../roles/repository.ts";
import { readJson } from "../input.ts";
import {
  intelligenceKinds,
  type IntelligenceKind,
  type ClassificationInput,
} from "../../src/shared/intelligence.ts";
import {
  createIntelligenceRepository,
  invalid,
  transaction,
  bumpVersion,
  intelligenceAudit,
  enqueue,
} from "./repository.ts";
import {
  classify,
  eligibleRoles,
  normalizedText,
  normalizeTitle,
  phrase,
} from "./engine.ts";
import { importIntelligence, exportIntelligence } from "./csv.ts";
import { mergeIntelligence } from "./merge.ts";
import { findMatchingJobs, type MatchingPreferences } from "./matching.ts";
function ids(value: unknown) {
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.length > 100 ||
    value.some((v) => typeof v !== "string" || !/^[0-9a-f-]{36}$/.test(v))
  )
    invalid("Choose 1–100 job identifiers.");
  return [...new Set(value as string[])];
}
export function classificationInput(
  raw: Record<string, unknown>,
): ClassificationInput {
  const data: Record<string, string> = {};
  for (const key of [
    "title",
    "description",
    "department",
    "company",
    "provider",
  ]) {
    const value = raw[key];
    if (value === undefined) continue;
    if (
      typeof value !== "string" ||
      value.length > (key === "description" ? 60000 : 400) ||
      /\u0000/.test(value)
    )
      invalid("Check sample field types and size limits.");
    data[key] = value;
  }
  if (!data.title?.trim()) invalid("Enter a job title.");
  return data as ClassificationInput;
}
export function createIntelligenceService(
  pool: Pool,
  authorize: (request: Request) => Promise<{ id: string }>,
) {
  const repo = createIntelligenceRepository(pool),
    base = "/api/admin/intelligence";
  return async (request: Request, path: string) => {
    const actor = await authorize(request),
      url = new URL(request.url),
      route = path.slice(base.length),
      method = request.method;
    async function body() {
      const value = await readJson(request);
      if (!value || typeof value !== "object" || Array.isArray(value))
        invalid("Submit a JSON object.");
      return value as Record<string, unknown>;
    }
    if (method === "GET" && route === "/relevance-flags") {
      // Titles customers marked "Not relevant", most flagged first, per role.
      const days = Math.min(
        365,
        Math.max(1, Number(url.searchParams.get("days")) || 90),
      );
      return Response.json({
        rows: await mostFlaggedTitles(pool, { perRole: 20, days }),
        days,
      });
    }
    if (method === "GET" && route === "/ai-roles") {
      // AI role check (29 Dec 2026): new roles it suggested, and the latest
      // jobs it gave a role. A suggestion whose name now matches a role is
      // marked created.
      await pool.query(
        `update public.role_suggestions s set status='created', role_id=r.id, decided_at=clock_timestamp(), updated_at=clock_timestamp()
           from public.job_roles r
          where s.status='open' and lower(r.name)=lower(s.name)`,
      );
      const [suggestions, jobs, totals, missed, titleTotals] =
        await Promise.all([
          pool.query(
            `select s.key, s.name, s.definition, s.example_titles, s.job_count, s.status, s.role_id, s.updated_at
             from public.role_suggestions s
            order by (s.status='open') desc, s.job_count desc, s.name limit 200`,
          ),
          // 30 Dec 2026: with the publish state, so a job the next scan cannot
          // publish by itself gets a Publish button.
          pool.query(
            `select t.job_id, j.title_original title, t.role_id, r.name role_name, t.ai_model, t.ai_classified_at,
                  j.admin_version version, j.visibility_status, j.source_status, j.effective_publication_valid publishable
             from public.job_role_tags t join public.jobs j on j.id=t.job_id
             left join public.job_roles r on r.id=t.role_id
            where t.match_source='ai'
            order by t.ai_classified_at desc nulls last limit 100`,
          ),
          pool.query(
            `select count(*) filter (where match_source='ai')::int ai_roles,
                  count(*) filter (where ai_classified_at > clock_timestamp()-interval '24 hours')::int asked_24h
             from public.job_role_tags`,
          ),
          // Titles with a tech-looking word that the AI called not tech: not
          // imported, so an administrator can still say "this is tech".
          pool
            .query(
              `select c.title_key, c.title, c.checked_at,
                    (select count(*) from public.job_listings l where l.title_key=c.title_key and l.closed_at is null)::int open_listings
               from public.title_tech_checks c
              where c.source='ai' and not c.is_tech and (c.signal='weak' or c.ai_says_tech)
              order by c.checked_at desc limit 200`,
            )
            .catch(() => ({ rows: [] })),
          pool
            .query(
              `select count(*) filter (where source='ai')::int asked_24h,
                    count(*) filter (where is_tech)::int tech_24h
               from public.title_tech_checks where checked_at > clock_timestamp()-interval '24 hours'`,
            )
            .catch(() => ({ rows: [{ asked_24h: 0, tech_24h: 0 }] })),
        ]);
      return Response.json({
        suggestions: suggestions.rows,
        jobs: jobs.rows,
        totals: totals.rows[0],
        missed_titles: missed.rows,
        title_totals: titleTotals.rows[0],
      });
    }
    const techTitle = /^\/ai-roles\/tech-titles\/(.+)\/(tech|not-tech)$/.exec(
      route,
    );
    if (method === "POST" && techTitle) {
      // An administrator's answer wins over the AI. "Tech" scans the
      // companies that list the title soon, so the jobs are imported.
      const key = decodeURIComponent(techTitle[1]).slice(0, 500);
      const isTech = techTitle[2] === "tech";
      const result = await pool.query(
        `update public.title_tech_checks set is_tech=$2, source='admin', decided_by=$3, checked_at=clock_timestamp()
          where title_key=$1`,
        [key, isTech, actor.id],
      );
      if (!result.rowCount) invalid("Title not found.", 404);
      if (isTech)
        await pool.query(
          `update public.company_sync_schedules set next_run_at=clock_timestamp()
            where enabled and next_run_at>clock_timestamp()
              and company_id in (select company_id from public.job_listings where title_key=$1 and closed_at is null)`,
          [key],
        );
      return Response.json({ ok: true });
    }
    const dismiss = /^\/ai-roles\/suggestions\/(.+)\/dismiss$/.exec(route);
    if (method === "POST" && dismiss) {
      const key = decodeURIComponent(dismiss[1]).slice(0, 80);
      const result = await pool.query(
        `update public.role_suggestions set status='dismissed', decided_by=$2, decided_at=clock_timestamp(), updated_at=clock_timestamp()
          where key=$1 and status='open'`,
        [key, actor.id],
      );
      if (!result.rowCount) invalid("Suggestion not found.", 404);
      return Response.json({ ok: true });
    }
    if (method === "GET" && route === "/role-jobs") {
      // Jobs found per role (job_role_tags, the role customers see) in the
      // last 24 hours, the last 7 days, this calendar month (UTC) and all time,
      // plus how many are open now. Sortable, filterable, 50 a page.
      const params = url.searchParams;
      const q = (params.get("q") ?? "").trim().slice(0, 100);
      const category = (params.get("category") ?? "").slice(0, 80);
      const status = params.get("status") ?? "on";
      const sorts: Record<string, string> = {
        jobs_24h: "jobs_24h",
        jobs_7d: "jobs_7d",
        jobs_month: "jobs_month",
        jobs_total: "jobs_total",
        open_jobs: "open_jobs",
        companies: "companies",
        name: "lower(r.name)",
      };
      const sortKey = sorts[params.get("sort") ?? ""]
        ? (params.get("sort") as string)
        : "jobs_24h";
      const dir =
        params.get("dir") === "asc" ||
        (sortKey === "name" && !params.get("dir"))
          ? "asc"
          : "desc";
      const page = Math.min(1000, Math.max(1, Number(params.get("page")) || 1));
      const where = `($1='' or strpos(lower(r.name),lower($1))>0) and ($2='' or r.category_id=$2) and ($3='all' or r.is_enabled=($3='on'))`;
      const counts = `select t.role_id,
          count(*) filter (where j.first_seen_at>=clock_timestamp()-interval '24 hours')::int jobs_24h,
          count(*) filter (where j.first_seen_at>=clock_timestamp()-interval '7 days')::int jobs_7d,
          count(*) filter (where j.first_seen_at>=date_trunc('month',clock_timestamp() at time zone 'UTC') at time zone 'UTC')::int jobs_month,
          count(*)::int jobs_total,
          count(*) filter (where j.source_status='active')::int open_jobs,
          count(distinct j.company_id)::int companies,
          max(j.first_seen_at) latest_job_at
        from public.job_role_tags t join public.jobs j on j.id=t.job_id
        where t.role_id is not null group by t.role_id`;
      const values = [
        q,
        category,
        ["on", "off", "all"].includes(status) ? status : "on",
      ];
      const [rows, total, summary] = await Promise.all([
        pool.query(
          `with s as (${counts})
           select r.id,r.name,r.is_enabled,r.category_id,c.name category_name,
                  coalesce(s.jobs_24h,0) jobs_24h,coalesce(s.jobs_7d,0) jobs_7d,coalesce(s.jobs_month,0) jobs_month,
                  coalesce(s.jobs_total,0) jobs_total,coalesce(s.open_jobs,0) open_jobs,coalesce(s.companies,0) companies,s.latest_job_at
             from public.job_roles r
             left join public.job_categories c on c.id=r.category_id
             left join s on s.role_id=r.id
            where ${where}
            order by ${sorts[sortKey]} ${dir} nulls last,lower(r.name),r.id
            limit 50 offset $4`,
          [...values, (page - 1) * 50],
        ),
        pool.query(
          `select count(*)::int n from public.job_roles r where ${where}`,
          values,
        ),
        pool.query(
          `select count(*) filter (where j.first_seen_at>=clock_timestamp()-interval '24 hours')::int jobs_24h,
                  count(*) filter (where j.first_seen_at>=clock_timestamp()-interval '7 days')::int jobs_7d,
                  count(*) filter (where j.first_seen_at>=date_trunc('month',clock_timestamp() at time zone 'UTC') at time zone 'UTC')::int jobs_month,
                  count(*)::int jobs_total,
                  count(*) filter (where t.role_id is not null and j.first_seen_at>=clock_timestamp()-interval '24 hours')::int with_role_24h,
                  count(*) filter (where t.role_id is not null and j.first_seen_at>=date_trunc('month',clock_timestamp() at time zone 'UTC') at time zone 'UTC')::int with_role_month,
                  count(*) filter (where t.role_id is not null)::int with_role_total,
                  to_char(date_trunc('month',clock_timestamp() at time zone 'UTC'),'YYYY-MM-DD') month_start
             from public.jobs j left join public.job_role_tags t on t.job_id=j.id`,
        ),
      ]);
      return Response.json({
        rows: rows.rows,
        total: total.rows[0].n,
        summary: summary.rows[0],
        page,
        page_size: 50,
        sort: sortKey,
        dir,
      });
    }
    if (method === "GET" && route === "/unmatched-titles") {
      // Open listings whose title matched no role, grouped by normalized title.
      const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
      const days = Math.min(
        365,
        Math.max(1, Number(url.searchParams.get("days")) || 30),
      );
      const page = Math.min(
        1000,
        Math.max(1, Number(url.searchParams.get("page")) || 1),
      );
      const where = `l.closed_at is null and cardinality(l.role_ids)=0 and l.title_key<>'' and l.last_seen_at>=clock_timestamp()-make_interval(days=>$1::int) and ($2='' or strpos(l.title_key,lower($2))>0)`;
      const [rows, total] = await Promise.all([
        pool.query(
          `select l.title_key,min(l.title) sample_title,count(*)::int open_jobs,count(distinct l.company_id)::int companies,max(l.first_seen_at) latest_seen,(array_agg(distinct c.name))[1:3] sample_companies
             from public.job_listings l join public.companies c on c.id=l.company_id
            where ${where}
            group by l.title_key order by open_jobs desc,companies desc,l.title_key limit 25 offset $3`,
          [days, q, (page - 1) * 25],
        ),
        pool.query(
          `select count(distinct l.title_key)::int titles,count(*)::int jobs from public.job_listings l where ${where}`,
          [days, q],
        ),
      ]);
      return Response.json({
        rows: rows.rows,
        total_titles: total.rows[0].titles,
        total_jobs: total.rows[0].jobs,
        page,
        page_size: 25,
      });
    }
    if (method === "GET" && route === "/configuration") {
      const config = await repo.configuration();
      const roleTitles = [
        ...config.roles
          .filter((r) => r.is_enabled)
          .map((r) => ({
            role_id: r.id,
            title: normalizeTitle(String(r.name)).title,
            phrase: false,
          })),
        ...config.aliases
          .filter((a) => a.is_enabled)
          .map((a) => ({
            role_id: String(a.role_id),
            title: String(a.normalized_title),
            phrase: a.match_type === "phrase",
          })),
      ];
      const aliasConflicts = config.aliases.filter(
        (a) =>
          a.is_enabled &&
          roleTitles.some(
            (b) =>
              b.role_id !== a.role_id &&
              (b.title === a.normalized_title ||
                (a.match_type === "phrase" &&
                  phrase(b.title, String(a.normalized_title))) ||
                (b.phrase && phrase(String(a.normalized_title), b.title))),
          ),
      );
      const skillConflicts = [
        ...config.skill_aliases.filter(
          (a) =>
            config.skill_aliases.some(
              (b) =>
                b.id !== a.id &&
                b.skill_id !== a.skill_id &&
                b.normalized_name === a.normalized_name &&
                a.is_enabled &&
                b.is_enabled,
            ) ||
            config.skills.some(
              (s) =>
                s.id !== a.skill_id &&
                s.is_enabled &&
                normalizedText(String(s.name)) === a.normalized_name,
            ),
        ),
        ...config.skills.filter(
          (skill) =>
            skill.is_enabled &&
            config.skills.some(
              (other) =>
                other.id !== skill.id &&
                other.is_enabled &&
                normalizedText(String(other.name)) ===
                  normalizedText(String(skill.name)),
            ),
        ),
      ];
      return Response.json({
        ...config,
        conflicts: { aliases: aliasConflicts, skills: skillConflicts },
      });
    }
    if (method === "GET" && (route === "" || route === "/overview"))
      // Counts over every job: kept for 30 seconds (30 Dec 2026).
      return Response.json(
        await shortCache("intelligence.overview", 30_000, () =>
          repo.overview(),
        ),
      );
    if (method === "GET" && route === "/review")
      return Response.json(await repo.review(url.searchParams));
    if (method === "GET" && route === "/batches")
      return Response.json(await repo.batches());
    const jobMatch = /^\/job\/([0-9a-f-]{36})$/.exec(route);
    if (method === "GET" && jobMatch) {
      const row = (
        await pool.query(
          "select j.id,c.status,c.result,c.last_classified_at,t.status queue_status,t.error_code,exists(select 1 from public.classification_overrides where job_id=j.id) protected_override from public.jobs j left join public.job_classifications c on c.job_id=j.id left join public.classification_tasks t on t.job_id=j.id where j.id=$1",
          [jobMatch[1]],
        )
      ).rows[0];
      if (!row) invalid("Job not found.", 404);
      return Response.json(row);
    }
    if (method === "GET" && route === "/activity") {
      const page = Number(url.searchParams.get("page") ?? 1);
      if (!Number.isSafeInteger(page) || page < 1 || page > 100000)
        invalid("Choose a valid activity page.");
      const event = url.searchParams.get("event") ?? "";
      const total = (
        await pool.query(
          "select count(*)::int n from public.classification_logs where ($1='' or event=$1)",
          [event],
        )
      ).rows[0].n;
      const rows = (
        await pool.query(
          "select * from public.classification_logs where ($1='' or event=$1) order by created_at desc,id limit 25 offset $2",
          [event, (page - 1) * 25],
        )
      ).rows;
      return Response.json({ rows, total, page, page_size: 25 });
    }
    if (method === "POST" && route === "/matching-preview")
      return Response.json(
        await findMatchingJobs(
          pool,
          await repo.configuration(),
          (await body()) as MatchingPreferences,
        ),
      );
    if (method === "POST" && route === "/test") {
      const raw = await body(),
        input = classificationInput(raw),
        config = await repo.configuration(),
        result = classify(input, config),
        preference = typeof raw.preference === "string" ? raw.preference : "";
      const matching = eligibleRoles(config, [preference]);
      return Response.json({
        ...result,
        matching_preview: {
          preference,
          eligible_roles: [...matching.keys()],
          included: result.assigned.some((r) => matching.has(r.role_id)),
        },
      });
    }
    if (method === "POST" && route === "/impact")
      return Response.json(await repo.impact(await body()));
    if (method === "POST" && route === "/backfill") {
      const raw = await body();
      return Response.json(
        await repo.backfill(
          raw.scope as Record<string, unknown>,
          raw.expected_total,
          actor.id,
        ),
      );
    }
    if (method === "POST" && route === "/reprocess")
      return Response.json(
        await repo.reprocess(ids((await body()).job_ids), actor.id),
      );
    if (method === "POST" && route === "/override") {
      const raw = await body();
      return Response.json(
        await repo.override(ids(raw.job_ids), raw, actor.id),
      );
    }
    if (method === "POST" && route === "/approve") {
      const raw = await body(),
        jobIds = ids(raw.job_ids);
      for (const jobId of jobIds) {
        const result = (
          await pool.query(
            "select result from public.job_classifications where job_id=$1",
            [jobId],
          )
        ).rows[0]?.result;
        if (!result?.assigned?.length)
          invalid("This job has no suggestions to approve.");
        await repo.override(
          [jobId],
          {
            role_ids: result.assigned.map(
              (r: { role_id: string }) => r.role_id,
            ),
            reason: "Administrator approved suggested roles.",
          },
          actor.id,
        );
      }
      return Response.json({ updated: jobIds.length });
    }
    if (method === "POST" && route === "/release-override") {
      const raw = await body();
      const jobIds = ids(raw.job_ids);
      await transaction(pool, actor.id, async (db) => {
        for (const id of jobIds) {
          await db.query(
            "select pg_advisory_xact_lock(hashtextextended($1,13))",
            [id],
          );
          await db.query(
            "delete from public.classification_overrides where job_id=$1",
            [id],
          );
          await enqueue(db, id);
          await intelligenceAudit(
            db,
            actor.id,
            "classification.override_released",
            null,
            {},
            id,
          );
        }
      });
      return Response.json({ queued: jobIds.length });
    }
    if (method === "PATCH" && route === "/settings") {
      const raw = await body(),
        configuration = raw.configuration as Record<string, unknown>;
      if (!Number.isInteger(raw.expected_version))
        invalid("Supply the current configuration version.");
      if (
        !configuration ||
        typeof configuration !== "object" ||
        Array.isArray(configuration)
      )
        invalid("Supply classification settings.");
      const current = (await repo.configuration()).settings;
      if (Object.keys(configuration).some((k) => !Object.hasOwn(current, k)))
        invalid("Unsupported classification setting.");
      const next = { ...current, ...configuration };
      for (const [key, value] of Object.entries(next))
        if (
          typeof value !== "number" ||
          !Number.isInteger(value) ||
          value < 0 ||
          value >
            (key === "batch_size" ? 100 : key === "max_attempts" ? 3 : 100)
        )
          invalid("Use bounded whole-number settings.");
      if (
        next.title_weight + next.skill_weight !== 100 ||
        next.assign_threshold < 1 ||
        next.review_threshold < next.assign_threshold ||
        next.batch_size < 1 ||
        next.max_attempts < 1
      )
        invalid(
          "Weights must sum to 100; review threshold must be at least assignment threshold.",
        );
      await transaction(
        pool,
        actor.id,
        async (db) => {
          await db.query(
            "update public.classification_settings set configuration=$1 where id",
            [JSON.stringify(next)],
          );
          await bumpVersion(db, actor.id);
          await intelligenceAudit(
            db,
            actor.id,
            "classification.settings",
            null,
            next,
          );
        },
        raw.expected_version,
      );
      return Response.json(next);
    }
    const match =
      /^\/(categories|families|roles|aliases|relationships|skill_categories|skills|skill_aliases|role_skills|rules)(?:\/([a-z0-9-]{1,80}))?(?:\/(merge))?$/.exec(
        route,
      );
    if (match) {
      const kind = match[1] as IntelligenceKind,
        id = match[2];
      if (!intelligenceKinds.includes(kind)) invalid("Unsupported collection.");
      if (match[3] && method === "POST") {
        const raw = await body();
        if (
          !["roles", "skills"].includes(kind) ||
          typeof raw.target_id !== "string"
        )
          invalid("Choose a role or skill merge target.");
        return Response.json(
          await mergeIntelligence(
            pool,
            kind as "roles" | "skills",
            id,
            raw.target_id,
            actor.id,
            raw.expected_version,
          ),
        );
      }
      if (method === "GET")
        return Response.json(
          id
            ? await repo.detail(kind, id)
            : await repo.list(kind, url.searchParams),
        );
      if (method === "DELETE" && id)
        return Response.json(
          await repo.remove(
            kind,
            id,
            actor.id,
            (await body()).expected_version,
          ),
        );
      if ((method === "POST" && !id) || (method === "PATCH" && id))
        return Response.json(
          await repo.write(kind, await body(), actor.id, id),
        );
    }
    const csv =
      /^\/(export|template|import)\/(categories|families|roles|aliases|relationships|skill_categories|skills|skill_aliases|role_skills|rules)$/.exec(
        route,
      );
    if (csv) {
      const kind = csv[2] as IntelligenceKind;
      if (method === "GET" && csv[1] !== "import")
        return new Response(
          await exportIntelligence(pool, kind, csv[1] === "template"),
          {
            headers: {
              "Content-Type": "text/csv; charset=utf-8",
              "Content-Disposition": `attachment; filename="${kind}.csv"`,
            },
          },
        );
      if (method === "POST" && csv[1] === "import") {
        const raw = await body();
        if (typeof raw.preview !== "boolean")
          invalid("Preview must be true or false.");
        return Response.json(
          await importIntelligence(
            pool,
            kind,
            raw.csv,
            actor.id,
            raw.expected_version,
            raw.preview,
          ),
        );
      }
    }
    if (method === "GET" && route === "/matching") {
      const { rows } = await pool.query(
        "select version, weights, updated_at from public.customer_matching_settings where id = true",
      );
      return Response.json(
        rows[0] ?? { version: 1, weights: {}, updated_at: null },
      );
    }
    if (method === "PATCH" && route === "/matching") {
      const raw = await body();
      const expectedVersion = raw.expected_version;
      if (
        typeof expectedVersion !== "number" ||
        !Number.isInteger(expectedVersion)
      ) {
        invalid("Provide expected_version.");
      }
      const partial = raw.weights;
      if (!partial || typeof partial !== "object" || Array.isArray(partial)) {
        invalid("Provide a weights configuration object.");
      }
      return Response.json(
        await transaction(pool, actor.id, async (client) => {
          const cur = await client.query(
            "select version, weights from public.customer_matching_settings where id = true for update",
          );
          if (!cur.rows[0]) invalid("Matching settings unavailable.");
          if (Number(cur.rows[0].version) !== expectedVersion) {
            invalid(
              "Matching settings changed concurrently. Reload and retry.",
            );
          }
          const nextWeights = {
            ...(cur.rows[0].weights as Record<string, number>),
          };
          for (const [key, val] of Object.entries(
            partial as Record<string, unknown>,
          )) {
            if (
              !(key in nextWeights) ||
              typeof val !== "number" ||
              !Number.isFinite(val) ||
              val < 0 ||
              val > 100
            ) {
              invalid(`Invalid matching weight setting: ${key}`);
            }
            nextWeights[key] = val;
          }
          const { rows } = await client.query(
            "update public.customer_matching_settings set weights = $1::jsonb where id = true returning version, weights, updated_at",
            [JSON.stringify(nextWeights)],
          );
          return rows[0];
        }),
      );
    }
    return Response.json(
      { error: "Job Intelligence endpoint not found." },
      { status: 404 },
    );
  };
}
