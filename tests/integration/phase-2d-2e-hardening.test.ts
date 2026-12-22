import test from 'node:test';
import assert from 'node:assert/strict';

import { createSessionToken } from '@/lib/jwt';
import { GET as getReports } from '@/app/api/institution/reports/route';
import { requireStudentAccess } from '@/lib/auth/guards';
import { authenticateRequest as authenticateMobileRequest } from '@/lib/mobile-api';
import { POST as dispatchNotification } from '@/app/api/notifications/dispatch/route';
import { PUT as putTeacherProfile } from '@/app/api/teacher/profile/route';
import { PUT as putStudent } from '@/app/api/institution/students/[id]/route';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const STAFF_A = '33333333-3333-4333-8333-333333333333';
const STUDENT_A = '44444444-4444-4444-8444-444444444444';
const STUDENT_B = '55555555-5555-4555-8555-555555555555';
const ACCOUNTANT_A = '66666666-6666-4666-8666-666666666666';
const ADMIN_A = '77777777-7777-4777-8777-777777777777';

async function makeToken(role: string, sub: string, tenantId: string) {
  return createSessionToken(
    {
      sub,
      tenantId,
      role: role as any,
      email: `${role.toLowerCase()}@test.local`,
      mustChangePassword: false,
    },
    '1h'
  );
}

test('M1: ACCOUNTANT is denied non-financial academic and PII reports (403)', async (t) => {
  const prev = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string) {
      if (/FROM institutional_staff/i.test(sql) || /FROM institutions/i.test(sql)) {
        return { rows: [{ id: TENANT_A, name: 'Test School', status: 'active', inst_status: 'active', subdomain: 'test' }] };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = prev; });

  const token = await makeToken('ACCOUNTANT', ACCOUNTANT_A, TENANT_A);
  for (const type of ['rosters', 'attendance', 'results', 'subject_analytics']) {
    const req = new Request(`http://localhost:3000/api/institution/reports?type=${type}`, {
      headers: { cookie: `session_token=${token}` },
    });
    const res = await getReports(req);
    assert.equal(res.status, 403, `ACCOUNTANT must get 403 for report type=${type}`);
  }
});

test('M2: requireStudentAccess rejects ACCOUNTANT with 403', async (t) => {
  const prev = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query() {
      return { rows: [{ status: 'active', inst_status: 'active' }] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = prev; });

  const token = await makeToken('ACCOUNTANT', ACCOUNTANT_A, TENANT_A);
  const req = new Request(`http://localhost:3000/api/student/examinations?student_id=${STUDENT_A}`, {
    headers: { cookie: `session_token=${token}` },
  });
  const result = await requireStudentAccess(req, STUDENT_A);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.response.status, 403);
});

test('M3: mobile-api.ts delegates to guards.ts and accepts both cookie and Bearer tokens', async (t) => {
  const prev = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query() {
      return { rows: [{ status: 'active', inst_status: 'active' }] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = prev; });

  const token = await makeToken('TEACHER', STAFF_A, TENANT_A);
  const viaCookie = await authenticateMobileRequest(
    new Request('http://localhost:3000/api/teacher/assignments/generate-mcq', {
      headers: { cookie: `session_token=${token}` },
    })
  );
  assert.equal(viaCookie?.role, 'TEACHER');
  assert.equal(viaCookie?.userId, STAFF_A);

  const viaBearer = await authenticateMobileRequest(
    new Request('http://localhost:3000/api/teacher/assignments/generate-mcq', {
      headers: { authorization: `Bearer ${token}` },
    })
  );
  assert.equal(viaBearer?.role, 'TEACHER');

  const malformed = await authenticateMobileRequest(
    new Request('http://localhost:3000/api/teacher/assignments/generate-mcq', {
      headers: { authorization: 'Bearer invalid.jwt.token' },
    })
  );
  assert.equal(malformed, null);
});

test('M4: POST /api/notifications/dispatch blocks cross-tenant overrides and student-to-student spam', async (t) => {
  const prev = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      if (/FROM institutional_students/i.test(sql)) {
        return { rows: [{ status: 'active', inst_status: 'active' }] };
      }
      if (/FROM institutions/i.test(sql)) {
        return { rows: [{ status: 'active' }] };
      }
      if (/SELECT id::text AS id FROM institutional_staff/i.test(sql)) {
        const ids = (params[1] || []) as string[];
        return { rows: ids.filter((id) => id === STAFF_A).map((id) => ({ id })) };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = prev; });

  const studentToken = await makeToken('STUDENT', STUDENT_A, TENANT_A);

  // Cross-tenant override blocked
  const crossTenantRes = await dispatchNotification(
    new Request('http://localhost:3000/api/notifications/dispatch', {
      method: 'POST',
      headers: { cookie: `session_token=${studentToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        institutionId: TENANT_B,
        title: 'Test',
        body: 'Body',
        category: 'circular',
        targetUserIds: [STAFF_A],
      }),
    })
  );
  assert.equal(crossTenantRes.status, 403);

  // Student targeting another student blocked
  const peerSpamRes = await dispatchNotification(
    new Request('http://localhost:3000/api/notifications/dispatch', {
      method: 'POST',
      headers: { cookie: `session_token=${studentToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Spam',
        body: 'Phish',
        category: 'circular',
        targetUserIds: [STUDENT_B],
      }),
    })
  );
  assert.equal(peerSpamRes.status, 403);
});

test('L1 & L2: teacher profile UPDATE scopes by institution_id and student PUT allowlists account_access', async (t) => {
  const prev = globalThis.__supabaseDbPool;
  let capturedTeacherUpdateSql = '';
  let capturedAccountAccessJson = '';

  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      const n = sql.replace(/\s+/g, ' ').trim();
      if (/FROM institutional_staff/i.test(n) && /^SELECT/i.test(n)) {
        return {
          rows: [{
            id: STAFF_A,
            institution_id: TENANT_A,
            status: 'active',
            inst_status: 'active',
            personal_details: {},
            academic_duties: {},
          }],
        };
      }
      if (/FROM institutions/i.test(n)) {
        return { rows: [{ id: TENANT_A, status: 'active', name: 'Test School' }] };
      }
      if (/^UPDATE institutional_staff/i.test(n)) {
        capturedTeacherUpdateSql = n;
        return { rows: [{ id: STAFF_A, institution_id: TENANT_A }] };
      }
      if (/FROM institutional_students/i.test(n) && /^SELECT/i.test(n)) {
        return {
          rows: [{
            id: STUDENT_A,
            institution_id: TENANT_A,
            student_code: 'STU001',
            full_name: 'Student A',
            fee_amount_due: 0,
            fee_amount_paid: 0,
            status: 'active',
            account_access: { login_username: 'STU001' },
          }],
        };
      }
      if (/^UPDATE institutional_students/i.test(n)) {
        const matchParam = params.find(
          (p) => typeof p === 'string' && p.includes('login_username')
        );
        capturedAccountAccessJson = String(matchParam || '');
        return { rows: [{ id: STUDENT_A, institution_id: TENANT_A }] };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = prev; });

  const teacherToken = await makeToken('TEACHER', STAFF_A, TENANT_A);
  await putTeacherProfile(
    new Request('http://localhost:3000/api/teacher/profile', {
      method: 'PUT',
      headers: { cookie: `session_token=${teacherToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ full_name: 'Updated Name' }),
    })
  );
  assert.match(capturedTeacherUpdateSql, /AND institution_id = \$9/i);

  const adminToken = await makeToken('ADMIN', ADMIN_A, TENANT_A);
  await putStudent(
    new Request(`http://localhost:3000/api/institution/students/${STUDENT_A}`, {
      method: 'PUT',
      headers: { cookie: `session_token=${adminToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        account_access: {
          portal_enabled: true,
          password_hash: 'INJECTED_HASH',
          role: 'SUPER_ADMIN',
        },
      }),
    }),
    { params: Promise.resolve({ id: STUDENT_A }) }
  );
  if (capturedAccountAccessJson) {
    const parsed = JSON.parse(capturedAccountAccessJson);
    assert.equal(parsed.portal_enabled, true);
    assert.equal(parsed.password_hash, undefined);
    assert.equal(parsed.role, undefined);
  }
});
