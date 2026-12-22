import test from 'node:test';
import assert from 'node:assert/strict';

import { createSessionToken } from '@/lib/jwt';
import { signSupabaseMobileClaim } from '@/lib/auth/mobileSupabaseClaim';
import { revokeAllUserSessions } from '@/lib/session-revocation';
import { GET as getMobileClaim } from '@/app/api/auth/mobile-claim/route';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const STUDENT_A = '55555555-5555-4555-8555-555555555555';
const STUDENT_REVOKED = '66666666-6666-4666-8666-666666666666';

test('C3: signSupabaseMobileClaim issues short-lived (15m) token with iat, jti, and exp', async (t) => {
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string) {
      if (/FROM private\.mobile_rls_secrets/i.test(sql)) {
        return { rows: [{ signing_secret: 'test-mobile-rls-signing-secret-32-chars' }] };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });

  const claim = await signSupabaseMobileClaim({
    userId: STUDENT_A,
    institutionId: TENANT_A,
    role: 'STUDENT',
  });
  assert.ok(claim);
  const parts = claim!.split('.');
  assert.equal(parts.length, 2);

  const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  assert.equal(payload.sub, STUDENT_A);
  assert.equal(payload.institution_id, TENANT_A);
  assert.equal(payload.role, 'STUDENT');
  assert.equal(typeof payload.iat, 'number');
  assert.equal(typeof payload.jti, 'string');
  assert.ok(payload.jti.length >= 16);
  const ttl = payload.exp - payload.iat;
  assert.equal(ttl, 900, 'Default claim TTL must be 15 minutes (900s), not 7 days');
});

test('C3: GET /api/auth/mobile-claim issues 15m claim for active session and rejects revoked or suspended sessions', async (t) => {
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/FROM private\.mobile_rls_secrets/i.test(normalized)) {
        return { rows: [{ signing_secret: 'test-mobile-rls-signing-secret-32-chars' }] };
      }
      if (/FROM institutional_students/i.test(normalized)) {
        if (params[0] === STUDENT_A) {
          return { rows: [{ status: 'active', inst_status: 'active' }] };
        }
        return { rows: [{ status: 'suspended', inst_status: 'active' }] };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });

  // 1. Active session succeeds with 900s TTL
  const activeToken = await createSessionToken(
    { sub: STUDENT_A, tenantId: TENANT_A, role: 'STUDENT' as any, email: 's@test.local', mustChangePassword: false },
    '1h'
  );
  const activeRes = await getMobileClaim(
    new Request('http://localhost:3000/api/auth/mobile-claim', {
      headers: { authorization: `Bearer ${activeToken}` },
    })
  );
  assert.equal(activeRes.status, 200);
  const activeJson = await activeRes.json();
  assert.equal(activeJson.expiresInSeconds, 900);
  assert.ok(activeJson.supabaseClaimToken);

  // 2. Revoked session is rejected with 401
  const revokedToken = await createSessionToken(
    { sub: STUDENT_REVOKED, tenantId: TENANT_A, role: 'STUDENT' as any, email: 'rev@test.local', mustChangePassword: false },
    '1h'
  );
  await revokeAllUserSessions(STUDENT_REVOKED);
  const revokedRes = await getMobileClaim(
    new Request('http://localhost:3000/api/auth/mobile-claim', {
      headers: { authorization: `Bearer ${revokedToken}` },
    })
  );
  assert.equal(revokedRes.status, 401, 'Revoked session must not renew Supabase claim');
});
