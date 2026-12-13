import { CompanyError } from "./companies.ts";
/**
 * How often a company is scraped. "auto" picks busy/normal/quiet/dormant from
 * how many new jobs the company listed in the last 14 days; a tier pins it;
 * "fixed" runs at the wall-clock daily_times.
 */
export const scheduleFrequencies = [
  "auto",
  "busy",
  "normal",
  "quiet",
  "dormant",
  "fixed",
] as const;
export type ScheduleFrequency = (typeof scheduleFrequencies)[number];
export const scheduleFrequencyLabels: Record<ScheduleFrequency, string> = {
  auto: "Automatic (based on how often it posts)",
  busy: "Busy: every 8 hours",
  normal: "Normal: every 12 hours",
  quiet: "Quiet: once a day",
  dormant: "Dormant: every 3 days",
  fixed: "Fixed daily times",
};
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
  retention_days: 90,
  minimum_interval_minutes: 30,
  retry_first_minutes: 5,
  retry_second_minutes: 15,
  retry_third_minutes: 60,
  log_retention_days: 90,
  empty_snapshot_protection: true,
};
export type SyncSettings = typeof syncDefaults;
export type PublicationRequirements = SyncSettings["publication_requirements"];
export const publicationRequirementLabels: Record<
  keyof PublicationRequirements,
  string
> = {
  role: "Matched to a job role",
  location: "Known location, or marked remote",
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
