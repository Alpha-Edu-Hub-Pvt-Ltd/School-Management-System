import { ensureRedisConnected } from '@/lib/redis';
import { getDbPool } from '@/lib/db';

const REVOCATION_TTL_SECONDS = 365 * 24 * 60 * 60; // Longest supported session lifetime

// In-memory fallback if Redis is unavailable in development/test
const memoryRevocationStore = new Map<string, { revokedBefore: number; expiresAt: number }>();

/**
 * Resets in-memory revocation store (for test suite isolation).
 */
export function resetMemoryRevocationStore(): void {
  memoryRevocationStore.clear();
}

/**
 * Revokes all active sessions for a user issued before the current timestamp.
 * Called upon password change, password reset, account deactivation, or forced logout.
 */
export async function revokeAllUserSessions(
  userId: string,
  options?: { failClosed?: boolean; skipRefreshDb?: boolean }
): Promise<void> {
  const now = Date.now() / 1000;
  const key = `revoked_before:${userId}`;
  const refreshEnabled = process.env.AUTH_REFRESH_TOKENS_ENABLED === 'true';
  const shouldFailClosed =
    options?.failClosed ?? (process.env.REDIS_FAIL_CLOSED === 'true' || refreshEnabled);
  const failures: Error[] = [];

  // Attempt persistent refresh revocation even if Redis is unavailable. This
  // ensures replay/password-reset revocation survives across app instances.
  if (refreshEnabled && !options?.skipRefreshDb) {
    try {
      await getDbPool().query(
        `UPDATE auth_refresh_tokens
         SET revoked_at = COALESCE(revoked_at, NOW())
         WHERE subject_id = $1 AND revoked_at IS NULL;`,
        [userId]
      );
    } catch (error) {
      failures.push(error instanceof Error ? error : new Error('Refresh token revocation failed'));
    }
  }

  try {
    const client = await ensureRedisConnected();
    if (client) {
      await client.set(key, now.toString(), 'EX', REVOCATION_TTL_SECONDS);
    } else {
      failures.push(new Error(shouldFailClosed ? 'Redis unavailable (fail-closed)' : 'Redis unavailable'));
    }
  } catch (error) {
    failures.push(error instanceof Error ? error : new Error('Redis session revocation failed'));
  }

  memoryRevocationStore.set(userId, {
    revokedBefore: now,
    expiresAt: Date.now() + REVOCATION_TTL_SECONDS * 1000,
  });

  if (shouldFailClosed && failures.length > 0) {
    throw new Error(`Failed to revoke sessions: ${failures.map((failure) => failure.message).join('; ')}`);
  }
}

export function evaluateSessionRevocationState(
  userId: string,
  iatSeconds: number | undefined,
  redisReachable: boolean,
  revokedBeforeStr: string | null,
  options?: { failClosed?: boolean }
): boolean {
  if (!iatSeconds) return false;

  const shouldFailClosed =
    options?.failClosed ?? (
      process.env.REDIS_FAIL_CLOSED === 'true' ||
      process.env.AUTH_REFRESH_TOKENS_ENABLED === 'true'
    );

  if (redisReachable) {
    if (revokedBeforeStr) {
      return iatSeconds <= Number(revokedBeforeStr);
    }
    return false;
  }

  if (shouldFailClosed) {
    return true;
  }

  const memoryEntry = memoryRevocationStore.get(userId);
  if (memoryEntry && memoryEntry.expiresAt > Date.now()) {
    return iatSeconds <= memoryEntry.revokedBefore;
  }

  return false;
}

/**
 * Checks whether a session token's issued-at (iat) timestamp is older than
 * the user's latest session revocation timestamp.
 *
 * In production or fail-closed mode:
 * If Redis is unreachable and REDIS_FAIL_CLOSED=true, treats the session as REVOKED (returns true).
 * Otherwise falls back to in-memory store.
 */
export async function isSessionRevoked(
  userId: string,
  iatSeconds?: number,
  options?: { failClosed?: boolean }
): Promise<boolean> {
  if (!iatSeconds) return false;

  const key = `revoked_before:${userId}`;
  const shouldFailClosed =
    options?.failClosed ?? (
      process.env.REDIS_FAIL_CLOSED === 'true' ||
      process.env.AUTH_REFRESH_TOKENS_ENABLED === 'true'
    );

  const client = await ensureRedisConnected();
  if (client) {
    try {
      const revokedBeforeStr = await client.get(key);
      return evaluateSessionRevocationState(userId, iatSeconds, true, revokedBeforeStr, options);
    } catch {
      if (shouldFailClosed) {
        // Redis outage in fail-closed mode: safely reject unverifiable session
        return true;
      }
    }
  }

  return evaluateSessionRevocationState(userId, iatSeconds, false, null, options);
}
