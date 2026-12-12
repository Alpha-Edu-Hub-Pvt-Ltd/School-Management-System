import test from 'node:test';
import { randomUUID } from 'crypto';
import { useActiveAccountFixtures } from '../helpers/account-fixtures';
import assert from 'node:assert/strict';
import { authenticateRequest } from '@/lib/auth/guards';
import { createSessionToken } from '@/lib/jwt';
import {
  createSessionToken as createInstitutionalToken,
  verifySessionToken as verifyLegacySessionToken,
} from '@/lib/auth/session';
import { revokeAllUserSessions, isSessionRevoked, resetMemoryRevocationStore } from '@/lib/session-revocation';
import { Role } from '@/types';

test('revocation rejects canonical JWT and unexpired legacy HMAC sessions in API guards', async (t) => {
  if (process.env.RUN_LIVE_STAGING_TESTS === 'true') {
    t.skip('Uses isolated synthetic account fixtures; live staging has a separate auth suite');
    return;
  }
  useActiveAccountFixtures(t, [{ userId: TEST_USER_ID, tenantId: TEST_TENANT_ID, type: 'staff' }]);
  resetMemoryRevocationStore();

  const jwt = await createSessionToken({
    sub: TEST_USER_ID,
    role: Role.TEACHER,
    tenantId: TEST_TENANT_ID,
    email: 'qa@example.invalid',
  });
  const legacyToken = await createInstitutionalToken({
    userId: TEST_USER_ID,
    role: 'faculty',
    name: 'QA',
    email: 'qa@example.invalid',
    institutionId: TEST_TENANT_ID,
    issuedAt: Date.now(),
    expiresAt: Date.now() + 60_000,
  });
  const expiredLegacyToken = await createInstitutionalToken({
    userId: TEST_USER_ID,
    role: 'faculty',
    name: 'QA',
    email: 'qa@example.invalid',
    institutionId: TEST_TENANT_ID,
    issuedAt: Date.now() - 120_000,
    expiresAt: Date.now() - 60_000,
  });
  assert.ok(await verifyLegacySessionToken(legacyToken));
  assert.equal(await verifyLegacySessionToken(expiredLegacyToken), null);
  assert.equal(await verifyLegacySessionToken(`${legacyToken.slice(0, -1)}x`), null);

  for (const cookie of [`session_token=${jwt}`, `alpha_session=${legacyToken}`]) {
    assert.equal((await authenticateRequest(new Request('http://localhost', { headers: { cookie } })))?.userId, TEST_USER_ID);
  }

  // A bad canonical credential must not downgrade to a still-valid legacy cookie.
  const downgradeAttempt = new Request('http://localhost', {
    headers: { cookie: `session_token=invalid.jwt.token; alpha_session=${legacyToken}` },
  });
  assert.equal(await authenticateRequest(downgradeAttempt), null);

  await revokeAllUserSessions(TEST_USER_ID, { failClosed: false });
  for (const cookie of [`session_token=${jwt}`, `alpha_session=${legacyToken}`]) {
    assert.equal(await authenticateRequest(new Request('http://localhost', { headers: { cookie } })), null);
  }
});

const TEST_USER_ID = randomUUID();
const TEST_TENANT_ID = '11111111-1111-4111-8111-111111111111';

test('fail-closed mode rejects sessions and throws on revocation during Redis outage', async (t) => {
  if (process.env.REDIS_URL) {
    t.skip('Skipped offline-Redis unit simulation when REDIS_URL is configured for live staging');
    return;
  }
  resetMemoryRevocationStore();
  const userId = 'fail-closed-test-user';
  const iatSeconds = Math.floor(Date.now() / 1000);

  // Without failClosed, unrevoked session is allowed when Redis is unavailable
  assert.equal(await isSessionRevoked(userId, iatSeconds, { failClosed: false }), false);

  // With failClosed, unverifiable session is treated as revoked during Redis outage
  assert.equal(await isSessionRevoked(userId, iatSeconds, { failClosed: true }), true);

  // With failClosed, revokeAllUserSessions throws so callers (e.g. logout) can surface 503
  await assert.rejects(
    () => revokeAllUserSessions(userId, { failClosed: true }),
    /Failed to revoke sessions: Redis unavailable/
  );
});
