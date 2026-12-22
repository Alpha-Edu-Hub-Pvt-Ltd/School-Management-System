import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';

import { useActiveAccountFixtures } from '../helpers/account-fixtures';
import { createSessionToken } from '@/lib/jwt';
import { AuthService } from '@/services/auth.service';
import { isRootOwnerEmail } from '@/lib/auth/superadmin';
import { extractClientIp } from '@/lib/rate-limit';
import { POST as postLogin } from '@/app/api/auth/login/route';
import { POST as postLogout } from '@/app/api/auth/logout/route';
import { POST as postInstitutionClasses } from '@/app/api/institution/classes/route';
import { GET as getPresign } from '@/app/api/storage/presign/route';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const STUDENT_A = '55555555-5555-4555-8555-555555555555';
const STUDENT_B = '66666666-6666-4666-8666-666666666666';
const CLASS_A = '77777777-7777-4777-8777-777777777777';

async function makeAuthedRequest(
  url: string,
  opts: {
    method?: string;
    role: 'ADMIN' | 'TEACHER' | 'STUDENT' | 'ACCOUNTANT';
    sub: string;
    tenantId: string;
    body?: unknown;
  }
) {
  const token = await createSessionToken(
    {
      sub: opts.sub,
      tenantId: opts.tenantId,
      role: opts.role as any,
      email: `${opts.role.toLowerCase()}@test.local`,
      mustChangePassword: false,
    },
    '1h'
  );

  return new Request(url, {
    method: opts.method || 'GET',
    headers: {
      cookie: `session_token=${token}`,
      'content-type': 'application/json',
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

test('Phase 2A Revalidation (H1): batch_enroll_direct rolls back transaction on mid-batch DB failure', async (t) => {
  const txEvents: string[] = [];
  let insertCount = 0;
  const previous = globalThis.__supabaseDbPool;

  const mockQuery = async (sql: string, params: any[] = []) => {
    const normalized = sql.replace(/\s+/g, ' ').trim();
    if (/^(BEGIN|COMMIT|ROLLBACK)$/i.test(normalized)) {
      txEvents.push(normalized.toUpperCase());
      return { rows: [] };
    }
    if (/^SELECT status FROM institutions/i.test(normalized)) {
      return { rows: [{ status: 'active' }] };
    }
    if (/FROM institutions WHERE id = \$1/i.test(normalized)) {
      return { rows: [{ id: TENANT_A, name: 'School A', slug: 'school-a', domain: 'a.local', status: 'active', current_academic_year: '2026-27' }] };
    }
    if (/FROM institutional_classes WHERE id = \$1 AND institution_id = \$2/i.test(normalized)) {
      return { rows: [{ id: CLASS_A, class_grade: 'Class 5', section: 'A', max_capacity: 40, academic_year: '2026-27' }] };
    }
    if (/FROM institutional_fee_structures/i.test(normalized)) {
      return { rows: [] };
    }
    if (/FROM institutional_students/i.test(normalized)) {
      return { rows: [{ id: params[0], fee_amount_paid: 0, fee_amount_due: 0 }] };
    }
    if (/^INSERT INTO institutional_class_enrollments/i.test(normalized)) {
      insertCount += 1;
      if (insertCount === 2) {
        throw new Error('Simulated constraint failure on 2nd student');
      }
      return { rows: [] };
    }
    return { rows: [] };
  };

  globalThis.__supabaseDbPool = {
    query: mockQuery,
    async connect() {
      return { query: mockQuery, release() {} };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });

  const req = await makeAuthedRequest('http://localhost:3000/api/institution/classes', {
    method: 'POST',
    role: 'ADMIN',
    sub: TENANT_A,
    tenantId: TENANT_A,
    body: {
      action: 'batch_enroll_direct',
      class_id: CLASS_A,
      students: [
        { student_id: STUDENT_A, roll_number: '1' },
        { student_id: STUDENT_B, roll_number: '2' },
      ],
    },
  });

  const res = await postInstitutionClasses(req);
  assert.equal(res.status, 500);
  assert.ok(txEvents.includes('BEGIN'), 'batch_enroll_direct must start a transaction');
  assert.ok(txEvents.includes('ROLLBACK'), 'batch_enroll_direct must ROLLBACK on mid-batch failure');
  assert.equal(txEvents.includes('COMMIT'), false, 'batch_enroll_direct must not COMMIT on failure');
});

test('Phase 2A Revalidation (H3): GET /api/storage/presign enforces resource-level ownership for student documents and assignments', async (t) => {
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/^SELECT s\.status/i.test(normalized) && /FROM institutional_students/i.test(normalized)) {
        return { rows: params[0] === STUDENT_A && params[1] === TENANT_A ? [{ status: 'active', inst_status: 'active' }] : [] };
      }
      if (/FROM institutional_study_materials/i.test(normalized)) {
        return { rows: params[1] === `institutions/${TENANT_A}/documents/syllabus.pdf` ? [{ id: 'mat-1' }] : [] };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });

  const prevEnv = {
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
  };
  process.env.R2_ACCOUNT_ID = 'test-account';
  process.env.R2_ACCESS_KEY_ID = 'test-access-key';
  process.env.R2_SECRET_ACCESS_KEY = 'test-secret-key';
  process.env.R2_BUCKET_NAME = 'test-bucket';

  try {
    // 1. Student A cannot download Student B's assignment submission
    const otherHwReq = await makeAuthedRequest(
      `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(
        `institutions/${TENANT_A}/assignments/${STUDENT_B}/123-hw.pdf`
      )}`,
      { role: 'STUDENT', sub: STUDENT_A, tenantId: TENANT_A }
    );
    const otherHwRes = await getPresign(otherHwReq);
    assert.equal(otherHwRes.status, 403, 'Student A must not download Student B assignment submission');

    // 2. Student A CAN download their own assignment submission
    const ownHwReq = await makeAuthedRequest(
      `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(
        `institutions/${TENANT_A}/assignments/${STUDENT_A}/123-hw.pdf`
      )}`,
      { role: 'STUDENT', sub: STUDENT_A, tenantId: TENANT_A }
    );
    const ownHwRes = await getPresign(ownHwReq);
    assert.equal(ownHwRes.status, 200, 'Student A must be able to download own assignment submission');

    // 3. Student A cannot download unshared/private staff documents in documents/
    const privateDocReq = await makeAuthedRequest(
      `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(
        `institutions/${TENANT_A}/documents/staff-pan-card.pdf`
      )}`,
      { role: 'STUDENT', sub: STUDENT_A, tenantId: TENANT_A }
    );
    const privateDocRes = await getPresign(privateDocReq);
    assert.equal(privateDocRes.status, 403, 'Student must not download unshared private documents');

    // 4. Student A CAN download shared study material in documents/
    const sharedDocReq = await makeAuthedRequest(
      `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(
        `institutions/${TENANT_A}/documents/syllabus.pdf`
      )}`,
      { role: 'STUDENT', sub: STUDENT_A, tenantId: TENANT_A }
    );
    const sharedDocRes = await getPresign(sharedDocReq);
    assert.equal(sharedDocRes.status, 200, 'Student must be able to download shared study materials');
  } finally {
    process.env.R2_ACCOUNT_ID = prevEnv.R2_ACCOUNT_ID;
    process.env.R2_ACCESS_KEY_ID = prevEnv.R2_ACCESS_KEY_ID;
    process.env.R2_SECRET_ACCESS_KEY = prevEnv.R2_SECRET_ACCESS_KEY;
    process.env.R2_BUCKET_NAME = prevEnv.R2_BUCKET_NAME;
  }
});

test('H4: POST /api/auth/login ignores spoofed x-client-platform: mobile when browser headers are present', async (t) => {
  const passwordHash = await bcrypt.hash('CorrectPass@123', 4);
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/FROM institutional_students/i.test(normalized)) {
        return {
          rows: [{
            id: STUDENT_A,
            student_code: '26101',
            full_name: 'Test Student',
            student_email: 'student@test.local',
            parent_email: null,
            parent_phone: '9999999999',
            institution_id: TENANT_A,
            account_access: { password_hash: passwordHash, must_change_password: false },
            status: 'active',
            inst_name: 'School A',
            inst_status: 'active',
          }],
        };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });

  // Spoofed mobile header from a browser origin
  const spoofedReq = new Request('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-client-platform': 'mobile',
      origin: 'https://alphaeduhub.in',
      'sec-fetch-site': 'same-origin',
    },
    body: JSON.stringify({ email: 'student@test.local', password: 'CorrectPass@123' }),
  });

  const spoofedRes = await postLogin(spoofedReq);
  assert.equal(spoofedRes.status, 403, 'Spoofed mobile header from browser must still be blocked for STUDENT');

  // Legitimate mobile login (no browser origin/sec-fetch headers)
  const mobileReq = new Request('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-client-platform': 'mobile',
    },
    body: JSON.stringify({ email: 'student@test.local', password: 'CorrectPass@123' }),
  });

  const mobileRes = await postLogin(mobileReq);
  assert.equal(mobileRes.status, 200, 'Legitimate mobile login must succeed');
  const mobileJson = await mobileRes.json();
  assert.ok(mobileJson.token, 'Legitimate mobile login must receive token');
});

test('H5: AuthService.login returns identical generic error for unknown user and wrong password', async (t) => {
  const passwordHash = await bcrypt.hash('CorrectPass@123', 4);
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/FROM institutional_students/i.test(normalized) && String(params[0]).includes('existing@')) {
        return {
          rows: [{
            id: STUDENT_A,
            student_code: '26101',
            full_name: 'Test Student',
            student_email: 'existing@test.local',
            parent_email: null,
            parent_phone: null,
            institution_id: TENANT_A,
            account_access: { password_hash: passwordHash, must_change_password: false },
            status: 'active',
            inst_name: 'School A',
            inst_status: 'active',
          }],
        };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });

  const unknownRes = await AuthService.login({ email: 'nobody@test.local', password: 'WrongPassword' }, null);
  const wrongPwRes = await AuthService.login({ email: 'existing@test.local', password: 'WrongPassword' }, null);

  assert.equal(unknownRes.success, false);
  assert.equal(wrongPwRes.success, false);
  assert.equal(
    wrongPwRes.error,
    unknownRes.error,
    'Wrong password and unknown user must return identical generic error message'
  );
});

test('H6: extractClientIp does not trust leftmost spoofed x-forwarded-for hop and auth routes are rate-limited', () => {
  const req = new Request('http://localhost:3000/api/auth/login', {
    headers: {
      'x-forwarded-for': '1.2.3.4, 198.51.100.42',
    },
  });
  assert.equal(extractClientIp(req), '198.51.100.42', 'Must use rightmost proxy-appended IP, not spoofable leftmost');

  for (const route of [
    'src/app/api/auth/change-password/route.ts',
    'src/app/api/auth/refresh/route.ts',
    'src/app/api/auth/mobile-claim/route.ts',
    'src/app/api/auth/google/route.ts',
  ]) {
    const src = fs.readFileSync(path.join(process.cwd(), route), 'utf8');
    assert.match(src, /rateLimit\(/, `${route} must enforce rateLimit()`);
  }
});

test('M5: isRootOwnerEmail requires explicit ROOT_OWNER_EMAIL env var with no hardcoded fallback', () => {
  const prev = process.env.ROOT_OWNER_EMAIL;
  try {
    delete process.env.ROOT_OWNER_EMAIL;
    assert.equal(
      isRootOwnerEmail('anupamyadav6477@gmail.com'),
      false,
      'Hardcoded personal email must not grant root owner access when env var is unset'
    );

    process.env.ROOT_OWNER_EMAIL = 'root@alphaeduhub.example';
    assert.equal(isRootOwnerEmail('root@alphaeduhub.example'), true);
    assert.equal(isRootOwnerEmail('anupamyadav6477@gmail.com'), false);
  } finally {
    if (prev !== undefined) process.env.ROOT_OWNER_EMAIL = prev;
    else delete process.env.ROOT_OWNER_EMAIL;
  }
});

test('M6: verifyLogin2FA enforces atomic attempt limits and single-use OTP consumption', async (t) => {
  const previous = globalThis.__supabaseDbPool;
  const prevResend = process.env.RESEND_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 're_test_mock_key';
  globalThis.fetch = (async () => new Response(JSON.stringify({ id: 'mock-email-id' }), { status: 200 })) as typeof fetch;

  const passwordHash = await bcrypt.hash('AdminPass@123', 4);
  globalThis.__supabaseDbPool = {
    async query(sql: string) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/FROM institutions/i.test(normalized)) {
        return {
          rows: [{
            id: TENANT_A,
            name: 'School A',
            contact_email: 'admin@school.test',
            contact_phone: '9999999999',
            notes: JSON.stringify({ password_hash: passwordHash, must_change_password: false }),
            status: 'active',
            must_reset_password: false,
          }],
        };
      }
      return { rows: [] };
    },
  };
  t.after(() => {
    globalThis.__supabaseDbPool = previous;
    globalThis.fetch = prevFetch;
    if (prevResend !== undefined) process.env.RESEND_API_KEY = prevResend;
    else delete process.env.RESEND_API_KEY;
  });

  const loginRes = await AuthService.login({ email: 'admin@school.test', password: 'AdminPass@123' }, null);
  assert.equal(loginRes.requiresOtp, true);
  assert.ok(loginRes.challengeId);

  // Fire 7 concurrent wrong OTP attempts; max allowed is 5
  const results = await Promise.all(
    Array.from({ length: 7 }, () => AuthService.verifyLogin2FA(loginRes.challengeId!, '000000'))
  );
  assert.equal(results.every((r) => r.success === false), true);
  const lockedOrInvalidated = results.filter(
    (r) =>
      r.error?.includes('Too many incorrect verification attempts') ||
      r.error?.includes('Login session expired or invalid')
  );
  assert.ok(
    lockedOrInvalidated.length >= 2,
    'Concurrent OTP attempts beyond MAX_OTP_ATTEMPTS must lock out and invalidate the challenge'
  );
});

test('M7: logout clears cookies using getSessionCookieOptions (respecting COOKIE_SECURE)', async (t) => {
  useActiveAccountFixtures(t, [{ userId: STUDENT_A, tenantId: TENANT_A, type: 'student' }]);
  const prevSecure = process.env.COOKIE_SECURE;
  process.env.COOKIE_SECURE = 'true';
  try {
    const req = await makeAuthedRequest('http://localhost:3000/api/auth/logout', {
      method: 'POST',
      role: 'STUDENT',
      sub: STUDENT_A,
      tenantId: TENANT_A,
    });
    const res = await postLogout(req);
    const setCookies = res.headers.getSetCookie?.() ?? [];
    const sessionClear = setCookies.find((c) => c.startsWith('session_token='));
    assert.ok(sessionClear, 'logout must clear session_token');
    assert.match(sessionClear!, /;\s*Secure\b/i, 'Cleared cookie must include Secure when COOKIE_SECURE=true');
  } finally {
    if (prevSecure !== undefined) process.env.COOKIE_SECURE = prevSecure;
    else delete process.env.COOKIE_SECURE;
  }
});
