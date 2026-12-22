/**
 * Who sees the apply link (Durga, 22 Dec 2026).
 *
 * Company names are public on every job. The apply link of a job is Premium
 * for its first 2 days, counted from the moment we first found the job
 * (jobs.first_seen_at, sent to the screens as `discovered_at`). After that
 * anyone can apply, signed in or not, and the job page carries JobPosting
 * data for Google for Jobs.
 *
 * Shared by the server, which leaves the link out, and the screens.
 */
export const EARLY_APPLY_DAYS = 2;
const EARLY_APPLY_MS = EARLY_APPLY_DAYS * 86_400_000;

/** When anyone can apply to the job. */
export function applyOpensAt(firstSeen: string | Date): Date {
  return new Date(new Date(firstSeen).getTime() + EARLY_APPLY_MS);
}

/** True while the apply link is Premium only. An unreadable date counts as new. */
export function isEarlyJob(
  firstSeen: string | Date | null | undefined,
  now = Date.now(),
): boolean {
  if (!firstSeen) return true;
  const opens = applyOpensAt(firstSeen).getTime();
  return Number.isNaN(opens) || opens > now;
}

/** "in 5 hours", "in 2 days", "soon": when the apply link opens for everyone. */
export function applyOpensIn(
  firstSeen: string | Date,
  now = Date.now(),
): string {
  const hours = Math.ceil(
    (applyOpensAt(firstSeen).getTime() - now) / 3_600_000,
  );
  if (!Number.isFinite(hours) || hours <= 0) return "soon";
  if (hours === 1) return "in 1 hour";
  if (hours < 24) return `in ${hours} hours`;
  const days = Math.ceil(hours / 24);
  return days === 1 ? "in 1 day" : `in ${days} days`;
}
