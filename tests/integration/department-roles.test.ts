import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

import { middleware } from '@/middleware';
import { createSessionToken } from '@/lib/jwt';
import { Role } from '@/types';
import {
  normalizeStaffPortalRole,
  getPortalHomePathForRole,
} from '@/lib/auth/portal-roles';
import { mapActorToAiRole } from '@/lib/ai/assistant-security';
import { useActiveAccountFixtures } from '../helpers/account-fixtures';

import { GET as getFinanceSummary } from '@/app/api/institution/finance/route';
import { GET as getAdmissions } from '@/app/api/institution/admissions/route';
import { GET as getExamController } from '@/app/api/institution/exam-controller/route';

const SCHOOL_A = '11111111-1111-4111-8111-111111111111';
const FINANCE_ID = 'aaaa1111-1111-4111-8111-111111111111';
const ADMISSIONS_ID = 'bbbb2222-2222-4222-8222-222222222222';
const EXAM_CTRL_ID = 'cccc3333-3333-4333-8333-333333333333';

async function authedReq(url: string, role: (typeof Role)[keyof typeof Role], sub: string) {
  const token = await createSessionToken(
    {
      sub,
      tenantId: SCHOOL_A,
      role,
      email: `${role.toLowerCase()}@school.test`,
      mustChangePassword: false,
    },
    '1h'
  );
  return new Request(url, {
    headers: {
      cookie: `session_token=${token}`,
      Authorization: `Bearer ${token}`,
    },
  });
}

test('Portal role normalization and default home route resolution', () => {
  assert.equal(normalizeStaffPortalRole('FINANCE'), 'FINANCE');
  assert.equal(normalizeStaffPortalRole(undefined, 'Finance Officer', 'Accountant'), 'FINANCE');
  assert.equal(normalizeStaffPortalRole(undefined, 'Admissions Officer', ''), 'ADMISSIONS');
  assert.equal(normalizeStaffPortalRole(undefined, 'Exam Controller', ''), 'EXAM_CONTROLLER');
  assert.equal(normalizeStaffPortalRole(undefined, 'Teacher', 'Senior Teacher'), 'TEACHER');

  assert.equal(getPortalHomePathForRole(Role.FINANCE), '/finance');
  assert.equal(getPortalHomePathForRole(Role.ACCOUNTANT), '/finance');
  assert.equal(getPortalHomePathForRole(Role.ADMISSIONS), '/admissions');
  assert.equal(getPortalHomePathForRole(Role.EXAM_CONTROLLER), '/exam-controller');
  assert.equal(getPortalHomePathForRole(Role.TEACHER), '/new-teacher');
  assert.equal(getPortalHomePathForRole(Role.ADMIN), '/institution');

  assert.equal(mapActorToAiRole({ isSuperAdmin: false, isInstitutionAdmin: false, role: 'finance' }), 'accountant');
  assert.equal(mapActorToAiRole({ isSuperAdmin: false, isInstitutionAdmin: false, role: 'admissions' }), 'admissions');
  assert.equal(mapActorToAiRole({ isSuperAdmin: false, isInstitutionAdmin: false, role: 'exam_controller' }), 'exam_controller');
});

test('Edge middleware isolates Finance, Admissions, and Exam Controller workspaces', async () => {
  const finToken = await createSessionToken(
    { sub: FINANCE_ID, tenantId: SCHOOL_A, role: Role.FINANCE, email: 'fin@school.test', mustChangePassword: false },
    '1h'
  );
  for (const okPath of ['/finance', '/finance/expenses', '/finance/waivers', '/institution/fees', '/institution/students']) {
    const res = await middleware(new NextRequest(`http://localhost:3000${okPath}`, { headers: { cookie: `session_token=${finToken}` } }));
    assert.equal(res.status, 200, `FINANCE should access ${okPath}`);
  }
  for (const blocked of ['/admissions', '/exam-controller', '/institution/staff', '/institution/examinations']) {
    const res = await middleware(new NextRequest(`http://localhost:3000${blocked}`, { headers: { cookie: `session_token=${finToken}` } }));
    assert.equal(res.status, 307);
    assert.ok((res.headers.get('location') || '').endsWith('/unauthorized'), `FINANCE should be blocked from ${blocked}`);
  }

  const admToken = await createSessionToken(
    { sub: ADMISSIONS_ID, tenantId: SCHOOL_A, role: Role.ADMISSIONS, email: 'adm@school.test', mustChangePassword: false },
    '1h'
  );
  for (const okPath of ['/admissions', '/admissions/pipeline', '/admissions/seats', '/institution/students', '/institution/classes']) {
    const res = await middleware(new NextRequest(`http://localhost:3000${okPath}`, { headers: { cookie: `session_token=${admToken}` } }));
    assert.equal(res.status, 200, `ADMISSIONS should access ${okPath}`);
  }
  for (const blocked of ['/finance', '/exam-controller', '/institution/fees', '/institution/staff']) {
    const res = await middleware(new NextRequest(`http://localhost:3000${blocked}`, { headers: { cookie: `session_token=${admToken}` } }));
    assert.equal(res.status, 307);
    assert.ok((res.headers.get('location') || '').endsWith('/unauthorized'), `ADMISSIONS should be blocked from ${blocked}`);
  }

  const examToken = await createSessionToken(
    { sub: EXAM_CTRL_ID, tenantId: SCHOOL_A, role: Role.EXAM_CONTROLLER, email: 'exam@school.test', mustChangePassword: false },
    '1h'
  );
  for (const okPath of ['/exam-controller', '/exam-controller/hall-tickets', '/exam-controller/moderation', '/institution/examinations', '/institution/results', '/institution/duties']) {
    const res = await middleware(new NextRequest(`http://localhost:3000${okPath}`, { headers: { cookie: `session_token=${examToken}` } }));
    assert.equal(res.status, 200, `EXAM_CONTROLLER should access ${okPath}`);
  }
  for (const blocked of ['/finance', '/admissions', '/institution/fees', '/institution/payroll']) {
    const res = await middleware(new NextRequest(`http://localhost:3000${blocked}`, { headers: { cookie: `session_token=${examToken}` } }));
    assert.equal(res.status, 307);
    assert.ok((res.headers.get('location') || '').endsWith('/unauthorized'), `EXAM_CONTROLLER should be blocked from ${blocked}`);
  }
});

test('Department API endpoints enforce strict role isolation', async (t) => {
  useActiveAccountFixtures(t, [
    { userId: FINANCE_ID, tenantId: SCHOOL_A, type: 'staff' },
    { userId: ADMISSIONS_ID, tenantId: SCHOOL_A, type: 'staff' },
    { userId: EXAM_CTRL_ID, tenantId: SCHOOL_A, type: 'staff' },
  ]);

  // Authorized role passes auth guard (reaches DB/offline handler, never 401/403)
  assert.notEqual((await getFinanceSummary(await authedReq('http://localhost:3000/api/institution/finance', Role.FINANCE, FINANCE_ID))).status, 403);
  assert.notEqual((await getAdmissions(await authedReq('http://localhost:3000/api/institution/admissions', Role.ADMISSIONS, ADMISSIONS_ID))).status, 403);
  assert.notEqual((await getExamController(await authedReq('http://localhost:3000/api/institution/exam-controller', Role.EXAM_CONTROLLER, EXAM_CTRL_ID))).status, 403);

  // Cross-department calls are strictly rejected with 403
  assert.equal((await getFinanceSummary(await authedReq('http://localhost:3000/api/institution/finance', Role.ADMISSIONS, ADMISSIONS_ID))).status, 403);
  assert.equal((await getAdmissions(await authedReq('http://localhost:3000/api/institution/admissions', Role.FINANCE, FINANCE_ID))).status, 403);
  assert.equal((await getExamController(await authedReq('http://localhost:3000/api/institution/exam-controller', Role.FINANCE, FINANCE_ID))).status, 403);
  assert.equal((await getFinanceSummary(await authedReq('http://localhost:3000/api/institution/finance', Role.EXAM_CONTROLLER, EXAM_CTRL_ID))).status, 403);
});
