import test from 'node:test';
import assert from 'node:assert/strict';

import { SignJWT } from 'jose';
import { createSessionToken, verifySessionToken, getJwtSecretKey, JWT_ISSUER, JWT_AUDIENCE } from '@/lib/jwt';
import { sanitizeAccountAccess, sanitizeRecordAccountAccess } from '@/lib/security/sanitize';
import {
  decryptPaymentSecret,
  encryptPaymentSecret,
  maskRazorpayKeyId,
} from '@/lib/security/payment-secrets';
import { isAuthorizedSuperAdminEmail } from '@/lib/auth/superadmin';
import {
  DatabaseUnavailableError,
  isDatabaseConnectionError,
  getHttpErrorStatus,
  getPostgresConnectionOptions,
  fallbackOnOptionalError,
} from '@/lib/db';
import { getCached, setCached, invalidateCache } from '@/lib/cache';
import { rateLimit, resetMemoryRateLimiter } from '@/lib/rate-limit';
import { getRoleDefaultPath, isRouteAllowedForRole } from '@/lib/session';
import { Role } from '@/types';
import { authenticateRequest } from '@/lib/auth/guards';
import { getRefreshTokenLifetime } from '@/lib/auth/refresh-tokens';
import { POST as requestAccountDeletion } from '@/app/api/auth/delete-account/route';

test('JWT session token roundtrip and tamper rejection', async () => {
  const token = await createSessionToken(
    {
      sub: 'user-123',
      tenantId: '11111111-1111-4111-8111-111111111111',
      role: Role.ADMIN,
      email: 'admin@school.edu',
      firstName: 'Campus',
      lastName: 'Admin',
      mustChangePassword: false,
    },
    '1h'
  );

  const verified = await verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified.sub, 'user-123');
  assert.equal(verified.role, Role.ADMIN);
  assert.equal(verified.tenantId, '11111111-1111-4111-8111-111111111111');

  const parts = token.split('.');
  const tampered = `${parts[0]}.${parts[1]}.invalid_signature`;
  assert.equal(await verifySessionToken(tampered), null);
  assert.equal(await verifySessionToken('not.a.jwt'), null);
});

test('JWT issuer, audience, registered claims and role are validated', async () => {
  const baseClaims = {
    sub: 'user-issuer-test',
    tenantId: '11111111-1111-4111-8111-111111111111',
    role: Role.ADMIN,
    email: 'admin@school.edu',
    mustChangePassword: false,
  };

  const valid = await createSessionToken(baseClaims, '1h');
  assert.equal((await verifySessionToken(valid))?.sub, baseClaims.sub);

  const wrongIssuer = await new SignJWT(baseClaims)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer('https://attacker.example')
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(getJwtSecretKey());
  assert.equal(await verifySessionToken(wrongIssuer), null);

  const wrongAudience = await new SignJWT(baseClaims)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(JWT_ISSUER)
    .setAudience('untrusted-client')
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(getJwtSecretKey());
  assert.equal(await verifySessionToken(wrongAudience), null);

  const unknownRole = await new SignJWT({ ...baseClaims, role: 'ROOT_EVERYTHING' })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(getJwtSecretKey());
  assert.equal(await verifySessionToken(unknownRole), null);

  // Compatibility: existing sessions without either registered claim remain
  // valid until their existing expiry; a partially migrated pair is rejected.
  const legacyToken = await new SignJWT(baseClaims)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(getJwtSecretKey());
  assert.equal((await verifySessionToken(legacyToken))?.sub, baseClaims.sub);

  const legacySuperAdmin = await new SignJWT({
    sub: 'legacy-super-admin',
    tenantId: 'global-platform-superadmin',
    role: Role.SUPER_ADMIN,
    email: 'root@alphaeduhub.in',
    mustChangePassword: false,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(getJwtSecretKey());
  const normalizedSuperAdmin = await verifySessionToken(legacySuperAdmin);
  assert.equal(normalizedSuperAdmin?.role, Role.SUPER_ADMIN);
  assert.equal(normalizedSuperAdmin?.tenantId, null);
});

test('Invalid canonical JWT cannot fall back to a stale legacy HMAC cookie', async () => {
  const request = new Request('https://schoolerp.in/api/auth/session', {
    headers: {
      cookie: 'session_token=not.a.valid.jwt; alpha_session=legacy.payload.signature',
    },
  });
  assert.equal(await authenticateRequest(request), null);
});

test('Refresh token lifetime is role-bounded', () => {
  assert.equal(getRefreshTokenLifetime(Role.SUPER_ADMIN), 30 * 24 * 60 * 60);
  assert.equal(getRefreshTokenLifetime(Role.ADMIN), 30 * 24 * 60 * 60);
  assert.equal(getRefreshTokenLifetime(Role.TEACHER), 90 * 24 * 60 * 60);
  assert.equal(getRefreshTokenLifetime(Role.STUDENT), 90 * 24 * 60 * 60);
});

test('Account deletion requests reject anonymous callers before accepting a target email', async () => {
  const response = await requestAccountDeletion(new Request('https://schoolerp.in/api/auth/delete-account', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'victim@example.com', reason: 'test' }),
  }));
  assert.equal(response.status, 401);
});

test('Credential sanitization strips password_hash and temporary_password', () => {
  const objCleaned = sanitizeAccountAccess({
    login_username: '26101',
    password_hash: '$2b$12$secret',
    temporary_password: 'PlainPassword123',
    credentials_dispatched: true,
  }) as Record<string, any>;

  assert.equal('password_hash' in objCleaned, false);
  assert.equal('temporary_password' in objCleaned, false);
  assert.equal(objCleaned.login_username, '26101');
  assert.equal(objCleaned.credentials_dispatched, true);

  const recordCleaned = sanitizeRecordAccountAccess({
    id: 'stu-1',
    account_access: JSON.stringify({
      login_username: '26102',
      password_hash: '$2b$12$hash',
      temporary_password: 'TempValue!',
    }),
  });

  assert.equal('password_hash' in recordCleaned.account_access, false);
  assert.equal('temporary_password' in recordCleaned.account_access, false);
  assert.equal(recordCleaned.account_access.login_username, '26102');
});

test('Super Admin Google identities are restricted to the deployment allowlist', () => {
  const original = process.env.SUPERADMIN_GOOGLE_EMAILS;
  try {
    delete process.env.SUPERADMIN_GOOGLE_EMAILS;
    assert.equal(isAuthorizedSuperAdminEmail('admin@example.invalid'), false);
    process.env.SUPERADMIN_GOOGLE_EMAILS = 'admin@example.invalid, second@example.invalid';
    assert.equal(isAuthorizedSuperAdminEmail(' Admin@EXAMPLE.invalid '), true);
    assert.equal(isAuthorizedSuperAdminEmail('other@example.invalid'), false);
  } finally {
    if (original === undefined) delete process.env.SUPERADMIN_GOOGLE_EMAILS;
    else process.env.SUPERADMIN_GOOGLE_EMAILS = original;
  }
});

test('remote PostgreSQL requires certificate verification even with insecure URL options', () => {
  const config = getPostgresConnectionOptions('postgresql://localhost@remote.example.invalid/school?sslmode=disable');
  assert.deepEqual(config.ssl, { rejectUnauthorized: true });
  assert.equal(new URL(config.connectionString).searchParams.has('sslmode'), false);
  assert.equal(getPostgresConnectionOptions('postgresql://localhost/school').ssl, false);

  const withEscapedPem = getPostgresConnectionOptions(
    'postgresql://localhost@remote.example.invalid/school',
    '-----BEGIN CERTIFICATE-----\\nABC\\n-----END CERTIFICATE-----'
  );
  assert.deepEqual(withEscapedPem.ssl, {
    rejectUnauthorized: true,
    ca: '-----BEGIN CERTIFICATE-----\nABC\n-----END CERTIFICATE-----',
  });
});

test('Database error classification maps connection and auth errors to 503', () => {
  const unavailable = new DatabaseUnavailableError('Pool offline');
  assert.equal(isDatabaseConnectionError(unavailable), true);
  assert.equal(getHttpErrorStatus(unavailable), 503);

  assert.equal(getHttpErrorStatus({ code: '28P01', message: 'password authentication failed' }), 503);
  assert.equal(getHttpErrorStatus({ code: 'ECONNREFUSED', message: 'connect ECONNREFUSED' }), 503);
  assert.equal(getHttpErrorStatus({ code: 'SELF_SIGNED_CERT_IN_CHAIN', message: 'self-signed certificate in certificate chain' }), 503);
  assert.equal(getHttpErrorStatus(new Error('Database connection string not configured')), 503);
  assert.equal(getHttpErrorStatus(new Error('Validation failed')), 500);
});

test('Cache module supports TTL storage and prefix invalidation', () => {
  invalidateCache('test_unit_');
  setCached('test_unit_a', { ok: 1 }, 30);
  setCached('test_unit_b', { ok: 2 }, 30);
  setCached('other_key', { ok: 3 }, 30);

  assert.deepEqual(getCached('test_unit_a'), { ok: 1 });
  invalidateCache('test_unit_');
  assert.equal(getCached('test_unit_a'), null);
  assert.equal(getCached('test_unit_b'), null);
  assert.deepEqual(getCached('other_key'), { ok: 3 });
  invalidateCache('other_key');
});

test('In-memory rate limiter blocks excess requests within window', async () => {
  resetMemoryRateLimiter();
  const cfg = { prefix: 'test_rl', key: '127.0.0.1', maxRequests: 2, windowSeconds: 60 };

  const r1 = await rateLimit(cfg);
  const r2 = await rateLimit(cfg);
  const r3 = await rateLimit(cfg);

  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, false);
  assert.ok(r3.retryAfterSeconds > 0);
});

test('Student and Parent web dashboard access is disabled and routed to the mobile-app prompt', () => {
  assert.equal(getRoleDefaultPath(Role.STUDENT), '/login?studentApp=1');
  assert.equal(getRoleDefaultPath(Role.PARENT), '/login?studentApp=1');
  assert.equal(isRouteAllowedForRole(Role.STUDENT, '/new-student'), false);
  assert.equal(isRouteAllowedForRole(Role.PARENT, '/new-student/fees'), false);
  assert.equal(isRouteAllowedForRole(Role.TEACHER, '/teacher'), true);
  assert.equal(isRouteAllowedForRole(Role.ADMIN, '/institution/examinations'), true);
});

test('fallbackOnOptionalError re-throws DB connection outages while returning fallback on benign missing-table errors', () => {
  const handler = fallbackOnOptionalError<string[]>([]);
  assert.deepEqual(handler({ code: '42P01', message: 'relation does not exist' }), []);

  assert.throws(() => handler(new DatabaseUnavailableError('Down')), /Down/);
  assert.throws(
    () => handler({ code: 'ECONNREFUSED', message: 'connect ECONNREFUSED' }),
    (err: unknown) => (err as { code?: string })?.code === 'ECONNREFUSED'
  );
  assert.equal(getHttpErrorStatus(new Error('query read timeout')), 503);
  assert.equal(getHttpErrorStatus(new Error('sorry, too many clients already')), 503);
  assert.equal(getHttpErrorStatus({ code: '57014', message: 'canceling statement due to statement timeout' }), 503);
  assert.equal(getHttpErrorStatus({ code: 'XX000', message: 'MaxClientsInSessionMode: max clients reached' }), 503);
});

test('per-institution payment secrets encrypt with AES-256-GCM and reject tampered ciphertexts', () => {
  process.env.PAYMENT_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  const plaintext = 'rzp_secret_very_sensitive_value_123';
  const encryptedA = encryptPaymentSecret(plaintext);
  const encryptedB = encryptPaymentSecret(plaintext);

  assert.notEqual(encryptedA, encryptedB);
  assert.equal(encryptedA.includes(plaintext), false);
  assert.equal(decryptPaymentSecret(encryptedA), plaintext);
  assert.equal(decryptPaymentSecret(encryptedB), plaintext);

  const parts = encryptedA.split(':');
  assert.equal(parts.length, 4);
  const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${'A'.repeat(parts[3].length)}`;
  assert.throws(() => decryptPaymentSecret(tampered));

  assert.equal(maskRazorpayKeyId('rzp_test_1234567890ABCD'), 'rzp_test_••••ABCD');
});
