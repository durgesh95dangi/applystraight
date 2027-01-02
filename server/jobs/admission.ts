import type { IntelligenceConfig } from "../../src/shared/intelligence.ts";
import type {
  NormalizationInput,
  NormalizedJob,
} from "../../src/shared/normalization.ts";
import { validateNormalizedJob } from "../normalization/quality.ts";
import { classify } from "../intelligence/engine.ts";
import {
  BASELINE_MAX_AGE_DAYS,
  NEW_JOB_MAX_AGE_DAYS,
} from "../../src/shared/jobs-discovery.ts";
import { publicationTimestamp } from "../normalization/values.ts";
import { rulesFromIntelligence } from "../roles/repository.ts";
import { techSignal } from "../roles/tech-title.ts";
import { loadConfiguration } from "../intelligence/repository.ts";
import { titleKey } from "./listings.ts";
import type { Pool } from "pg";

const DAY_MS = 86_400_000;

export type PublicationWindow = "inWindow" | "outsideWindow" | "unknownDate";

/**
 * Rolling staleness check. A job is "inWindow" when its posting date is within
 * maxAgeDays of now (future dates count as in window). It no longer depends on a
 * fixed 09:00 Asia/Kolkata calendar day: newness comes from the job ID being
 * unseen, and the date only filters out old listings.
 */
export function publicationWindowDecision(
  value: unknown,
  now: number,
  maxAgeDays: number = NEW_JOB_MAX_AGE_DAYS,
): PublicationWindow {
  const published = publicationTimestamp(value);
  if (!published) return "unknownDate";
  const at = Date.parse(published);
  if (!Number.isFinite(at)) return "unknownDate";
  return now - at <= maxAgeDays * DAY_MS ? "inWindow" : "outsideWindow";
}

export type AdmissionOptions = {
  /** True on a board's first successful sync: use the baseline age. */
  baseline?: boolean;
  /** Longer than NEW_JOB_MAX_AGE_DAYS after a gap in full scans (scan-plan.ts). */
  maxAgeDays?: number;
  /** When the listing index first saw this job. */
  firstSeenAt?: Date | string | null;
};

/** A job is judged on the day we first saw it for this long, so one whose page
 * failed, or whose title was marked tech later, is not lost. */
const FIRST_SEEN_GRACE_DAYS = 7;

/**
 * The age limit for a job not stored yet. A posting date without a time counts
 * to the end of its day: "28 Dec" may mean late on the 28th.
 */
export function newJobWindow(
  value: unknown,
  now: number,
  options: AdmissionOptions = {},
): PublicationWindow {
  const published = publicationTimestamp(value);
  const seen = options.firstSeenAt
    ? new Date(options.firstSeenAt).getTime()
    : NaN;
  // No date: known for longer than the grace days is not new. Without this a
  // job deleted at 30 days would be added again.
  if (!published)
    return now - seen > FIRST_SEEN_GRACE_DAYS * DAY_MS
      ? "outsideWindow"
      : "unknownDate";
  if (options.baseline)
    return publicationWindowDecision(published, now, BASELINE_MAX_AGE_DAYS);
  const at =
    seen < now && now - seen <= FIRST_SEEN_GRACE_DAYS * DAY_MS ? seen : now;
  const dateOnly = Date.parse(published) % DAY_MS === 0;
  return publicationWindowDecision(
    published,
    at,
    (options.maxAgeDays ?? NEW_JOB_MAX_AGE_DAYS) + (dateOnly ? 1 : 0),
  );
}

/**
 * Titles marked tech in public.title_tech_checks (by the AI or an
 * administrator), as listing title keys.
 */
export async function loadTechTitles(db: Pick<Pool, "query">) {
  try {
    const result = await db.query<{ title_key: string }>(
      "select title_key from public.title_tech_checks where is_tech",
    );
    return new Set(result.rows.map((row) => row.title_key));
  } catch (error) {
    // Before the migration the table does not exist: words still apply.
    if ((error as { code?: string }).code === "42P01") return new Set<string>();
    throw error;
  }
}

/** The admission policy with the tech titles loaded. */
export async function loadAdmissionPolicy(db: Pick<Pool, "query">) {
  const [config, techTitles] = await Promise.all([
    loadConfiguration(db),
    loadTechTitles(db),
  ]);
  return createAdmissionPolicy(config, techTitles);
}

export function createAdmissionPolicy(
  config: IntelligenceConfig,
  techTitles: ReadonlySet<string> = new Set(),
) {
  /**
   * Durga, 30 Dec 2026: never miss a tech job. A title with a clear tech word,
   * or one the AI or an administrator marked tech, is imported even when it
   * matches no import role (the role is then found by the AI or in review).
   */
  const isTechTitle = (title: string | null | undefined) =>
    techSignal(title ?? "") === "strong" ||
    techTitles.has(titleKey(title ?? ""));
  const enabled = new Set(
    config.roles
      .filter(
        (role) =>
          role.import_enabled &&
          role.is_enabled &&
          config.categories.some(
            (category) =>
              category.id === role.category_id && category.is_enabled,
          ) &&
          (!role.family_id ||
            config.families.some(
              (family) => family.id === role.family_id && family.is_enabled,
            )),
      )
      .map((role) => role.id),
  );
  // One classification per source object: admission and role() share it.
  const cache = new WeakMap<object, ReturnType<typeof classify>>();
  function classifySource(source: NormalizationInput, company: string) {
    const cached = cache.get(source);
    if (cached) return cached;
    const result = classify(
      {
        title: source.title,
        description: source.description_html || source.description_text || "",
        department: (source.source_departments ?? [])
          .map((d) => d.name)
          .filter(Boolean)
          .join(" "),
        company,
        provider: source.source_provider ?? "",
      },
      config,
    );
    cache.set(source, result);
    return result;
  }
  function roleDecision(source: NormalizationInput, company: string) {
    if (!enabled.size) return "roleMismatch";
    const result = classifySource(source, company);
    if (
      result.status === "classified" &&
      result.assigned.some((role) => enabled.has(role.role_id))
    )
      return "admit";
    // Unsure between roles, and one of them is an import role: keep the job
    // (it waits in review for the AI or an administrator) instead of dropping it.
    if (
      result.status === "review" &&
      result.candidates.some((c) => c.score > 0 && enabled.has(c.role_id))
    )
      return "admit";
    if (isTechTitle(source.title)) return "admit";
    return result.status === "review" ? "review" : "roleMismatch";
  }
  return {
    /** Editable title rules (server/roles/role-rules.config.ts) for role tags. */
    roleRules: rulesFromIntelligence(config),
    enabledCount: enabled.size,
    /** Import-enabled role IDs; the extractor uses them to skip details for indexed titles. */
    enabledRoleIds: enabled as ReadonlySet<string>,
    /** Clear tech word, or marked tech by the AI or an administrator. */
    isTechTitle,
    roleDecision,
    /**
     * The job's role from Job Intelligence: the single source of a job's role.
     * Only a confident ("classified") primary role counts; otherwise null.
     */
    role(source: NormalizationInput, company: string): IntelligenceRole | null {
      const result = classifySource(source, company);
      if (result.status !== "classified") return null;
      const primary =
        result.assigned.find((a) => a.is_primary) ?? result.assigned[0];
      const role =
        primary && config.roles.find((r) => r.id === primary.role_id);
      if (!role) return null;
      const category = config.categories.find((c) => c.id === role.category_id);
      return {
        id: String(role.id),
        name: String(role.name),
        role_family: role.role_family ? String(role.role_family) : null,
        category_id: String(role.category_id),
        category_name: category ? String(category.name) : null,
      };
    },
    /**
     * Called only for job IDs not already stored for the board.
     * Unknown posting dates are admitted (Lever, HTML pages); stale ones are not.
     */
    decide(
      source: NormalizationInput,
      company: string,
      now: number,
      options: AdmissionOptions = {},
    ) {
      const window = newJobWindow(source.source_published_at, now, options);
      return window === "outsideWindow"
        ? window
        : roleDecision(source, company);
    },
  };
}
export type AdmissionPolicy = ReturnType<typeof createAdmissionPolicy>;

export type IntelligenceRole = {
  id: string;
  name: string;
  role_family: string | null;
  category_id: string;
  category_name: string | null;
};

/** Warnings from Normalization's own role rules; void once Job Intelligence gives a role. */
export const legacyRoleWarning =
  /^(No reliable role rule matched|Conflicting role rules)/;

/**
 * Put the Job Intelligence role on a normalized job (replacing Normalization's
 * own role rules) and recompute its quality status. No role: job is unchanged.
 */
export function applyIntelligenceRole(
  job: NormalizedJob,
  role: IntelligenceRole | null,
) {
  if (!role) return job;
  job.normalized_role_id = role.id;
  job.normalized_role = role.name;
  job.role_family = role.role_family;
  job.job_category_id = role.category_id;
  job.job_category = role.category_name ?? job.job_category;
  job.normalization_warnings = job.normalization_warnings.filter(
    (w) => !legacyRoleWarning.test(w),
  );
  return Object.assign(job, validateNormalizedJob(job));
}
