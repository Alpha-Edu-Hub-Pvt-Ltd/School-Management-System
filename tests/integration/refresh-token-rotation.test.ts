import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';

import { getDbPool } from '@/lib/db';
import { redis } from '@/lib/redis';
import {
  getRefreshTokenLifetime,
  issueRefreshToken,
  rotateRefreshToken,
} from '@/lib/auth/refresh-tokens';
import { Role } from '@/types';

test('refresh-token lifetime policy is role-specific', () => {
  assert.equal(getRefreshTokenLifetime(Role.SUPER_ADMIN), 30 * 24 * 60 * 60);
  assert.equal(getRefreshTokenLifetime(Role.ADMIN), 30 * 24 * 60 * 60);
  assert.equal(getRefreshTokenLifetime(Role.TEACHER), 90 * 24 * 60 * 60);
  assert.equal(getRefreshTokenLifetime(Role.STUDENT), 90 * 24 * 60 * 60);
});

test('refresh tokens rotate once; reuse revokes the full token family', async (t) => {
  if (
    process.env.AUTH_REFRESH_TOKENS_ENABLED !== 'true' ||
    !process.env.REDIS_URL
  ) {
    t.skip('Requires the refresh-token migration, feature flag, and Redis');
    return;
  }

  const userId = randomUUID();
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const identity = {
    userId,
    tenantId,
    role: Role.TEACHER,
    email: 'refresh-rotation-test@example.invalid',
    firstName: 'Refresh',
    lastName: 'Test',
    mustChangePassword: false,
  };

  try {
    const issued = await issueRefreshToken(identity, { userAgent: 'refresh-rotation-test' });
    const rotated = await rotateRefreshToken(issued.token, { userAgent: 'refresh-rotation-test' });
    assert.equal(rotated.ok, true);
    if (!rotated.ok) return;

    const replay = await rotateRefreshToken(issued.token);
    assert.equal(replay.ok, false);
    if (!replay.ok) assert.equal(replay.replayDetected, true);

    // The replacement token belongs to the same family and must be unusable
    // after the consumed predecessor is replayed.
    const replacementAfterReplay = await rotateRefreshToken(rotated.token);
    assert.equal(replacementAfterReplay.ok, false);
  } finally {
    await getDbPool().query(
      'DELETE FROM auth_refresh_tokens WHERE subject_id = $1',
      [userId],
    );
  }
});

if (process.env.AUTH_REFRESH_TOKENS_ENABLED === 'true' && process.env.REDIS_URL) {
  after(async () => {
    redis?.disconnect();
    await getDbPool().end();
  });
}
