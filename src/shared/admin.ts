import { CompanyError } from "./companies.ts";
export const adminDefaults = {
  application_name: "ApplyStraight",
  csv_max_bytes: 10485760,
  csv_max_rows: 10000,
  upload_ttl_hours: 24,
  artifact_retention_days: 30,
  monitor_poll_seconds: 60,
  worker_warning_seconds: 120,
  worker_unavailable_seconds: 300,
  scheduler_warning_seconds: 180,
  queue_warning_seconds: 1800,
  board_failure_threshold: 3,
  stale_interval_multiplier: 2,
  alert_cooldown_seconds: 900,
  provider_failure_percent: 50,
  provider_min_boards: 2,
  quality_blocking_percent: 20,
  alert_retention_days: 90,
  notifications: "in_app",
};
export type AdminConfiguration = typeof adminDefaults;
export function adminInput(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new CompanyError(400, "INVALID_INPUT", "Submit settings.");
  const input = value as Record<string, unknown>;
  if (
    Object.keys(input).some(
      (key) => !["version", ...Object.keys(adminDefaults)].includes(key),
    )
  )
    throw new CompanyError(400, "INVALID_SETTING", "Unknown setting.");
  const ranges: Record<string, number[]> = {
    version: [1, 2147483647],
    csv_max_bytes: [1024, 10485760],
    csv_max_rows: [1, 10000],
    upload_ttl_hours: [1, 168],
    artifact_retention_days: [1, 365],
    monitor_poll_seconds: [10, 300],
    worker_warning_seconds: [30, 600],
    worker_unavailable_seconds: [60, 1800],
    scheduler_warning_seconds: [60, 1800],
    queue_warning_seconds: [60, 86400],
    board_failure_threshold: [2, 20],
    stale_interval_multiplier: [2, 10],
    alert_cooldown_seconds: [60, 86400],
    provider_failure_percent: [10, 100],
    provider_min_boards: [2, 20],
    quality_blocking_percent: [1, 100],
    alert_retention_days: [7, 365],
  };
  for (const [key, val] of Object.entries(input)) {
    if (
      ranges[key] &&
      (!Number.isInteger(val) ||
        Number(val) < ranges[key][0] ||
        Number(val) > ranges[key][1])
    )
      throw new CompanyError(
        400,
        "INVALID_SETTING",
        "Invalid " + key.replaceAll("_", " ") + ".",
      );
    if (
      key === "application_name" &&
      (typeof val !== "string" ||
        !val.trim() ||
        val.length > 80 ||
        /[\u0000-\u001f]/.test(val))
    )
      throw new CompanyError(
        400,
        "INVALID_SETTING",
        "Enter an application name up to 80 characters.",
      );
    if (key === "notifications" && val !== "in_app")
      throw new CompanyError(
        400,
        "INVALID_SETTING",
        "Only in-app notifications are configured.",
      );
  }
  if (!input.version)
    throw new CompanyError(400, "VERSION_REQUIRED", "Reload before saving.");
  return input;
}
export function recordInput(value: unknown, allowed: string[]) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !allowed.includes(key))
  )
    throw new CompanyError(400, "INVALID_INPUT", "Unsupported input fields.");
  return value as Record<string, unknown>;
}
export function requireUuid(value: string) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value))
    throw new CompanyError(400, "INVALID_ID", "Invalid record ID.");
  return value;
}
export function boundedPage(params: URLSearchParams) {
  const page = Number(params.get("page") ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > 100000)
    throw new CompanyError(400, "INVALID_PAGE", "Invalid page.");
  return page;
}
