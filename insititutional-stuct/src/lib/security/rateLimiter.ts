/**
 * In-Memory Sliding Window Rate Limiter (Availability Pillar of CIA Triad)
 * Protects platform APIs, database connections, and AI workers from denial of service and resource exhaustion.
 */

interface RateLimitRecord {
  timestamps: number[];
}

declare global {
  // eslint-disable-next-line no-var
  var __appRateLimitStore: Map<string, RateLimitRecord> | undefined;
}

if (!globalThis.__appRateLimitStore) {
  globalThis.__appRateLimitStore = new Map<string, RateLimitRecord>();
}

const rateLimitStore = globalThis.__appRateLimitStore;

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetInSeconds: number;
}

export function checkRateLimit(
  identifier: string,
  limit = 100,
  windowMs = 60 * 1000
): RateLimitResult {
  const now = Date.now();
  const windowStart = now - windowMs;

  let record = rateLimitStore.get(identifier);
  if (!record) {
    record = { timestamps: [] };
    rateLimitStore.set(identifier, record);
  }

  // Filter out timestamps outside the active window
  record.timestamps = record.timestamps.filter((ts) => ts > windowStart);

  const currentCount = record.timestamps.length;
  const resetInSeconds = Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));

  if (currentCount >= limit) {
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetInSeconds,
    };
  }

  // Record this request
  record.timestamps.push(now);

  return {
    allowed: true,
    limit,
    remaining: limit - currentCount - 1,
    resetInSeconds,
  };
}
