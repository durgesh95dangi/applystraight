/**
 * Keep the result of a slow, read-only admin count for a short while
 * (30 Dec 2026: 16 identical dashboard counts ran at once, about 9 seconds
 * each, and filled both processors). Callers asking for the same key share
 * one query while it runs and reuse its answer until it is `ttlMs` old.
 * A failed query is not kept.
 *
 * After `ttlMs` a kept answer is still given at once for up to STALE_MS while
 * one new query runs in the background (31 Dec 2026, Durga: dashboard numbers
 * took 1 to 2 seconds; the sync counts take about 3 seconds each time they
 * run). So the admin waits only for the first load after a long quiet spell.
 */
type Entry = {
  at: number;
  value: Promise<unknown>;
  done?: unknown;
  ok?: boolean;
};
const entries = new Map<string, Entry>();
const refreshing = new Set<string>();
const MAX_ENTRIES = 500;
export const STALE_MS = 10 * 60_000;

function start<T>(key: string, load: () => Promise<T>, now: number) {
  const entry: Entry = { at: now, value: load() };
  entry.value.then(
    (value) => {
      entry.done = value;
      entry.ok = true;
    },
    () => {
      if (entries.get(key) === entry) entries.delete(key);
    },
  );
  return entry;
}

export function shortCache<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const hit = entries.get(key);
  if (hit && now - hit.at < ttlMs) return hit.value as Promise<T>;
  if (hit?.ok && now - hit.at < ttlMs + STALE_MS) {
    if (!refreshing.has(key)) {
      refreshing.add(key);
      const next = start(key, load, now);
      next.value
        .then(
          () => {
            entries.set(key, next);
          },
          () => {},
        )
        .finally(() => refreshing.delete(key));
    }
    return Promise.resolve(hit.done as T);
  }
  const entry = start(key, load, now);
  entries.set(key, entry);
  if (entries.size > MAX_ENTRIES) {
    for (const [k, e] of entries)
      if (now - e.at >= ttlMs + STALE_MS || entries.size > MAX_ENTRIES)
        entries.delete(k);
  }
  return entry.value as Promise<T>;
}

/** Forget every kept answer, so an administrator's own change shows at once. */
export function clearShortCache(prefix = "") {
  for (const key of entries.keys())
    if (key.startsWith(prefix)) entries.delete(key);
}
