import { useActiveAccountFixtures } from '../helpers/account-fixtures';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { createSessionToken } from '@/lib/jwt';
import { Role } from '@/types';

import { GET as getInstitutions, POST as postInstitutions } from '@/app/api/institutions/route';
import { POST as rotateCreds } from '@/app/api/institutions/[id]/rotate-credentials/route';
import { GET as getDashboard } from '@/app/api/dashboard/route';
import { GET as getSystemHealth } from '@/app/api/system-health/route';
import { GET as getStudents, POST as postStudents, PATCH as patchStudents } from '@/app/api/institution/students/route';
import { GET as getStudentById, PUT as putStudentById } from '@/app/api/institution/students/[id]/route';
import { POST as bulkUploadStudents } from '@/app/api/institution/students/bulk-upload/route';
import { GET as getStaff, POST as postStaff } from '@/app/api/institution/staff/route';
import { GET as getStaffById, PUT as putStaffById } from '@/app/api/institution/staff/[id]/route';
import { POST as bulkUploadStaff } from '@/app/api/institution/staff/bulk-upload/route';
import { GET as getClasses } from '@/app/api/institution/classes/route';
import { GET as getSubjects } from '@/app/api/institution/subjects/route';
import { GET as getFees, POST as postFees } from '@/app/api/institution/fees/route';
import { POST as postFeeLookup } from '@/app/api/institution/fees/lookup/route';
import { POST as createOfficeFeeOrder } from '@/app/api/institution/fees/razorpay/create-order/route';
import { POST as verifyOfficeFeePayment } from '@/app/api/institution/fees/razorpay/verify/route';
import { GET as getPayroll } from '@/app/api/institution/payroll/route';
import { GET as getBilling } from '@/app/api/institution/billing/route';
import { POST as createBillingOrder } from '@/app/api/institution/billing/create-order/route';
import { POST as verifyBillingPayment } from '@/app/api/institution/billing/verify-payment/route';
import { GET as getExaminations } from '@/app/api/institution/examinations/route';
import { GET as getResults } from '@/app/api/institution/results/route';
import { GET as getTimetable } from '@/app/api/institution/timetable/route';
import { GET as getCalendar, POST as postCalendar } from '@/app/api/institution/calendar/route';
import { GET as getSupport } from '@/app/api/institution/support/route';
import { GET as getData } from '@/app/api/institution/data/route';
import { POST as postSwitch } from '@/app/api/institution/switch/route';
import { POST as postProvision } from '@/app/api/institution/provision-fresh/route';
import { GET as getTeacherAssignments } from '@/app/api/teacher/assignments/route';
import { GET as getTeacherPayroll } from '@/app/api/teacher/payroll/route';
import { GET as getTeacherProfile } from '@/app/api/teacher/profile/route';
import { GET as getTeacherDashboard } from '@/app/api/teacher/dashboard/route';
import { GET as getStudentExams } from '@/app/api/student/examinations/route';
import { POST as postAiAssistant } from '@/app/api/ai/assistant/route';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const TEACHER_A = '33333333-3333-4333-8333-333333333333';
const TEACHER_B = '44444444-4444-4444-8444-444444444444';
const STUDENT_A = '55555555-5555-4555-8555-555555555555';
const STUDENT_B = '66666666-6666-4666-8666-666666666666';

async function makeAuthedRequest(
  url: string,
  opts: {
    method?: string;
    role: keyof typeof Role | 'ADMIN' | 'TEACHER' | 'STUDENT' | 'SUPER_ADMIN';
    sub: string;
    tenantId: string | null;
    body?: any;
    headers?: Record<string, string>;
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
      ...(opts.headers || {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
}

test('Unauthenticated requests are rejected with 401 across all protected APIs', async () => {
  const checks: Array<[string, () => Promise<Response>]> = [
    ['GET /api/institutions', () => getInstitutions(new Request('http://localhost:3000/api/institutions'))],
    ['POST /api/institutions', () => postInstitutions(new Request('http://localhost:3000/api/institutions', { method: 'POST', body: '{}' }))],
    ['POST /api/institutions/[id]/rotate-credentials', () => rotateCreds(new Request('http://localhost:3000/api/institutions/1/rotate-credentials', { method: 'POST' }), { params: Promise.resolve({ id: TENANT_A }) })],
    ['GET /api/dashboard', () => getDashboard(new Request('http://localhost:3000/api/dashboard'))],
    ['GET /api/system-health', () => getSystemHealth(new Request('http://localhost:3000/api/system-health'))],
    ['GET /api/institution/students', () => getStudents(new Request('http://localhost:3000/api/institution/students'))],
    ['POST /api/institution/students', () => postStudents(new Request('http://localhost:3000/api/institution/students', { method: 'POST', body: '{}' }))],
    ['PATCH /api/institution/students', () => patchStudents(new Request('http://localhost:3000/api/institution/students', { method: 'PATCH', body: '{}' }))],
    ['GET /api/institution/students/[id]', () => getStudentById(new Request('http://localhost:3000/api/institution/students/1'), { params: { id: STUDENT_A } })],
    ['PUT /api/institution/students/[id]', () => putStudentById(new Request('http://localhost:3000/api/institution/students/1', { method: 'PUT', body: '{}' }), { params: { id: STUDENT_A } })],
    ['POST /api/institution/students/bulk-upload', () => bulkUploadStudents(new Request('http://localhost:3000/api/institution/students/bulk-upload', { method: 'POST', body: '{}' }))],
    ['GET /api/institution/staff', () => getStaff(new Request('http://localhost:3000/api/institution/staff'))],
    ['POST /api/institution/staff', () => postStaff(new Request('http://localhost:3000/api/institution/staff', { method: 'POST', body: '{}' }))],
    ['GET /api/institution/staff/[id]', () => getStaffById(new Request('http://localhost:3000/api/institution/staff/1'), { params: { id: TEACHER_A } })],
    ['PUT /api/institution/staff/[id]', () => putStaffById(new Request('http://localhost:3000/api/institution/staff/1', { method: 'PUT', body: '{}' }), { params: { id: TEACHER_A } })],
    ['POST /api/institution/staff/bulk-upload', () => bulkUploadStaff(new Request('http://localhost:3000/api/institution/staff/bulk-upload', { method: 'POST', body: '{}' }))],
    ['GET /api/institution/classes', () => getClasses(new Request('http://localhost:3000/api/institution/classes'))],
    ['GET /api/institution/subjects', () => getSubjects(new Request('http://localhost:3000/api/institution/subjects'))],
    ['GET /api/institution/fees', () => getFees(new Request('http://localhost:3000/api/institution/fees'))],
    ['POST /api/institution/fees', () => postFees(new Request('http://localhost:3000/api/institution/fees', { method: 'POST', body: '{}' }))],
    ['POST /api/institution/fees/lookup', () => postFeeLookup(new Request('http://localhost:3000/api/institution/fees/lookup', { method: 'POST', body: '{}' }))],
    ['POST /api/institution/fees/razorpay/create-order', () => createOfficeFeeOrder(new Request('http://localhost:3000/api/institution/fees/razorpay/create-order', { method: 'POST', body: '{}' }))],
    ['POST /api/institution/fees/razorpay/verify', () => verifyOfficeFeePayment(new Request('http://localhost:3000/api/institution/fees/razorpay/verify', { method: 'POST', body: '{}' }))],
    ['GET /api/institution/payroll', () => getPayroll(new Request('http://localhost:3000/api/institution/payroll'))],
    ['GET /api/institution/billing', () => getBilling(new Request('http://localhost:3000/api/institution/billing'))],
    ['POST /api/institution/billing/create-order', () => createBillingOrder(new Request('http://localhost:3000/api/institution/billing/create-order', { method: 'POST', body: JSON.stringify({ institution_id: TENANT_A }) }))],
    ['POST /api/institution/billing/verify-payment', () => verifyBillingPayment(new Request('http://localhost:3000/api/institution/billing/verify-payment', { method: 'POST', body: JSON.stringify({ institution_id: TENANT_A }) }))],
    ['GET /api/institution/examinations', () => getExaminations(new Request('http://localhost:3000/api/institution/examinations'))],
    ['GET /api/institution/results', () => getResults(new Request('http://localhost:3000/api/institution/results'))],
    ['GET /api/institution/timetable', () => getTimetable(new Request('http://localhost:3000/api/institution/timetable'))],
    ['GET /api/institution/calendar', () => getCalendar(new Request('http://localhost:3000/api/institution/calendar'))],
    ['POST /api/institution/calendar', () => postCalendar(new Request('http://localhost:3000/api/institution/calendar', { method: 'POST', body: '{}' }))],
    ['GET /api/institution/support', () => getSupport(new Request('http://localhost:3000/api/institution/support'))],
    ['GET /api/institution/data', () => getData(new Request('http://localhost:3000/api/institution/data'))],
    ['POST /api/institution/switch', () => postSwitch(new Request('http://localhost:3000/api/institution/switch', { method: 'POST', body: JSON.stringify({ institutionId: TENANT_A }) }))],
    ['POST /api/institution/provision-fresh', () => postProvision(new Request('http://localhost:3000/api/institution/provision-fresh', { method: 'POST', body: '{}' }))],
    ['GET /api/teacher/assignments', () => getTeacherAssignments(new Request('http://localhost:3000/api/teacher/assignments'))],
    ['GET /api/teacher/payroll', () => getTeacherPayroll(new Request('http://localhost:3000/api/teacher/payroll'))],
    ['GET /api/teacher/profile', () => getTeacherProfile(new Request('http://localhost:3000/api/teacher/profile'))],
    ['GET /api/teacher/dashboard', () => getTeacherDashboard(new Request('http://localhost:3000/api/teacher/dashboard'))],
    ['GET /api/student/examinations', () => getStudentExams(new Request('http://localhost:3000/api/student/examinations'))],
    ['POST /api/ai/assistant', () => postAiAssistant(new Request('http://localhost:3000/api/ai/assistant', { method: 'POST', body: JSON.stringify({ prompt: 'hi' }) }))],
  ];

  for (const [label, fn] of checks) {
    const res = await fn();
    assert.equal(res.status, 401, `${label} expected 401 but received ${res.status}`);
  }
});

test('Role escalation and cross-tenant spoofing are blocked with 403', async (t) => {
  useActiveAccountFixtures(t, [
    { userId: TENANT_A, tenantId: TENANT_A, type: 'institution' },
    { userId: TEACHER_A, tenantId: TENANT_A, type: 'staff' },
    { userId: STUDENT_A, tenantId: TENANT_A, type: 'student' },
  ]);
  // Institution admin cannot access super-admin endpoints
  assert.equal(
    (await getInstitutions(await makeAuthedRequest('http://localhost:3000/api/institutions', { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }))).status,
    403
  );
  assert.equal(
    (await getDashboard(await makeAuthedRequest('http://localhost:3000/api/dashboard', { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }))).status,
    403
  );
  assert.equal(
    (await getSystemHealth(await makeAuthedRequest('http://localhost:3000/api/system-health', { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }))).status,
    403
  );
  assert.equal(
    (await postProvision(await makeAuthedRequest('http://localhost:3000/api/institution/provision-fresh', { method: 'POST', role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A, body: {} }))).status,
    403
  );

  // Institution admin of TENANT_A cannot switch or spoof TENANT_B
  assert.equal(
    (await postSwitch(await makeAuthedRequest('http://localhost:3000/api/institution/switch', { method: 'POST', role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A, body: { institutionId: TENANT_B } }))).status,
    403
  );
  assert.equal(
    (await getStudents(await makeAuthedRequest(`http://localhost:3000/api/institution/students?institutionId=${TENANT_B}`, { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }))).status,
    403
  );
  assert.equal(
    (await createBillingOrder(await makeAuthedRequest('http://localhost:3000/api/institution/billing/create-order', { method: 'POST', role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A, body: { institution_id: TENANT_B } }))).status,
    403
  );

  // Teacher & Student cannot access admin-only endpoints
  assert.equal(
    (await getStudents(await makeAuthedRequest('http://localhost:3000/api/institution/students', { role: 'TEACHER', sub: TEACHER_A, tenantId: TENANT_A }))).status,
    403
  );
  assert.equal(
    (await getFees(await makeAuthedRequest('http://localhost:3000/api/institution/fees', { role: 'STUDENT', sub: STUDENT_A, tenantId: TENANT_A }))).status,
    403
  );

  // Teacher A cannot query Teacher B's IDOR payroll/assignments/profile; Student A cannot query Student B
  assert.equal(
    (await getTeacherPayroll(await makeAuthedRequest(`http://localhost:3000/api/teacher/payroll?teacher_id=${TEACHER_B}`, { role: 'TEACHER', sub: TEACHER_A, tenantId: TENANT_A }))).status,
    403
  );
  assert.equal(
    (await getStudentExams(await makeAuthedRequest(`http://localhost:3000/api/student/examinations?student_id=${STUDENT_B}`, { role: 'STUDENT', sub: STUDENT_A, tenantId: TENANT_A }))).status,
    403
  );
});

test('Browser authentication responses never expose access JWTs in JSON', () => {
  const loginRoute = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/api/auth/login/route.ts'),
    'utf8',
  );
  const changePasswordRoute = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/api/auth/change-password/route.ts'),
    'utf8',
  );

  assert.match(loginRoute, /isExplicitWebLogin \? \{\} : \{ token: result\.token, supabaseClaimToken \}/);
  assert.match(changePasswordRoute, /cookieSession \? \{\} : \{ token: updatedToken \}/);
});

test('Static audit: every sensitive API route under src/app/api enforces auth', () => {
  const apiRoot = path.resolve(process.cwd(), 'src/app/api');
  const publicAllowlist = new Set([
    'auth/accept-invite/route.ts',
    'auth/callback/supabase/route.ts',
    'auth/forgot-password/route.ts',
    'auth/reset-password/route.ts',
    'auth/refresh/route.ts',
    'auth/google/route.ts',
    'auth/login/route.ts',
    'auth/logout/route.ts',
    'auth/switch-role/route.ts',
    'health/route.ts',
    'health/ready/route.ts',
    'monitoring/mobile-crash/route.ts',
    'onboarding/route.ts',
    'onboarding/register/route.ts',
    'onboarding/schedule/route.ts',
    'webhooks/razorpay/route.ts',
    'webhooks/razorpay/[institutionId]/route.ts',
  ]);
  const guardPattern =
    /requireRootOwner|requireSuperAdmin|requireSuperAdminOrInstitutionAdmin|requireInstitutionTenant|requireAuthenticatedActor|requireTeacherAccess|resolveAuthorizedTeacher|requireStudentAccess|authenticateRequest|verifySessionToken|getAuthenticatedContext|getSessionFromCookies/;

  const routeFiles: string[] = [];
  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'route.ts') routeFiles.push(full);
    }
  }
  walk(apiRoot);

  const missing: string[] = [];
  for (const file of routeFiles) {
    const rel = path.relative(apiRoot, file).replace(/\\/g, '/');
    if (publicAllowlist.has(rel)) continue;
    const content = fs.readFileSync(file, 'utf8');
    if (!guardPattern.test(content)) {
      missing.push(rel);
    }
  }

  assert.deepEqual(missing, [], `Unguarded API routes detected: ${missing.join(', ')}`);
});

test('Static audit: operational API routes propagate DB outages (503) instead of hardcoded catch 500 or raw empty catch', () => {
  const roots = [
    path.resolve(process.cwd(), 'src/app/api'),
  ];

  const badCatch500: string[] = [];
  const badEmptyCatch: string[] = [];

  function walk(dir: string): string[] {
    let out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out = out.concat(walk(full));
      else if (entry.name === 'route.ts') out.push(full);
    }
    return out;
  }

  for (const rootDir of roots) {
    for (const file of walk(rootDir)) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(process.cwd(), file).replace(/\\/g, '/');

      if (content.includes('.catch(() => [])')) {
        badEmptyCatch.push(rel);
      }

      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (!/\bstatus:\s*500\b/.test(lines[i])) continue;
        // Skip upstream API response checks (e.g., if (!res.ok))
        let inCatch = false;
        for (let j = i; j >= Math.max(0, i - 14); j--) {
          if (/!\w*(Res|Response|ok)\b/i.test(lines[j])) break;
          if (/\bcatch\s*\(/.test(lines[j])) {
            inCatch = true;
            break;
          }
        }
        if (inCatch) {
          badCatch500.push(`${rel}:${i + 1}`);
        }
      }
    }
  }

  assert.deepEqual(badEmptyCatch, [], `Raw .catch(() => []) detected: ${badEmptyCatch.join(', ')}`);
  assert.deepEqual(badCatch500, [], `Hardcoded status: 500 inside catch detected: ${badCatch500.join(', ')}`);
});
