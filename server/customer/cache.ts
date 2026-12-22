/**
 * Conservative short-lived cache for non-personalized public filter facets &
 * aggregate counts. Personalized feeds NEVER enter this cache, and any
 * admin mutation on jobs, companies, boards, or intelligence invalidates it.
 */
type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const CACHE_TTL_MS = 10_000;
const store = new Map<string, CacheEntry<unknown>>();
let cacheEpoch = 1;

export function getPublicDiscoveryCache<T>(key: string): T | null {
  const fullKey = `${cacheEpoch}:${key}`;
  const entry = store.get(fullKey);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(fullKey);
    return null;
  }
  return entry.value as T;
}

export function setPublicDiscoveryCache<T>(
  key: string,
  value: T,
  ttlMs = CACHE_TTL_MS,
): void {
  if (store.size > 200) {
    store.clear();
  }
  store.set(`${cacheEpoch}:${key}`, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

/** Changes on every invalidation, for caches kept outside this store. */
export function publicDiscoveryEpoch(): number {
  return cacheEpoch;
}

export function invalidatePublicDiscoveryCache(): void {
  cacheEpoch += 1;
  store.clear();
}
