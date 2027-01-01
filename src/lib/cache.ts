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
const MAX_INVALIDATION_PREFIXES = 500;
const REDIS_KEY_PREFIX = 'alpha_cache:';
const REDIS_EPOCH_PREFIX = `${REDIS_KEY_PREFIX}__epoch__:`;
const REDIS_EPOCH_TTL_SECONDS = 300;

interface CacheInvalidationState {
  epoch: number;
  evictedBaseline: number;
  byPrefix: Map<string, number>;
}

declare global {
  var __appMemoryCache: Map<string, CacheEntry<any>> | undefined;
  var __appInFlightCache: Map<string, Promise<any>> | undefined;
  var __appCacheInvalidationState: CacheInvalidationState | undefined;
}

function getMemoryCache(): Map<string, CacheEntry<any>> {
  if (!globalThis.__appMemoryCache) {
    globalThis.__appMemoryCache = new Map<string, CacheEntry<any>>();
  }
  return globalThis.__appMemoryCache;
}

function getInFlightCache(): Map<string, Promise<any>> {
  if (!globalThis.__appInFlightCache) {
    globalThis.__appInFlightCache = new Map<string, Promise<any>>();
  }
  return globalThis.__appInFlightCache;
}

function getInvalidationState(): CacheInvalidationState {
  if (!globalThis.__appCacheInvalidationState) {
    globalThis.__appCacheInvalidationState = {
      epoch: 0,
      evictedBaseline: 0,
      byPrefix: new Map<string, number>(),
    };
  }
  return globalThis.__appCacheInvalidationState;
}

function getLocalInvalidationVersion(key: string): number {
  const state = getInvalidationState();
  let version = state.evictedBaseline;
  state.byPrefix.forEach((prefixVersion, prefix) => {
    if (key === prefix || key.startsWith(prefix)) {
      if (prefixVersion > version) version = prefixVersion;
    }
  });
  return version;
}

function recordLocalInvalidation(keyOrPrefix: string): number {
  const state = getInvalidationState();
  state.epoch += 1;
  const nextVersion = state.epoch;
  if (state.byPrefix.has(keyOrPrefix)) {
    state.byPrefix.delete(keyOrPrefix);
  } else if (state.byPrefix.size >= MAX_INVALIDATION_PREFIXES) {
    const oldest = state.byPrefix.entries().next().value;
    if (oldest) {
      const [oldestPrefix, oldestVersion] = oldest;
      state.byPrefix.delete(oldestPrefix);
      if (oldestVersion > state.evictedBaseline) {
        state.evictedBaseline = oldestVersion;
      }
    }
  }
  state.byPrefix.set(keyOrPrefix, nextVersion);
  return nextVersion;
}

async function getConnectedRedis(): Promise<any | null> {
  if (typeof window !== 'undefined' || process.env.NEXT_RUNTIME === 'edge') {
    return null;
  }
  return ensureRedisConnected().catch(() => null);
}

async function getRemoteEpoch(key: string): Promise<string | null> {
  try {
    const redis = await getConnectedRedis();
    if (!redis || typeof redis.get !== 'function') return null;
    const val = await redis.get(`${REDIS_EPOCH_PREFIX}${key}`);
    return val == null ? null : String(val);
  } catch {
    return null;
  }
}

async function bumpRemoteEpoch(redis: any, keyOrPrefix: string): Promise<void> {
  try {
    if (!redis || typeof redis.incr !== 'function') return;
    const epochKey = `${REDIS_EPOCH_PREFIX}${keyOrPrefix}`;
    await redis.incr(epochKey);
    if (typeof redis.expire === 'function') {
      await redis.expire(epochKey, REDIS_EPOCH_TTL_SECONDS);
    }
  } catch {
    // Ignore transient Redis epoch bump failures; key deletion still proceeds
  }
}

function setL1<T>(key: string, data: T, ttlSeconds: number): void {
  const memoryCache = getMemoryCache();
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
  const memoryCache = getMemoryCache();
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
 * Guards against stale in-flight fetches repopulating L1/L2 after an invalidation.
 */
export async function withCachedQuery<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>,
  options?: { bypassCache?: boolean }
): Promise<{ data: T; hit: boolean }> {
  const bypassCache = Boolean(options?.bypassCache);
  const inFlightCache = getInFlightCache();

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

  const startLocalVersion = getLocalInvalidationVersion(key);
  const promise = (async () => {
    const startRemoteEpoch = await getRemoteEpoch(key);
    const fresh = await fetcher();

    // Prevent older in-flight reads from restoring stale pre-mutation snapshots
    if (getLocalInvalidationVersion(key) !== startLocalVersion) {
      return fresh;
    }
    const endRemoteEpoch = await getRemoteEpoch(key);
    if (endRemoteEpoch !== null && endRemoteEpoch !== startRemoteEpoch) {
      return fresh;
    }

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
    if (!bypassCache && inFlightCache.get(key) === promise) {
      inFlightCache.delete(key);
    }
  }
}

/**
 * Invalidate specific cache keys or all keys matching a prefix across L1 and L2 Redis,
 * awaiting the Redis deletion so serverless functions do not freeze before cleanup finishes.
 */
export async function invalidateCacheAsync(keyOrPrefix: string): Promise<void> {
  if (!keyOrPrefix) return;

  const memoryCache = getMemoryCache();
  const inFlightCache = getInFlightCache();

  // Synchronously advance local invalidation state and evict L1 + in-flight entries
  recordLocalInvalidation(keyOrPrefix);
  Array.from(memoryCache.keys()).forEach((key) => {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      memoryCache.delete(key);
    }
  });
  Array.from(inFlightCache.keys()).forEach((key) => {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      inFlightCache.delete(key);
    }
  });

  try {
    const redis = await getConnectedRedis();
    if (!redis) return;
    await bumpRemoteEpoch(redis, keyOrPrefix);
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
    // Ignore transient Redis cleanup errors so successful DB mutations are not misreported as failed
  }
}

/**
 * Invalidate specific cache keys or all keys matching a prefix across L1 and L2 Redis.
 */
export function invalidateCache(keyOrPrefix: string): void {
  void invalidateCacheAsync(keyOrPrefix);
}
