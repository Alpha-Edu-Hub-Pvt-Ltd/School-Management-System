import test from 'node:test';
import assert from 'node:assert/strict';

import { createSessionToken } from '@/lib/jwt';
import { buildCanonicalStudyMaterialRefs } from '@/lib/storage/keys';
import { GET as getSupabaseSign } from '@/app/api/storage/supabase-sign/route';
import { GET as getPresign } from '@/app/api/storage/presign/route';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TEACHER_A = '33333333-3333-4333-8333-333333333333';
const TEACHER_B = '44444444-4444-4444-8444-444444444444';
const PARENT_A = '55555555-5555-4555-8555-555555555555';
const ACCOUNTANT_A = '66666666-6666-4666-8666-666666666666';

async function makeAuthedRequest(
  url: string,
  opts: { role: 'PARENT' | 'TEACHER' | 'ACCOUNTANT' | 'ADMIN'; sub: string; tenantId: string; email?: string }
) {
  const token = await createSessionToken(
    {
      sub: opts.sub,
      tenantId: opts.tenantId,
      role: opts.role as any,
      email: opts.email || `${opts.role.toLowerCase()}@test.local`,
      mustChangePassword: false,
    },
    '1h'
  );
  return new Request(url, {
    headers: { cookie: `session_token=${token}` },
  });
}

test('Phase 2C.3: buildCanonicalStudyMaterialRefs generates exact canonical variants without wildcards', () => {
  const refs = buildCanonicalStudyMaterialRefs(`${TENANT_A}/doc.pdf`, 'https://proj.supabase.co');
  assert.ok(refs.includes(`${TENANT_A}/doc.pdf`));
  assert.ok(refs.includes(`study-materials/${TENANT_A}/doc.pdf`));
  assert.ok(refs.includes(`https://proj.supabase.co/storage/v1/object/public/study-materials/${TENANT_A}/doc.pdf`));
  assert.equal(refs.some((r) => r.includes('%') || r.includes('*')), false);
});

test('Phase 2C.3: GET /api/storage/supabase-sign enforces parent-child, teacher ownership, and accountant financial-only RBAC', async (t) => {
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/^SELECT s\.status/i.test(normalized) && /FROM institutional_students/i.test(normalized)) {
        return { rows: [{ status: 'active', inst_status: 'active' }] };
      }
      if (/^SELECT s\.status/i.test(normalized) && /FROM institutional_staff/i.test(normalized)) {
        return { rows: [{ status: 'active', inst_status: 'active' }] };
      }
      if (/^SELECT status FROM institutions/i.test(normalized)) {
        return { rows: [{ status: 'active' }] };
      }

      // Parent-child submission query
      if (/FROM institutional_assignment_submissions sub JOIN institutional_students stu/i.test(normalized)) {
        const email = String(params[2] || '').toLowerCase();
        const objectPath = String(params[4] || '');
        if (email === 'parent-a@test.local' && objectPath === `submissions/${TENANT_A}/child-a-hw.pdf`) {
          return { rows: [{ id: 'sub-child-a' }] };
        }
        return { rows: [] };
      }

      // Teacher submission ownership query
      if (/FROM institutional_assignment_submissions sub JOIN institutional_assignments asg/i.test(normalized)) {
        const teacherId = String(params[1] || '');
        const objectPath = String(params[3] || '');
        if (teacherId === TEACHER_A && objectPath === `submissions/${TENANT_A}/teacher-a-hw.pdf`) {
          return { rows: [{ id: 'sub-ta' }] };
        }
        return { rows: [] };
      }

      // Accountant receipt query
      if (/FROM institutional_fee_receipts/i.test(normalized)) {
        const objectPath = String(params[2] || '');
        if (objectPath === `${TENANT_A}/receipt-101.pdf`) {
          return { rows: [{ id: 'rec-101' }] };
        }
        return { rows: [] };
      }

      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });

  // 1. Parent A: allowed for linked child, denied (403) for unlinked child
  const linkedChildReq = await makeAuthedRequest(
    `http://localhost:3000/api/storage/supabase-sign?ref=${encodeURIComponent(
      `study-materials/submissions/${TENANT_A}/child-a-hw.pdf`
    )}`,
    { role: 'PARENT', sub: PARENT_A, tenantId: TENANT_A, email: 'parent-a@test.local' }
  );
  const linkedChildRes = await getSupabaseSign(linkedChildReq);
  assert.notEqual(linkedChildRes.status, 403, 'Parent must pass authorization for linked child submission');

  const unlinkedChildReq = await makeAuthedRequest(
    `http://localhost:3000/api/storage/supabase-sign?ref=${encodeURIComponent(
      `study-materials/submissions/${TENANT_A}/other-child-hw.pdf`
    )}`,
    { role: 'PARENT', sub: PARENT_A, tenantId: TENANT_A, email: 'parent-a@test.local' }
  );
  const unlinkedChildRes = await getSupabaseSign(unlinkedChildReq);
  assert.equal(unlinkedChildRes.status, 403, 'Parent must be denied for unlinked child submission');

  // 2. Accountant: allowed for financial receipt, denied (403) for homework submission
  const accReceiptReq = await makeAuthedRequest(
    `http://localhost:3000/api/storage/supabase-sign?ref=${encodeURIComponent(
      `study-materials/${TENANT_A}/receipt-101.pdf`
    )}`,
    { role: 'ACCOUNTANT', sub: ACCOUNTANT_A, tenantId: TENANT_A }
  );
  const accReceiptRes = await getSupabaseSign(accReceiptReq);
  assert.notEqual(accReceiptRes.status, 403, 'Accountant must pass authorization for financial receipt');

  const accSubReq = await makeAuthedRequest(
    `http://localhost:3000/api/storage/supabase-sign?ref=${encodeURIComponent(
      `study-materials/submissions/${TENANT_A}/child-a-hw.pdf`
    )}`,
    { role: 'ACCOUNTANT', sub: ACCOUNTANT_A, tenantId: TENANT_A }
  );
  const accSubRes = await getSupabaseSign(accSubReq);
  assert.equal(accSubRes.status, 403, 'Accountant must be denied student homework submissions');

  // 3. Teacher: allowed for own assignment submission, denied (403) for Teacher B's unowned submission
  const taReq = await makeAuthedRequest(
    `http://localhost:3000/api/storage/supabase-sign?ref=${encodeURIComponent(
      `study-materials/submissions/${TENANT_A}/teacher-a-hw.pdf`
    )}`,
    { role: 'TEACHER', sub: TEACHER_A, tenantId: TENANT_A }
  );
  const taRes = await getSupabaseSign(taReq);
  assert.notEqual(taRes.status, 403, 'Teacher A must pass authorization for own assignment submission');

  const tbReq = await makeAuthedRequest(
    `http://localhost:3000/api/storage/supabase-sign?ref=${encodeURIComponent(
      `study-materials/submissions/${TENANT_A}/teacher-a-hw.pdf`
    )}`,
    { role: 'TEACHER', sub: TEACHER_B, tenantId: TENANT_A }
  );
  const tbRes = await getSupabaseSign(tbReq);
  assert.equal(tbRes.status, 403, 'Teacher B must be denied Teacher A unowned assignment submission');
});

test('Phase 2C.3: GET /api/storage/presign enforces accountant, parent-child, and teacher ownership parity', async (t) => {
  const prevEnv = {
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET: process.env.R2_BUCKET,
  };
  process.env.R2_ACCOUNT_ID = 'test-account';
  process.env.R2_ACCESS_KEY_ID = 'test-access-key';
  process.env.R2_SECRET_ACCESS_KEY = 'test-secret-key';
  process.env.R2_BUCKET = 'test-bucket';

  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/^SELECT s\.status/i.test(normalized) && /FROM institutional_students/i.test(normalized)) {
        return { rows: [{ status: 'active', inst_status: 'active' }] };
      }
      if (/^SELECT s\.status/i.test(normalized) && /FROM institutional_staff/i.test(normalized)) {
        return { rows: [{ status: 'active', inst_status: 'active' }] };
      }
      if (/^SELECT status FROM institutions/i.test(normalized)) {
        return { rows: [{ status: 'active' }] };
      }

      // Accountant document check (receipts & staff notices)
      if (/FROM institutional_fee_receipts/i.test(normalized) && !/JOIN institutional_students/i.test(normalized)) {
        const key = String(params[1] || params[2] || '');
        if (key === `institutions/${TENANT_A}/documents/fee-summary.pdf`) {
          return { rows: [{ id: 'rec-doc-1' }] };
        }
        return { rows: [] };
      }

      // Parent-child receipt check
      if (/FROM institutional_fee_receipts r JOIN institutional_students stu/i.test(normalized)) {
        const email = String(params[2] || '').toLowerCase();
        const key = String(params[3] || '');
        if (email === 'parent-a@test.local' && key === `institutions/${TENANT_A}/receipts/child-a/r1.pdf`) {
          return { rows: [{ id: 'r1' }] };
        }
        return { rows: [] };
      }

      // Parent-child assignment submission check
      if (/FROM institutional_assignment_submissions sub JOIN institutional_students stu/i.test(normalized)) {
        const email = String(params[2] || '').toLowerCase();
        const key = String(params[3] || '');
        if (email === 'parent-a@test.local' && key === `institutions/${TENANT_A}/assignments/child-a/hw1.pdf`) {
          return { rows: [{ id: 'sub-1' }] };
        }
        return { rows: [] };
      }

      // Teacher assignment submission ownership check
      if (/FROM institutional_assignment_submissions sub JOIN institutional_assignments asg/i.test(normalized)) {
        const teacherId = String(params[1] || '');
        const key = String(params[2] || '');
        if (teacherId === TEACHER_A && key === `institutions/${TENANT_A}/assignments/child-a/hw1.pdf`) {
          return { rows: [{ id: 'sub-1' }] };
        }
        return { rows: [] };
      }

      return { rows: [] };
    },
  };

  t.after(() => {
    globalThis.__supabaseDbPool = previous;
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  // 1. Accountant: allowed financial document, denied unlinked academic document & other user avatar
  const accAllowedDoc = await makeAuthedRequest(
    `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(`institutions/${TENANT_A}/documents/fee-summary.pdf`)}`,
    { role: 'ACCOUNTANT', sub: ACCOUNTANT_A, tenantId: TENANT_A }
  );
  assert.equal((await getPresign(accAllowedDoc)).status, 200);

  const accDeniedDoc = await makeAuthedRequest(
    `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(`institutions/${TENANT_A}/documents/private-syllabus.pdf`)}`,
    { role: 'ACCOUNTANT', sub: ACCOUNTANT_A, tenantId: TENANT_A }
  );
  assert.equal((await getPresign(accDeniedDoc)).status, 403);

  const accDeniedAvatar = await makeAuthedRequest(
    `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(`institutions/${TENANT_A}/avatars/${TEACHER_A}/pic.png`)}`,
    { role: 'ACCOUNTANT', sub: ACCOUNTANT_A, tenantId: TENANT_A }
  );
  assert.equal((await getPresign(accDeniedAvatar)).status, 403);

  // 2. Parent: allowed linked child receipt & assignment, denied unlinked child
  const parentReceiptOk = await makeAuthedRequest(
    `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(`institutions/${TENANT_A}/receipts/child-a/r1.pdf`)}`,
    { role: 'PARENT', sub: PARENT_A, tenantId: TENANT_A, email: 'parent-a@test.local' }
  );
  assert.equal((await getPresign(parentReceiptOk)).status, 200);

  const parentReceiptDenied = await makeAuthedRequest(
    `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(`institutions/${TENANT_A}/receipts/other-child/r2.pdf`)}`,
    { role: 'PARENT', sub: PARENT_A, tenantId: TENANT_A, email: 'parent-a@test.local' }
  );
  assert.equal((await getPresign(parentReceiptDenied)).status, 403);

  const parentSubOk = await makeAuthedRequest(
    `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(`institutions/${TENANT_A}/assignments/child-a/hw1.pdf`)}`,
    { role: 'PARENT', sub: PARENT_A, tenantId: TENANT_A, email: 'parent-a@test.local' }
  );
  assert.equal((await getPresign(parentSubOk)).status, 200);

  const parentSubDenied = await makeAuthedRequest(
    `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(`institutions/${TENANT_A}/assignments/other-child/hw2.pdf`)}`,
    { role: 'PARENT', sub: PARENT_A, tenantId: TENANT_A, email: 'parent-a@test.local' }
  );
  assert.equal((await getPresign(parentSubDenied)).status, 403);

  // 3. Teacher: allowed own assignment submission, denied Teacher B unowned submission
  const taSubOk = await makeAuthedRequest(
    `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(`institutions/${TENANT_A}/assignments/child-a/hw1.pdf`)}`,
    { role: 'TEACHER', sub: TEACHER_A, tenantId: TENANT_A }
  );
  assert.equal((await getPresign(taSubOk)).status, 200);

  const tbSubDenied = await makeAuthedRequest(
    `http://localhost:3000/api/storage/presign?key=${encodeURIComponent(`institutions/${TENANT_A}/assignments/child-a/hw1.pdf`)}`,
    { role: 'TEACHER', sub: TEACHER_B, tenantId: TENANT_A }
  );
  assert.equal((await getPresign(tbSubDenied)).status, 403);
});
