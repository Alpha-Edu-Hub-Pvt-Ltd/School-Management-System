/**
 * Hybrid L1 (Bounded In-Memory) + L2 (Distributed Redis) Cache for Multi-Tenant Queries.
 * Sync `getCached()` remains available for callers, while `getCachedAsync()` synchronizes
 * cache hits and prefix invalidations across serverless/Vercel instances when REDIS_URL is set.
 */

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const MAX_L1_ENTRIES = 500;
const REDIS_KEY_PREFIX = 'alpha_cache:';

declare global {
  // eslint-disable-next-line no-var
  var __appMemoryCache: Map<string, CacheEntry<any>> | undefined;
  // eslint-disable-next-line no-var
  var __alphaCacheRedis: any | undefined;
  // eslint-disable-next-line no-var
  var __alphaCacheRedisTried: boolean | undefined;
}

if (!globalThis.__appMemoryCache) {
  globalThis.__appMemoryCache = new Map<string, CacheEntry<any>>();
}

const memoryCache = globalThis.__appMemoryCache;

function getRedisClient(): any | null {
  if (typeof window !== 'undefined' || process.env.NEXT_RUNTIME === 'edge') {
    return null;
  }
  if (globalThis.__alphaCacheRedis !== undefined) {
    return globalThis.__alphaCacheRedis;
  }
  if (globalThis.__alphaCacheRedisTried) {
    return null;
  }
  globalThis.__alphaCacheRedisTried = true;

  const rawUrl = (process.env.REDIS_URL || '').trim();
  if (!rawUrl || rawUrl.includes('placeholder')) {
    globalThis.__alphaCacheRedis = null;
    return null;
  }

  try {
    // Reuse ioredis only in Node server runtime
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Redis = require('ioredis');
    const client = new Redis(rawUrl, {
      maxRetriesPerRequest: 1,
      connectTimeout: 500,
      lazyConnect: true,
      enableOfflineQueue: false,
      retryStrategy: (times: number) => (times > 2 ? null : 100),
    });
    client.on('error', () => {
      // Fall back cleanly to L1 memory if Redis is unreachable
    });
    globalThis.__alphaCacheRedis = client;
    return client;
  } catch {
    globalThis.__alphaCacheRedis = null;
    return null;
  }
}

function setL1<T>(key: string, data: T, ttlSeconds: number): void {
  if (memoryCache.size >= MAX_L1_ENTRIES && !memoryCache.has(key)) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey !== undefined) {
      memoryCache.delete(oldestKey);
    }
  }
  memoryCache.set(key, {
    data,
    expiresAt: Date.now() + ttlSeconds * 1000,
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

  const redis = getRedisClient();
  if (!redis) return null;

  try {
    const raw = await redis.get(`${REDIS_KEY_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T;
    const ttl = await redis.ttl(`${REDIS_KEY_PREFIX}${key}`).catch(() => 20);
    if (ttl > 0) {
      setL1(key, parsed, ttl);
    }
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

  const redis = getRedisClient();
  if (redis) {
    redis.set(`${REDIS_KEY_PREFIX}${key}`, JSON.stringify(data), 'EX', ttlSeconds).catch(() => {});
  }
}

/**
 * Invalidate specific cache keys or all keys matching a prefix across L1 and L2 Redis.
 */
export function invalidateCache(keyOrPrefix: string): void {
  Array.from(memoryCache.keys()).forEach((key) => {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      memoryCache.delete(key);
    }
  });

  const redis = getRedisClient();
  if (!redis) return;

  const pattern = `${REDIS_KEY_PREFIX}${keyOrPrefix}*`;
  (async () => {
    try {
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
  })();
}
