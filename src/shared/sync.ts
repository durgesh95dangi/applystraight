import { CompanyError } from "./companies.ts";
/**
 * How a company is scanned (15 Dec 2026). Every company gets a daily scan.
 * "auto" also adds priority scans when its posting score earns grade A, B or
 * C; grade_a..grade_d pin the grade; "fixed" runs the daily scan at the
 * wall-clock daily_times (the grade still applies).
 */
export const scheduleFrequencies = [
  "auto",
  "grade_a",
  "grade_b",
  "grade_c",
  "grade_d",
  "fixed",
] as const;
export type ScheduleFrequency = (typeof scheduleFrequencies)[number];
export const scheduleFrequencyLabels: Record<ScheduleFrequency, string> = {
  auto: "Automatic (grade from posting score)",
  grade_a: "Always grade A",
  grade_b: "Always grade B",
  grade_c: "Always grade C",
  grade_d: "Always grade D (daily scan only)",
  fixed: "Fixed daily times",
};
export const grades = ["A", "B", "C", "D"] as const;
export type Grade = (typeof grades)[number];
/** Pinned grade for a frequency choice, or null for auto/fixed. */
export function frequencyGrade(frequency: string): Grade | null {
  const match = /^grade_([abcd])$/.exec(frequency);
  return match ? (match[1].toUpperCase() as Grade) : null;
}
/** Settings that drive the posting score, grades and both scan lanes. */
export const scanSettingKeys = [
  "daily_hours",
  "grade_a_hours",
  "grade_b_hours",
  "grade_c_hours",
  "grade_a_score",
  "grade_b_score",
  "grade_c_score",
  "priority_concurrency",
  "burst_jobs",
  "burst_days",
] as const;
export type ScanSettingKey = (typeof scanSettingKeys)[number];
export const scanSettingRanges: Record<ScanSettingKey, [number, number]> = {
  daily_hours: [12, 72],
  grade_a_hours: [1, 24],
  grade_b_hours: [1, 24],
  grade_c_hours: [1, 24],
  grade_a_score: [1, 1000],
  grade_b_score: [1, 1000],
  grade_c_score: [1, 1000],
  priority_concurrency: [1, 10],
  burst_jobs: [1, 100],
  burst_days: [1, 14],
};
/** Checks the order rules the per-field ranges can't express. */
export function scanSettingsProblem(
  s: Pick<SyncSettings, ScanSettingKey>,
): string | null {
  if (!(s.grade_a_score > s.grade_b_score && s.grade_b_score > s.grade_c_score))
    return "Grade A needs a higher score than B, and B higher than C.";
  if (!(
    s.grade_a_hours <= s.grade_b_hours &&
    s.grade_b_hours <= s.grade_c_hours &&
    s.grade_c_hours < s.daily_hours
  ))
    return "Cycles must get longer from A to B to C, and C must be shorter than the daily scan.";
  return null;
}
export type CompanyScheduleInput = {
  enabled: boolean;
  timezone: string;
  daily_times: string[];
  frequency?: ScheduleFrequency;
};
export const companyScheduleDefaults: CompanyScheduleInput = {
  enabled: true,
  timezone: "Asia/Kolkata",
  daily_times: ["09:00", "21:00"],
  frequency: "auto",
};
export const syncDefaults = {
  poll_seconds: 60,
  concurrency: 3,
  provider_concurrency: 2,
  request_timeout_seconds: 10,
  max_attempts: 4,
  missing_confirmations: 2,
  missing_hours: 6,
  mass_closure_percent: 50,
  publication_policy: "draft",
  /** Extra fields a job needs before sync auto-publishes it (see JOB-PIPELINE.md). */
  publication_requirements: {
    role: true,
    location: true,
    employment_type: false,
    seniority: false,
    no_open_warnings: false,
  },
  /** Run history, days. */
  retention_days: 30,
  minimum_interval_minutes: 30,
  retry_first_minutes: 5,
  retry_second_minutes: 15,
  retry_third_minutes: 60,
  /** Sync events and per-run results, days. */
  log_retention_days: 14,
  /** A job is deleted this many days after it was posted, open or closed. */
  job_keep_days: 30,
  empty_snapshot_protection: true,
  /** Daily lane: every active company once per this many hours. */
  daily_hours: 24,
  /** Priority lane cycles per grade (D = daily lane only). */
  grade_a_hours: 4,
  grade_b_hours: 8,
  grade_c_hours: 12,
  /** Lowest posting score for each grade. */
  grade_a_score: 30,
  grade_b_score: 12,
  grade_c_score: 4,
  /** Scans the priority worker runs at once. */
  priority_concurrency: 2,
  /** burst_jobs new jobs in 24h after 30 quiet days = grade B for burst_days. */
  burst_jobs: 3,
  burst_days: 3,
};
export type SyncSettings = typeof syncDefaults;
export type PublicationRequirements = SyncSettings["publication_requirements"];
export const publicationRequirementLabels: Record<
  keyof PublicationRequirements,
  string
> = {
  role: "Matched to a job role",
  location: "Remote, or a known country (a city is not needed)",
  employment_type: "Known employment type (full-time, contract…)",
  seniority: "Known seniority level",
  no_open_warnings: "No open review warnings (duplicates, conflicts…)",
};
/** Always required for any publication (server/jobs/effective.ts). */
export const alwaysRequiredForPublication = [
  "Job title",
  "Official apply link",
  "Job description",
  "Job still open, not a duplicate, not blocked",
];
export function syncInput(
  value: unknown,
  board = false,
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new CompanyError(
      400,
      "INVALID_INPUT",
      "Submit synchronization settings.",
    );
  if (board)
    throw new CompanyError(
      410,
      "COMPANY_SCHEDULE_REQUIRED",
      "Use the company schedule.",
    );
  const data = value as Record<string, unknown>,
    allowed = ["version", ...Object.keys(syncDefaults)];
  if (Object.keys(data).some((k) => !allowed.includes(k)))
    throw new CompanyError(
      400,
      "INVALID_INPUT",
      "Unknown synchronization setting.",
    );
  const ranges: Record<string, number[]> = {
    version: [1, 2147483647],
    poll_seconds: [10, 300],
    concurrency: [1, 10],
    provider_concurrency: [1, 5],
    request_timeout_seconds: [1, 30],
    max_attempts: [1, 5],
    missing_confirmations: [2, 10],
    missing_hours: [1, 168],
    mass_closure_percent: [10, 100],
    retention_days: [7, 365],
    minimum_interval_minutes: [30, 1440],
    retry_first_minutes: [1, 1440],
    retry_second_minutes: [1, 1440],
    retry_third_minutes: [1, 1440],
    log_retention_days: [7, 365],
    job_keep_days: [7, 365],
    ...scanSettingRanges,
  };
  for (const [key, val] of Object.entries(data)) {
    if (
      ranges[key] &&
      (!Number.isInteger(val) ||
        Number(val) < ranges[key][0] ||
        Number(val) > ranges[key][1])
    )
      throw new CompanyError(
        400,
        "INVALID_INPUT",
        `Invalid ${key.replaceAll("_", " ")}.`,
      );
    if (
      key === "publication_requirements" &&
      (!val ||
        typeof val !== "object" ||
        Array.isArray(val) ||
        Object.entries(val).some(
          ([k, v]) =>
            !(k in syncDefaults.publication_requirements) ||
            typeof v !== "boolean",
        ))
    )
      throw new CompanyError(
        400,
        "INVALID_INPUT",
        "Choose valid auto-publish requirements.",
      );
    if (key === "empty_snapshot_protection" && typeof val !== "boolean")
      throw new CompanyError(400, "INVALID_INPUT", "Use a boolean setting.");
    if (
      key === "publication_policy" &&
      !["draft", "auto"].includes(String(val))
    )
      throw new CompanyError(
        400,
        "INVALID_INPUT",
        "Choose a publication policy.",
      );
  }
  if (!data.version)
    throw new CompanyError(
      400,
      "VERSION_REQUIRED",
      "Reload settings before saving.",
    );
  return data;
}
