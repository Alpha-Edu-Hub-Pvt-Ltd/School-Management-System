import { ensureRedisConnected } from '@/lib/redis';

/**
 * Hybrid L1 (Bounded In-Memory) + L2 (Distributed Redis) Cache for Multi-Tenant Queries.
 *
 * Uses O(1) versioned namespace epochs + direct key deletion in Redis so multi-school
 * writes never run `SCAN` over Upstash or evict unrelated tenants. L1 TTL scales up to
 * 20s (or 60s for >=120s config/brand TTLs) while still honoring exact Redis expiry.
 */

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

interface RedisCacheEnvelope<T> {
  __alphaVer: number[];
  exp: number;
  d: T;
}

const MAX_L1_ENTRIES = 500;
const REDIS_KEY_PREFIX = 'alpha_cache:';
const REDIS_VER_PREFIX = 'alpha_ver:';
const EPOCH_TTL_SECONDS = 7 * 24 * 60 * 60;
const UUID_GLOBAL_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi;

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

function isRedisConfigured(): boolean {
  return Boolean(process.env.REDIS_URL?.trim() && !process.env.REDIS_URL.includes('placeholder'));
}

function computeL1TtlSeconds(ttlSeconds: number): number {
  if (!isRedisConfigured()) return ttlSeconds;
  const cap = ttlSeconds >= 120 ? 60 : 20;
  return Math.max(1, Math.min(ttlSeconds, cap));
}

function extractLeadingTokens(raw: string): string[] {
  const clean = raw.replace(/[_:]+$/, '');
  if (!clean) return [];
  return clean.split(/[_:]+/).filter(Boolean);
}

/**
 * Computes ordered epoch version keys governing a cache key:
 *   [global, root2, mod3, tenantMod?, tenantSub?]
 */
function getEpochKeysForKey(key: string): string[] {
  const uuids = key.match(UUID_GLOBAL_RE) || [];
  const firstUuidIdx = uuids.length > 0 ? key.search(UUID_GLOBAL_RE) : -1;
  const prefixPart = firstUuidIdx > 0 ? key.slice(0, firstUuidIdx) : key;
  const tokens = extractLeadingTokens(prefixPart);
  const root2 = tokens.slice(0, 2).join('_') || prefixPart || 'default';
  const mod3 = tokens.slice(0, 3).join('_') || root2;

  const epochs = [
    `${REDIS_VER_PREFIX}__all__`,
    `${REDIS_VER_PREFIX}root:${root2}`,
    `${REDIS_VER_PREFIX}mod:${mod3}`,
  ];
  if (uuids[0]) {
    epochs.push(`${REDIS_VER_PREFIX}tmod:${mod3}:${uuids[0].toLowerCase()}`);
  }
  if (uuids[0] && uuids[1]) {
    epochs.push(`${REDIS_VER_PREFIX}tsub:${mod3}:${uuids[0].toLowerCase()}:${uuids[1].toLowerCase()}`);
  }
  return epochs;
}

/**
 * Maps an invalidation key or prefix to the tightest O(1) epoch key to bump.
 */
function getInvalidationTargetEpochKey(keyOrPrefix: string): string {
  const trimmed = keyOrPrefix.trim();
  if (!trimmed) return `${REDIS_VER_PREFIX}__all__`;

  const uuids = trimmed.match(UUID_GLOBAL_RE) || [];
  const firstUuidIdx = uuids.length > 0 ? trimmed.search(UUID_GLOBAL_RE) : -1;
  const prefixPart = firstUuidIdx > 0 ? trimmed.slice(0, firstUuidIdx) : trimmed;
  const tokens = extractLeadingTokens(prefixPart);
  const root2 = tokens.slice(0, 2).join('_') || prefixPart;
  const mod3 = tokens.slice(0, 3).join('_') || root2;

  if (uuids[0] && uuids[1]) {
    return `${REDIS_VER_PREFIX}tsub:${mod3}:${uuids[0].toLowerCase()}:${uuids[1].toLowerCase()}`;
  }
  if (uuids[0]) {
    return `${REDIS_VER_PREFIX}tmod:${mod3}:${uuids[0].toLowerCase()}`;
  }
  if (tokens.length >= 3) {
    return `${REDIS_VER_PREFIX}mod:${mod3}`;
  }
  return `${REDIS_VER_PREFIX}root:${root2}`;
}

function setL1<T>(key: string, data: T, ttlSeconds: number): void {
  const effectiveL1Ttl = computeL1TtlSeconds(ttlSeconds);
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

function isEnvelope<T>(val: unknown): val is RedisCacheEnvelope<T> {
  return Boolean(
    val &&
      typeof val === 'object' &&
      Array.isArray((val as RedisCacheEnvelope<T>).__alphaVer) &&
      typeof (val as RedisCacheEnvelope<T>).exp === 'number' &&
      'd' in (val as RedisCacheEnvelope<T>)
  );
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

async function readFromCacheWithEpochs<T>(key: string): Promise<{ data: T | null; epochs: number[] | null }> {
  const local = getCached<T>(key);
  if (local !== null) return { data: local, epochs: null };

  const redis = await getConnectedRedis();
  if (!redis) return { data: null, epochs: null };

  const epochKeys = getEpochKeysForKey(key);
  try {
    const values: Array<string | null> = await redis.mget(...epochKeys, `${REDIS_KEY_PREFIX}${key}`);
    const epochs = epochKeys.map((_, idx) => Number(values[idx] || 0));
    const raw = values[epochKeys.length];
    if (!raw) return { data: null, epochs };

    const parsed = JSON.parse(raw) as unknown;
    if (isEnvelope<T>(parsed)) {
      const versionMatches =
        parsed.__alphaVer.length === epochs.length &&
        parsed.__alphaVer.every((v, idx) => v === epochs[idx]);
      if (!versionMatches || Date.now() > parsed.exp) {
        return { data: null, epochs };
      }
      const remainingSec = Math.max(1, Math.ceil((parsed.exp - Date.now()) / 1000));
      setL1(key, parsed.d, remainingSec);
      return { data: parsed.d, epochs };
    }

    // Legacy un-enveloped entry fallback
    setL1(key, parsed as T, 20);
    return { data: parsed as T, epochs };
  } catch {
    return { data: null, epochs: null };
  }
}

/**
 * Retrieve cached item across L1 memory and L2 distributed Redis (hydrating L1 on L2 hit).
 */
export async function getCachedAsync<T>(key: string): Promise<T | null> {
  const res = await readFromCacheWithEpochs<T>(key);
  return res.data;
}

/**
 * Batches a raw Redis key (e.g. `revoked_before:<id>`) + an epoch-governed cache key
 * into a single Redis `MGET` round trip so auth checks never pay two serial/parallel RTTs.
 */
export async function readRawAndCachedAsync<T>(
  rawRedisKey: string,
  cacheKey: string
): Promise<{ redisReachable: boolean; rawValue: string | null; cachedValue: T | null }> {
  const local = getCached<T>(cacheKey);
  const redis = await getConnectedRedis();
  if (!redis) {
    return { redisReachable: false, rawValue: null, cachedValue: local };
  }

  // When L1 already holds the cached value, only fetch the single uncached raw key
  if (local !== null) {
    try {
      const rawValue = await redis.get(rawRedisKey);
      return { redisReachable: true, rawValue, cachedValue: local };
    } catch {
      return { redisReachable: false, rawValue: null, cachedValue: local };
    }
  }

  const epochKeys = getEpochKeysForKey(cacheKey);
  try {
    const values: Array<string | null> = await redis.mget(
      rawRedisKey,
      ...epochKeys,
      `${REDIS_KEY_PREFIX}${cacheKey}`
    );
    const rawValue = values[0] ?? null;
    const epochs = epochKeys.map((_, idx) => Number(values[idx + 1] || 0));
    const rawCached = values[1 + epochKeys.length];

    let cachedValue: T | null = null;
    if (rawCached) {
      const parsed = JSON.parse(rawCached) as unknown;
      if (isEnvelope<T>(parsed)) {
        const versionMatches =
          parsed.__alphaVer.length === epochs.length &&
          parsed.__alphaVer.every((v, idx) => v === epochs[idx]);
        if (versionMatches && Date.now() <= parsed.exp) {
          const remainingSec = Math.max(1, Math.ceil((parsed.exp - Date.now()) / 1000));
          setL1(cacheKey, parsed.d, remainingSec);
          cachedValue = parsed.d;
        }
      } else {
        setL1(cacheKey, parsed as T, 5);
        cachedValue = parsed as T;
      }
    }

    return { redisReachable: true, rawValue, cachedValue };
  } catch {
    return { redisReachable: false, rawValue: null, cachedValue: null };
  }
}

async function writeToRedisWithEpochs<T>(
  key: string,
  data: T,
  ttlSeconds: number,
  knownEpochs?: number[] | null
): Promise<void> {
  const redis = await getConnectedRedis();
  if (!redis) return;
  try {
    const epochKeys = getEpochKeysForKey(key);
    let epochs = knownEpochs;
    if (!epochs || epochs.length !== epochKeys.length) {
      const verValues: Array<string | null> = await redis.mget(...epochKeys);
      epochs = verValues.map((v) => Number(v || 0));
    }
    const envelope: RedisCacheEnvelope<T> = {
      __alphaVer: epochs,
      exp: Date.now() + ttlSeconds * 1000,
      d: data,
    };
    await redis.set(`${REDIS_KEY_PREFIX}${key}`, JSON.stringify(envelope), 'EX', ttlSeconds);
  } catch {
    // Ignore transient Redis write failure; L1 remains populated
  }
}

/**
 * Set item in bounded L1 cache and replicate asynchronously to Redis L2 when available.
 */
export function setCached<T>(key: string, data: T, ttlSeconds = 20): void {
  setL1(key, data, ttlSeconds);
  void writeToRedisWithEpochs(key, data, ttlSeconds);
}

/**
 * Set item in bounded L1 cache and await L2 Redis write so subsequent serverless
 * invocations immediately see the warm cache entry.
 */
export async function setCachedAsync<T>(key: string, data: T, ttlSeconds = 20): Promise<void> {
  setL1(key, data, ttlSeconds);
  await writeToRedisWithEpochs(key, data, ttlSeconds);
}

/**
 * Resolve from L1/L2 Redis cache with single-flight in-memory deduplication so concurrent
 * requests for the same key share one database round-trip instead of stampeding.
 */
export async function withCachedQuery<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>
): Promise<{ data: T; hit: boolean }> {
  const { data: cached, epochs } = await readFromCacheWithEpochs<T>(key);
  if (cached !== null) {
    return { data: cached, hit: true };
  }

  const existing = inFlightCache.get(key) as Promise<T> | undefined;
  if (existing) {
    const data = await existing;
    return { data, hit: true };
  }

  const promise = (async () => {
    const fresh = await fetcher();
    setL1(key, fresh, ttlSeconds);
    void writeToRedisWithEpochs(key, fresh, ttlSeconds, epochs);
    return fresh;
  })();

  inFlightCache.set(key, promise);
  try {
    const data = await promise;
    return { data, hit: false };
  } finally {
    inFlightCache.delete(key);
  }
}

/**
 * Invalidate specific cache keys or all keys matching a prefix across L1 and L2 Redis
 * in O(1) (direct DEL + epoch INCR) without SCAN loops, awaiting completion for serverless.
 */
export async function invalidateCacheAsync(keyOrPrefix: string): Promise<void> {
  const epochKey = getInvalidationTargetEpochKey(keyOrPrefix);
  Array.from(memoryCache.keys()).forEach((key) => {
    if (
      key === keyOrPrefix ||
      key.startsWith(keyOrPrefix) ||
      getEpochKeysForKey(key).includes(epochKey)
    ) {
      memoryCache.delete(key);
    }
  });

  try {
    const redis = await getConnectedRedis();
    if (!redis) return;
    const pipeline = redis.pipeline();
    if (keyOrPrefix) {
      pipeline.del(`${REDIS_KEY_PREFIX}${keyOrPrefix}`);
    }
    pipeline.incr(epochKey);
    pipeline.expire(epochKey, EPOCH_TTL_SECONDS);
    await pipeline.exec();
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
