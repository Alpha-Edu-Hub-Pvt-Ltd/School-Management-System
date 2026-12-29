import { useActiveAccountFixtures } from '../helpers/account-fixtures';
import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

import { middleware } from '@/middleware';
import { createSessionToken } from '@/lib/jwt';
import {
  authenticateRequest,
  isTeacherRecordAuthorized,
  requireInstitutionTenant,
  requireStudentAccess,
  requireTeacherAccess,
} from '@/lib/auth/guards';
import { Role } from '@/types';

import { GET as getStudents } from '@/app/api/institution/students/route';
import { GET as getStaff } from '@/app/api/institution/staff/route';
import { GET as getClasses } from '@/app/api/institution/classes/route';
import { GET as getFees } from '@/app/api/institution/fees/route';
import { GET as getPayroll } from '@/app/api/institution/payroll/route';
import { GET as getBilling } from '@/app/api/institution/billing/route';
import { GET as getReports } from '@/app/api/institution/reports/route';
import { GET as getTeacherDashboard } from '@/app/api/teacher/dashboard/route';
import { GET as getTeacherAssignments } from '@/app/api/teacher/assignments/route';
import { POST as createStudentPaymentLink } from '@/app/api/student/fees/razorpay/create-link/route';
import { POST as verifyStudentPayment } from '@/app/api/student/fees/razorpay/verify-payment/route';

const SCHOOL_A = '11111111-1111-4111-8111-111111111111';
const SCHOOL_B = '22222222-2222-4222-8222-222222222222';
const ACCOUNTANT_A = '33333333-3333-4333-8333-333333333331';
const TEACHER_A = '33333333-3333-4333-8333-333333333332';
const TEACHER_B = '44444444-4444-4444-8444-444444444442';
const STUDENT_A = '55555555-5555-4555-8555-555555555551';
const STUDENT_B = '66666666-6666-4666-8666-666666666661';
const PARENT_A = '77777777-7777-4777-8777-777777777771';

async function authedRequest(
  url: string,
  opts: {
    method?: string;
    role: Role;
    sub: string;
    tenantId: string | null;
    headers?: Record<string, string>;
    body?: unknown;
  }
) {
  const token = await createSessionToken(
    {
      sub: opts.sub,
      tenantId: opts.tenantId,
      role: opts.role,
      email: `${opts.role.toLowerCase()}@school.test`,
      mustChangePassword: false,
    },
    '1h'
  );

  return new Request(url, {
    method: opts.method || 'GET',
    headers: {
      cookie: `session_token=${token}`,
      Authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...(opts.headers || {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
}

test('Accountant role is classified distinctly and scoped to finance routes in their own school', async (t) => {
  useActiveAccountFixtures(t, [
    { userId: ACCOUNTANT_A, tenantId: SCHOOL_A, type: 'staff' },
  ]);
  const req = await authedRequest('http://localhost:3000/api/institution/fees', {
    role: Role.ACCOUNTANT,
    sub: ACCOUNTANT_A,
    tenantId: SCHOOL_A,
  });

  const actor = await authenticateRequest(req);
  assert.equal(actor?.role, 'accountant');
  assert.equal(actor?.isInstitutionAdmin, false);

  // Allowed through auth guard when allowAccountant is enabled for School A (reaches DB -> 503 offline, never 401/403)
  for (const [label, handler, url] of [
    ['GET /api/institution/fees', getFees, 'http://localhost:3000/api/institution/fees'],
    ['GET /api/institution/payroll', getPayroll, 'http://localhost:3000/api/institution/payroll'],
    ['GET /api/institution/billing', getBilling, 'http://localhost:3000/api/institution/billing'],
    ['GET /api/institution/reports', getReports, 'http://localhost:3000/api/institution/reports'],
  ] as const) {
    const res = await handler(await authedRequest(url, { role: Role.ACCOUNTANT, sub: ACCOUNTANT_A, tenantId: SCHOOL_A }));
    assert.notEqual(res.status, 401, `${label} should not reject Accountant with 401`);
    assert.notEqual(res.status, 403, `${label} should not reject Accountant with 403`);
  }

  // Cross-tenant override to School B is rejected with 403
  const crossTenantReq = await authedRequest(
    `http://localhost:3000/api/institution/fees?institutionId=${SCHOOL_B}`,
    {
      role: Role.ACCOUNTANT,
      sub: ACCOUNTANT_A,
      tenantId: SCHOOL_A,
    }
  );
  const crossTenantAuth = await requireInstitutionTenant(crossTenantReq, null, { allowAccountant: true });
  assert.equal(crossTenantAuth.ok, false);
  if (!crossTenantAuth.ok) {
    assert.equal(crossTenantAuth.response.status, 403);
  }

  // Non-finance institution routes and teacher/student routes reject Accountant with 403
  assert.equal(
    (await getStudents(await authedRequest('http://localhost:3000/api/institution/students', { role: Role.ACCOUNTANT, sub: ACCOUNTANT_A, tenantId: SCHOOL_A }))).status,
    403
  );
  assert.equal(
    (await getStaff(await authedRequest('http://localhost:3000/api/institution/staff', { role: Role.ACCOUNTANT, sub: ACCOUNTANT_A, tenantId: SCHOOL_A }))).status,
    403
  );
  assert.equal(
    (await getClasses(await authedRequest('http://localhost:3000/api/institution/classes', { role: Role.ACCOUNTANT, sub: ACCOUNTANT_A, tenantId: SCHOOL_A }))).status,
    403
  );
  assert.equal(
    (await getTeacherDashboard(await authedRequest('http://localhost:3000/api/teacher/dashboard', { role: Role.ACCOUNTANT, sub: ACCOUNTANT_A, tenantId: SCHOOL_A }))).status,
    403
  );
  assert.equal(
    (await createStudentPaymentLink(await authedRequest('http://localhost:3000/api/student/fees/razorpay/create-link', { method: 'POST', role: Role.ACCOUNTANT, sub: ACCOUNTANT_A, tenantId: SCHOOL_A, body: { amountInRupees: 500 } }))).status,
    403
  );
});

test('Edge middleware restricts Accountant to finance subpaths within /institution', async () => {
  const token = await createSessionToken(
    {
      sub: ACCOUNTANT_A,
      tenantId: SCHOOL_A,
      role: Role.ACCOUNTANT,
      email: 'accountant@school.test',
      mustChangePassword: false,
    },
    '1h'
  );

  for (const allowedPath of ['/finance', '/institution/fees', '/institution/payroll', '/institution/billing']) {
    const res = await middleware(
      new NextRequest(`http://localhost:3000${allowedPath}`, {
        headers: { cookie: `session_token=${token}` },
      })
    );
    assert.equal(res.status, 200, `Expected 200 for Accountant on ${allowedPath}`);
  }

  for (const blockedPath of ['/institution', '/institution/analysis', '/institution/students', '/institution/staff', '/institution/classes', '/teacher', '/new-superadmin']) {
    const res = await middleware(
      new NextRequest(`http://localhost:3000${blockedPath}`, {
        headers: { cookie: `session_token=${token}` },
      })
    );
    assert.equal(res.status, 307, `Expected 307 redirect for Accountant on ${blockedPath}`);
    assert.ok((res.headers.get('location') || '').endsWith('/unauthorized'));
  }
});

test('Parent and Student roles are isolated from institution/teacher portals and other students', async (t) => {
  useActiveAccountFixtures(t, [
    { userId: STUDENT_A, tenantId: SCHOOL_A, type: 'student' },
    { userId: PARENT_A, tenantId: SCHOOL_A, type: 'student' },
  ]);
  for (const role of [Role.PARENT, Role.STUDENT]) {
    const sub = role === Role.PARENT ? PARENT_A : STUDENT_A;

    assert.equal(
      (await getStudents(await authedRequest('http://localhost:3000/api/institution/students', { role, sub, tenantId: SCHOOL_A }))).status,
      403
    );
    assert.equal(
      (await getTeacherAssignments(await authedRequest('http://localhost:3000/api/teacher/assignments', { role, sub, tenantId: SCHOOL_A }))).status,
      403
    );

    // Accessing another student's ID via requireStudentAccess is blocked with 403
    const otherStudentReq = await authedRequest(
      `http://localhost:3000/api/student/examinations?student_id=${STUDENT_B}`,
      { role, sub, tenantId: SCHOOL_A }
    );
    const otherAccess = await requireStudentAccess(otherStudentReq, STUDENT_B);
    assert.equal(otherAccess.ok, false);
    if (!otherAccess.ok) {
      assert.equal(otherAccess.response.status, 403);
    }

    // Accessing own linked ID passes auth guard (succeeds with live DB, or throws DatabaseUnavailableError offline)
    const selfReq = await authedRequest(
      `http://localhost:3000/api/student/examinations?student_id=${sub}`,
      { role, sub, tenantId: SCHOOL_A }
    );
    if (process.env.RUN_LIVE_STAGING_TESTS === 'true') {
      const selfAccess = await requireStudentAccess(selfReq, sub);
      assert.equal(selfAccess.ok, true);
      if (selfAccess.ok) {
        assert.equal(selfAccess.effectiveStudentId, sub);
        assert.equal(selfAccess.tenant.id, SCHOOL_A);
      }
    } else {
      await assert.rejects(
        () => requireStudentAccess(selfReq, sub),
        (err: any) => err?.code === 'DATABASE_UNAVAILABLE'
      );
    }
  }

  // Student payment endpoints reject cross-student, cross-tenant, and Parent direct student-only spoofing
  for (const handler of [createStudentPaymentLink, verifyStudentPayment]) {
    const crossStudentRes = await handler(
      await authedRequest('http://localhost:3000/api/student/fees/razorpay', {
        method: 'POST',
        role: Role.STUDENT,
        sub: STUDENT_A,
        tenantId: SCHOOL_A,
        body: { studentId: STUDENT_B, institutionId: SCHOOL_A, amountInRupees: 500 },
      })
    );
    assert.equal(crossStudentRes.status, 403);

    const crossTenantRes = await handler(
      await authedRequest('http://localhost:3000/api/student/fees/razorpay', {
        method: 'POST',
        role: Role.STUDENT,
        sub: STUDENT_A,
        tenantId: SCHOOL_A,
        body: { studentId: STUDENT_A, institutionId: SCHOOL_B, amountInRupees: 500 },
      })
    );
    assert.equal(crossTenantRes.status, 403);
  }
});

test('Teacher ownership and two-school campus isolation are enforced', async (t) => {
  useActiveAccountFixtures(t, [
    { userId: SCHOOL_A, tenantId: SCHOOL_A, type: 'institution' },
    { userId: TEACHER_A, tenantId: SCHOOL_A, type: 'staff' },
  ]);
  const teacherReq = await authedRequest('http://localhost:3000/api/teacher/profile', {
    role: Role.TEACHER,
    sub: TEACHER_A,
    tenantId: SCHOOL_A,
  });

  const actor = await authenticateRequest(teacherReq);
  assert.ok(actor);
  assert.equal(isTeacherRecordAuthorized(actor, { id: TEACHER_A, institution_id: SCHOOL_A }), true);
  assert.equal(isTeacherRecordAuthorized(actor, { id: TEACHER_B, institution_id: SCHOOL_A }), false);
  assert.equal(isTeacherRecordAuthorized(actor, { id: TEACHER_A, institution_id: SCHOOL_B }), false);

  const crossTeacherAccess = await requireTeacherAccess(teacherReq, TEACHER_B);
  assert.equal(crossTeacherAccess.ok, false);
  if (!crossTeacherAccess.ok) {
    assert.equal(crossTeacherAccess.response.status, 403);
  }

  // Admin of School A cannot spoof School B via header or query
  const adminSpoofReq = await authedRequest('http://localhost:3000/api/institution/students', {
    role: Role.ADMIN,
    sub: SCHOOL_A,
    tenantId: SCHOOL_A,
    headers: { 'x-institution-id': SCHOOL_B },
  });
  const adminSpoofRes = await requireInstitutionTenant(adminSpoofReq);
  assert.equal(adminSpoofRes.ok, false);
  if (!adminSpoofRes.ok) {
    assert.equal(adminSpoofRes.response.status, 403);
  }
});
