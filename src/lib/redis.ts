import Redis from 'ioredis';

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

function createRedisClient(): Redis | null {
  try {
    const rawUrl = process.env.REDIS_URL;
    // If no REDIS_URL configured in production or serverless, return null to use instant in-memory store
    if (!rawUrl || rawUrl.trim() === '' || rawUrl.includes('placeholder')) {
      return null;
    }

    const client = new Redis(rawUrl, {
      maxRetriesPerRequest: 1,
      connectTimeout: 1500, // Allow Upstash TLS handshake on cold serverless lambdas without stalling
      retryStrategy(times) {
        if (times > 2) return null; // stop retrying after 2 attempts
        return 100;
      },
      lazyConnect: true,
      enableOfflineQueue: false,
    });

    client.on('error', () => {
      // Suppress unhandled error event exceptions when Redis is offline
    });

    return client;
  } catch {
    return null;
  }
}

export const redis = globalForRedis.redis ?? createRedisClient();

if (process.env.NODE_ENV !== 'production' && redis) {
  globalForRedis.redis = redis;
}

/**
 * Ensures a lazyConnect ioredis client has completed its handshake before commands run
 * when enableOfflineQueue is false.
 */
export async function ensureRedisConnected(): Promise<Redis | null> {
  if (!redis) return null;
  if (redis.status === 'ready') return redis;
  if (redis.status === 'wait' || redis.status === 'end') {
    try {
      await redis.connect();
    } catch {
      return null;
    }
  }
  const currentStatus: string = redis.status;
  return currentStatus === 'ready' ? redis : null;
}

/**
 * Checks whether Redis is online and responding to PING.
 */
export async function isRedisAvailable(): Promise<boolean> {
  const client = await ensureRedisConnected();
  if (!client) return false;
  try {
    const res = await client.ping();
    return res === 'PONG';
  } catch {
    return false;
  }
}
