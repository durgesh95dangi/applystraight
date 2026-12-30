/**
 * Keep the result of a slow, read-only admin count for a short while
 * (30 Dec 2026: 16 identical dashboard counts ran at once, about 9 seconds
 * each, and filled both processors). Callers asking for the same key share
 * one query while it runs and reuse its answer until it is `ttlMs` old.
 * A failed query is not kept.
 */
const entries = new Map<string, { at: number; value: Promise<unknown> }>();
const MAX_ENTRIES = 500;

export function shortCache<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const hit = entries.get(key);
  if (hit && now - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = load();
  entries.set(key, { at: now, value });
  value.catch(() => {
    if (entries.get(key)?.value === value) entries.delete(key);
  });
  if (entries.size > MAX_ENTRIES) {
    for (const [k, entry] of entries)
      if (now - entry.at >= ttlMs || entries.size > MAX_ENTRIES)
        entries.delete(k);
  }
  return value;
}

/** Forget every kept answer, so an administrator's own change shows at once. */
export function clearShortCache(prefix = "") {
  for (const key of entries.keys())
    if (key.startsWith(prefix)) entries.delete(key);
}
