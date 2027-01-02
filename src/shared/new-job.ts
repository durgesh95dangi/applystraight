/**
 * The "New" label (Durga, 26 Dec 2026): a job is new for exactly 24 hours from
 * the moment we first found it (jobs.first_seen_at, sent to the screens as
 * `discovered_at`), not from the company's posted date. Finding the same job
 * again never starts it over, because first_seen_at never changes.
 */
const NEW_JOB_MS = 24 * 3_600_000;

/** Milliseconds until the job stops being new; 0 when it is not new. */
export function newJobMsLeft(
  firstSeen: string | Date | null | undefined,
  now = Date.now(),
): number {
  if (!firstSeen) return 0;
  const left = new Date(firstSeen).getTime() + NEW_JOB_MS - now;
  return left > 0 ? left : 0;
}
