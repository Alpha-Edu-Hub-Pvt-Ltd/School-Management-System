import test from 'node:test';
import assert from 'node:assert/strict';
import { SignJWT } from 'jose';

import {
  createSessionToken,
  getJwtSecretKey,
  JWT_AUDIENCE,
  JWT_ISSUER,
  verifySessionToken,
} from '@/lib/jwt';

const TENANT_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '33333333-3333-4333-8333-333333333333';

async function signClaims(
  claims: Record<string, unknown>,
  options: { issuer?: string | null; audience?: string | null } = {},
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  let jwt = new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt(now)
    .setExpirationTime(now + 3600);

  if (options.issuer !== null) jwt = jwt.setIssuer(options.issuer ?? JWT_ISSUER);
  if (options.audience !== null) jwt = jwt.setAudience(options.audience ?? JWT_AUDIENCE);
  return jwt.sign(getJwtSecretKey());
}

const validClaims = {
  sub: USER_ID,
  tenantId: TENANT_ID,
  role: 'TEACHER',
  email: 'teacher@school.example',
  mustChangePassword: false,
};

test('new JWT sessions include valid issuer and audience claims', async () => {
  const token = await createSessionToken(validClaims as any, '1h');
  const verified = await verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified.sub, USER_ID);
  assert.equal(verified.tenantId, TENANT_ID);
});

test('JWT verifier rejects wrong issuer, wrong audience, and incomplete registered claims', async () => {
  const wrongIssuer = await signClaims(validClaims, { issuer: 'https://attacker.example' });
  const wrongAudience = await signClaims(validClaims, { audience: 'another-client' });
  const issuerOnly = await signClaims(validClaims, { audience: null });
  const audienceOnly = await signClaims(validClaims, { issuer: null });

  assert.equal(await verifySessionToken(wrongIssuer), null);
  assert.equal(await verifySessionToken(wrongAudience), null);
  assert.equal(await verifySessionToken(issuerOnly), null);
  assert.equal(await verifySessionToken(audienceOnly), null);
});

test('JWT verifier validates role and tenant claims', async () => {
  const unknownRole = await signClaims({ ...validClaims, role: 'ROOT' });
  const malformedTenant = await signClaims({ ...validClaims, tenantId: 'school-a' });
  const missingTenant = await signClaims({ ...validClaims, tenantId: null });
  const invalidRootTenant = await signClaims({
    ...validClaims,
    role: 'SUPER_ADMIN',
    tenantId: TENANT_ID,
  });
  const validRoot = await signClaims({
    sub: 'super-admin-user',
    tenantId: null,
    role: 'SUPER_ADMIN',
    email: 'root@example.invalid',
    mustChangePassword: false,
  });

  assert.equal(await verifySessionToken(unknownRole), null);
  assert.equal(await verifySessionToken(malformedTenant), null);
  assert.equal(await verifySessionToken(missingTenant), null);
  assert.equal(await verifySessionToken(invalidRootTenant), null);
  assert.equal((await verifySessionToken(validRoot))?.role, 'SUPER_ADMIN');
});

test('legacy JWT compatibility accepts only tokens with both issuer and audience absent', async () => {
  const legacyToken = await signClaims(validClaims, { issuer: null, audience: null });
  assert.equal((await verifySessionToken(legacyToken))?.sub, USER_ID);
});
