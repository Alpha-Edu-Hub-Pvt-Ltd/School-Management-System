import test from 'node:test';
import assert from 'node:assert/strict';
import { authenticateRequest } from '@/lib/auth/guards';
import { createSessionToken } from '@/lib/jwt';
import { createSessionToken as createInstitutionalToken } from '@/lib/auth/session';
import { revokeAllUserSessions } from '@/lib/session-revocation';
import { Role } from '@/types';

test('revocation rejects both session formats in API guards', async () => {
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
