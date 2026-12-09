import test from 'node:test';
import assert from 'node:assert/strict';
import { authenticateRequest } from '@/lib/auth/guards';
import { createSessionToken } from '@/lib/jwt';
import { createSessionToken as createInstitutionalToken } from '@/lib/auth/session';
import { revokeAllUserSessions, isSessionRevoked, resetMemoryRevocationStore } from '@/lib/session-revocation';
import { Role } from '@/types';

test('revocation rejects both session formats in API guards', async () => {
  resetMemoryRevocationStore();
  const userId = 'revocation-unit-test-user';
  const jwt = await createSessionToken({ sub: userId, role: Role.ADMIN, tenantId: null, email: 'qa@example.invalid' });
  const institutionalToken = await createInstitutionalToken({
    userId, role: 'institution_admin', name: 'QA', email: 'qa@example.invalid',
    issuedAt: Date.now(), expiresAt: Date.now() + 60_000,
  });
  for (const cookie of [`session_token=${jwt}`, `alpha_session=${institutionalToken}`]) {
    assert.equal((await authenticateRequest(new Request('http://localhost', { headers: { cookie } })))?.userId, userId);
  }
  await revokeAllUserSessions(userId);
  for (const cookie of [`session_token=${jwt}`, `alpha_session=${institutionalToken}`]) {
    assert.equal(await authenticateRequest(new Request('http://localhost', { headers: { cookie } })), null);
  }
});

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
    /Redis unavailable \(fail-closed\)/
  );
});
