import { ensureRedisConnected } from '@/lib/redis';

/**
 * Hybrid L1 (Bounded In-Memory) + L2 (Distributed Redis) Cache for Multi-Tenant Queries.
 * Sync `getCached()` remains available for callers, while `getCachedAsync()` and
 * `withCachedQuery()` synchronize cache hits, in-flight request coalescing, and prefix
 * invalidations across serverless/Vercel instances when REDIS_URL is set.
 */

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const MAX_L1_ENTRIES = 500;
const REDIS_KEY_PREFIX = 'alpha_cache:';

declare global {
  var __appMemoryCache: Map<string, CacheEntry<any>> | undefined;
  var __appInFlightCache: Map<string, Promise<any>> | undefined;
}

if (!globalThis.__appMemoryCache) {
  globalThis.__appMemoryCache = new Map<string, CacheEntry<any>>();
}
if (!globalThis.__appInFlightCache) {
  globalThis.__appInFlightCache = new Map<string, Promise<any>>();
}

const memoryCache = globalThis.__appMemoryCache;
const inFlightCache = globalThis.__appInFlightCache;

async function getConnectedRedis(): Promise<any | null> {
  if (typeof window !== 'undefined' || process.env.NEXT_RUNTIME === 'edge') {
    return null;
  }
  return ensureRedisConnected().catch(() => null);
}

function setL1<T>(key: string, data: T, ttlSeconds: number): void {
  const hasRedis = Boolean(process.env.REDIS_URL?.trim() && !process.env.REDIS_URL.includes('placeholder'));
  const effectiveL1Ttl = hasRedis ? Math.min(ttlSeconds, 5) : ttlSeconds;
  if (memoryCache.size >= MAX_L1_ENTRIES && !memoryCache.has(key)) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey !== undefined) {
      memoryCache.delete(oldestKey);
    }
  }
  memoryCache.set(key, {
    data,
    expiresAt: Date.now() + effectiveL1Ttl * 1000,
  });
}

/**
 * Retrieve cached item synchronously from process L1 cache.
 */
export function getCached<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;

  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }

  return entry.data as T;
}

/**
 * Retrieve cached item across L1 memory and L2 distributed Redis (hydrating L1 on L2 hit).
 */
export async function getCachedAsync<T>(key: string): Promise<T | null> {
  const local = getCached<T>(key);
  if (local !== null) return local;

  const redis = await getConnectedRedis();
  if (!redis) return null;

  try {
    const raw = await redis.get(`${REDIS_KEY_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T;
    setL1(key, parsed, 5);
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Set item in bounded L1 cache and replicate asynchronously to Redis L2 when available.
 */
export function setCached<T>(key: string, data: T, ttlSeconds = 20): void {
  setL1(key, data, ttlSeconds);

  getConnectedRedis()
    .then((redis) => {
      if (!redis) return;
      return redis.set(`${REDIS_KEY_PREFIX}${key}`, JSON.stringify(data), 'EX', ttlSeconds);
    })
    .catch(() => {});
}

/**
 * Set item in bounded L1 cache and await L2 Redis write so subsequent serverless
 * invocations immediately see the warm cache entry.
 */
export async function setCachedAsync<T>(key: string, data: T, ttlSeconds = 20): Promise<void> {
  setL1(key, data, ttlSeconds);

  const redis = await getConnectedRedis();
  if (!redis) return;
  try {
    await redis.set(`${REDIS_KEY_PREFIX}${key}`, JSON.stringify(data), 'EX', ttlSeconds);
  } catch {
    // Ignore transient Redis write failure; L1 remains populated
  }
}

/**
 * Resolve from L1/L2 Redis cache with single-flight in-memory deduplication so concurrent
 * requests for the same key share one database round-trip instead of stampeding.
 */
export async function withCachedQuery<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>,
  options?: { bypassCache?: boolean }
): Promise<{ data: T; hit: boolean }> {
  const bypassCache = Boolean(options?.bypassCache);

  if (!bypassCache) {
    const cached = await getCachedAsync<T>(key);
    if (cached !== null) {
      return { data: cached, hit: true };
    }

    const existing = inFlightCache.get(key) as Promise<T> | undefined;
    if (existing) {
      const data = await existing;
      return { data, hit: true };
    }
  }

  const promise = (async () => {
    const fresh = await fetcher();
    await setCachedAsync(key, fresh, ttlSeconds);
    return fresh;
  })();

  if (!bypassCache) {
    inFlightCache.set(key, promise);
  }
  try {
    const data = await promise;
    return { data, hit: false };
  } finally {
    if (!bypassCache) {
      inFlightCache.delete(key);
    }
  }
}

/**
 * Invalidate specific cache keys or all keys matching a prefix across L1 and L2 Redis,
 * awaiting the Redis deletion so serverless functions do not freeze before cleanup finishes.
 */
export async function invalidateCacheAsync(keyOrPrefix: string): Promise<void> {
  Array.from(memoryCache.keys()).forEach((key) => {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      memoryCache.delete(key);
    }
  });

  try {
    const redis = await getConnectedRedis();
    if (!redis) return;
    const pattern = `${REDIS_KEY_PREFIX}${keyOrPrefix}*`;
    let cursor = '0';
    do {
      const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = nextCursor;
      if (Array.isArray(keys) && keys.length > 0) {
        await redis.del(...keys);
      }
    } while (cursor !== '0');
  } catch {
    // Ignore transient Redis cleanup errors
  }
}

/**
 * Invalidate specific cache keys or all keys matching a prefix across L1 and L2 Redis.
 */
export function invalidateCache(keyOrPrefix: string): void {
  void invalidateCacheAsync(keyOrPrefix);
}
