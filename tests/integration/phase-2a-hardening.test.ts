import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { useActiveAccountFixtures } from '../helpers/account-fixtures';
import { createSessionToken } from '@/lib/jwt';
import { AuthService } from '@/services/auth.service';
import { POST as postTeacherDashboard } from '@/app/api/teacher/dashboard/route';
import { POST as postInstitutionClasses } from '@/app/api/institution/classes/route';
import { GET as getPresign } from '@/app/api/storage/presign/route';
import { isTenantKey, isTenantFolderKey } from '@/lib/storage/keys';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const TEACHER_A = '33333333-3333-4333-8333-333333333333';
const TEACHER_B = '44444444-4444-4444-8444-444444444444';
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

test('C1: POST /api/teacher/dashboard broadcast_announcement rejects cross-tenant institution_id with 403 and allows own tenant', async (t) => {
  const insertedNotices: any[] = [];
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/^SELECT s\.status/i.test(normalized) && /FROM institutional_staff/i.test(normalized)) {
        return { rows: params[0] === TEACHER_A && params[1] === TENANT_A ? [{ status: 'active', inst_status: 'active' }] : [] };
      }
      if (/^INSERT INTO institutional_notices/i.test(normalized)) {
        insertedNotices.push(params);
        return { rows: [] };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });

  // Unauthorized cross-tenant override
  const badReq = await makeAuthedRequest('http://localhost:3000/api/teacher/dashboard', {
    method: 'POST',
    role: 'TEACHER',
    sub: TEACHER_A,
    tenantId: TENANT_A,
    body: {
      action: 'broadcast_announcement',
      staff_id: TEACHER_A,
      payload: {
        title: 'Spoofed Notice',
        content: 'Injected into Tenant B',
        target_class: 'All',
        institution_id: TENANT_B,
      },
    },
  });

  const badRes = await postTeacherDashboard(badReq);
  assert.equal(badRes.status, 403, 'Cross-tenant broadcast_announcement must be rejected with 403');
  assert.equal(insertedNotices.length, 0, 'No notice should be inserted on cross-tenant attempt');

  // Legitimate own-tenant announcement
  const goodReq = await makeAuthedRequest('http://localhost:3000/api/teacher/dashboard', {
    method: 'POST',
    role: 'TEACHER',
    sub: TEACHER_A,
    tenantId: TENANT_A,
    body: {
      action: 'broadcast_announcement',
      staff_id: TEACHER_A,
      payload: {
        title: 'Legit Notice',
        content: 'Homework due tomorrow',
        target_class: 'Class 5A',
      },
    },
  });

  const goodRes = await postTeacherDashboard(goodReq);
  assert.equal(goodRes.status, 200);
  assert.equal(insertedNotices.length, 1);
  assert.equal(insertedNotices[0][0], TENANT_A, 'Notice must be scoped to verified actor tenantId');
});

test('C2: AuthService.generateSecureTemporaryPassword never returns static fallback and generates unique passwords', () => {
  const p1 = AuthService.generateSecureTemporaryPassword();
  const p2 = AuthService.generateSecureTemporaryPassword();

  assert.notEqual(p1, 'alphaeduhub@12');
  assert.notEqual(p2, 'alphaeduhub@12');
  assert.ok(p1.length >= 12, 'Temporary password must be at least 12 characters');
  assert.notEqual(p1, p2, 'Consecutive temporary passwords must be unique');
});

test('C2: AuthService does not perform plaintext === comparison on temporaryPassword', () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), 'src/services/auth.service.ts'),
    'utf8'
  );
  assert.equal(
    /\bcandidate\.temporaryPassword\b/.test(source),
    false,
    'login() must not compare plaintext candidate.temporaryPassword'
  );
  assert.equal(
    /\baccount\.temporaryPassword\b/.test(source),
    false,
    'changePassword() must not compare plaintext account.temporaryPassword'
  );
  assert.equal(
    source.includes("'alphaeduhub@12'"),
    false,
    'Static password alphaeduhub@12 must be completely removed'
  );
});

test('H1: POST /api/institution/classes batch_enroll_direct rejects cross-tenant student without partial mutations', async (t) => {
  const mutations: string[] = [];
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/^SELECT status FROM institutions/i.test(normalized)) {
        return { rows: params[0] === TENANT_A ? [{ status: 'active' }] : [] };
      }
      if (/FROM institutions WHERE id = \$1/i.test(normalized)) {
        return { rows: params[0] === TENANT_A ? [{ id: TENANT_A, name: 'School A', slug: 'school-a', domain: 'a.local', status: 'active' }] : [] };
      }
      if (/FROM institutional_classes WHERE id = \$1 AND institution_id = \$2/i.test(normalized)) {
        return { rows: params[0] === CLASS_A && params[1] === TENANT_A ? [{ id: CLASS_A, class_grade: 'Class 5', section: 'A', max_capacity: 40, academic_year: '2026-27' }] : [] };
      }
      if (/FROM institutional_fee_structures/i.test(normalized)) {
        return { rows: [] };
      }
      if (/FROM institutional_students/i.test(normalized)) {
        // Only STUDENT_A belongs to TENANT_A; STUDENT_B belongs to TENANT_B
        const stuId = params[0];
        const instId = params[1];
        if (stuId === STUDENT_A && (!instId || instId === TENANT_A)) {
          return { rows: [{ id: STUDENT_A, fee_amount_paid: 0, fee_amount_due: 0 }] };
        }
        if (stuId === STUDENT_B && !instId) {
          // Simulates vulnerable unscoped query returning Tenant B's student!
          return { rows: [{ id: STUDENT_B, fee_amount_paid: 0, fee_amount_due: 0 }] };
        }
        return { rows: [] };
      }
      if (/^(UPDATE|INSERT)/i.test(normalized)) {
        mutations.push(normalized);
        return { rows: [] };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });

  // Attempt batch containing legitimate STUDENT_A + cross-tenant STUDENT_B
  const badReq = await makeAuthedRequest('http://localhost:3000/api/institution/classes', {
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

  const badRes = await postInstitutionClasses(badReq);
  assert.ok(
    badRes.status === 403 || badRes.status === 404,
    `Cross-tenant student enrollment must be rejected (got ${badRes.status})`
  );
  assert.equal(mutations.length, 0, 'Zero partial mutations allowed when batch includes cross-tenant student');

  // Legitimate enrollment of STUDENT_A
  const goodReq = await makeAuthedRequest('http://localhost:3000/api/institution/classes', {
    method: 'POST',
    role: 'ADMIN',
    sub: TENANT_A,
    tenantId: TENANT_A,
    body: {
      action: 'batch_enroll_direct',
      class_id: CLASS_A,
      students: [{ student_id: STUDENT_A, roll_number: '1' }],
    },
  });
  const goodRes = await postInstitutionClasses(goodReq);
  assert.equal(goodRes.status, 200);
});

test('H2: POST /api/teacher/dashboard apply_leave rejects cross-tenant staff_id and scopes by institution_id', async (t) => {
  const staffUpdates: any[] = [];
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/^SELECT status FROM institutions/i.test(normalized)) {
        return { rows: params[0] === TENANT_A ? [{ status: 'active' }] : [] };
      }
      if (/SELECT leave_details FROM institutional_staff/i.test(normalized)) {
        const staffId = params[0];
        const instId = params[1];
        if (staffId === TEACHER_A && (!instId || instId === TENANT_A)) {
          return { rows: [{ leave_details: { casual_leave_balance: 5, recent_applications: [] } }] };
        }
        if (staffId === TEACHER_B && !instId) {
          // Simulates vulnerable unscoped query returning Tenant B's teacher!
          return { rows: [{ leave_details: { casual_leave_balance: 5, recent_applications: [] } }] };
        }
        return { rows: [] };
      }
      if (/UPDATE institutional_staff SET leave_details/i.test(normalized)) {
        staffUpdates.push({ sql: normalized, params });
        return { rows: [] };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });

  const badReq = await makeAuthedRequest('http://localhost:3000/api/teacher/dashboard', {
    method: 'POST',
    role: 'ADMIN',
    sub: TENANT_A,
    tenantId: TENANT_A,
    body: {
      action: 'apply_leave',
      staff_id: TEACHER_B,
      payload: {
        leave_type: 'Casual Leave',
        days_count: 1,
        start_date: '2026-12-25',
        reason: 'Cross-tenant test',
      },
    },
  });

  const badRes = await postTeacherDashboard(badReq);
  assert.ok(
    badRes.status === 403 || badRes.status === 404,
    `Cross-tenant apply_leave must be rejected (got ${badRes.status})`
  );
  assert.equal(staffUpdates.length, 0, 'No staff leave record should be mutated cross-tenant');

  const goodReq = await makeAuthedRequest('http://localhost:3000/api/teacher/dashboard', {
    method: 'POST',
    role: 'ADMIN',
    sub: TENANT_A,
    tenantId: TENANT_A,
    body: {
      action: 'apply_leave',
      staff_id: TEACHER_A,
      payload: {
        leave_type: 'Casual Leave',
        days_count: 1,
        start_date: '2026-12-25',
        reason: 'Family event',
      },
    },
  });

  const goodRes = await postTeacherDashboard(goodReq);
  assert.equal(goodRes.status, 200);
  assert.equal(staffUpdates.length, 1);
  assert.match(staffUpdates[0].sql, /AND institution_id = \$3/i);
});

test('H3: GET /api/storage/presign blocks path traversal and unauthorized student folder downloads while preserving legitimate access', async (t) => {
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/^SELECT s\.status/i.test(normalized) && /FROM institutional_students/i.test(normalized)) {
        return { rows: params[0] === STUDENT_A && params[1] === TENANT_A ? [{ status: 'active', inst_status: 'active' }] : [] };
      }
      if (/^SELECT status FROM institutions/i.test(normalized)) {
        return { rows: params[0] === TENANT_A ? [{ status: 'active' }] : [] };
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
    // 1. Path traversal attempt using Tenant A prefix
    const traversalReq = await makeAuthedRequest(
      `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(
        `institutions/${TENANT_A}/assignments/../../${TENANT_B}/receipts/secret.pdf`
      )}`,
      { role: 'STUDENT', sub: STUDENT_A, tenantId: TENANT_A }
    );
    const traversalRes = await getPresign(traversalReq);
    assert.ok(
      traversalRes.status === 400 || traversalRes.status === 403,
      `Traversal key must be rejected (got ${traversalRes.status})`
    );

    // 2. Student attempting to download receipts/ or reports/ in their own tenant
    const receiptReq = await makeAuthedRequest(
      `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(
        `institutions/${TENANT_A}/receipts/123-other-student.pdf`
      )}`,
      { role: 'STUDENT', sub: STUDENT_A, tenantId: TENANT_A }
    );
    const receiptRes = await getPresign(receiptReq);
    assert.equal(receiptRes.status, 403, 'Student must not download arbitrary tenant receipts');

    const reportReq = await makeAuthedRequest(
      `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(
        `institutions/${TENANT_A}/reports/123-roster.csv`
      )}`,
      { role: 'STUDENT', sub: STUDENT_A, tenantId: TENANT_A }
    );
    const reportRes = await getPresign(reportReq);
    assert.equal(reportRes.status, 403, 'Student must not download tenant reports');

    // 3. Legitimate student download of their own assignment file
    const legitAssignmentReq = await makeAuthedRequest(
      `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(
        `institutions/${TENANT_A}/assignments/${STUDENT_A}/123-homework.pdf`
      )}`,
      { role: 'STUDENT', sub: STUDENT_A, tenantId: TENANT_A }
    );
    const legitAssignmentRes = await getPresign(legitAssignmentReq);
    assert.equal(legitAssignmentRes.status, 200, 'Student must be able to download own assignment files');

    // 4. Legitimate admin download of receipts/
    const staffReceiptReq = await makeAuthedRequest(
      `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(
        `institutions/${TENANT_A}/receipts/123-fee.pdf`
      )}`,
      { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }
    );
    const staffReceiptRes = await getPresign(staffReceiptReq);
    assert.equal(staffReceiptRes.status, 200, 'Institution admin must be able to download receipts');

    assert.equal(isTenantKey(`institutions/${TENANT_A}/documents/a.pdf`, TENANT_A), true);
    assert.equal(isTenantFolderKey(`institutions/${TENANT_A}/documents/a.pdf`, TENANT_A, 'documents'), true);
  } finally {
    process.env.R2_ACCOUNT_ID = prevEnv.R2_ACCOUNT_ID;
    process.env.R2_ACCESS_KEY_ID = prevEnv.R2_ACCESS_KEY_ID;
    process.env.R2_SECRET_ACCESS_KEY = prevEnv.R2_SECRET_ACCESS_KEY;
    process.env.R2_BUCKET_NAME = prevEnv.R2_BUCKET_NAME;
  }
});
