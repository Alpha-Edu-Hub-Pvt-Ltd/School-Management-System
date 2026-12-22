import test from 'node:test';
import assert from 'node:assert/strict';

import { createSessionToken } from '@/lib/jwt';
import { extractSupabaseStudyMaterialPath } from '@/lib/storage/keys';
import { GET as getSupabaseSign } from '@/app/api/storage/supabase-sign/route';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const STUDENT_A = '55555555-5555-4555-8555-555555555555';
const TEACHER_A = '33333333-3333-4333-8333-333333333333';

async function makeAuthedRequest(
  url: string,
  opts: { role: 'STUDENT' | 'TEACHER' | 'ADMIN'; sub: string; tenantId: string }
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
    headers: { cookie: `session_token=${token}` },
  });
}

test('Phase 2C.2: extractSupabaseStudyMaterialPath normalizes legacy public URLs and blocks traversal', () => {
  assert.equal(
    extractSupabaseStudyMaterialPath(
      `https://proj.supabase.co/storage/v1/object/public/study-materials/${TENANT_A}/123-notes.pdf`
    ),
    `${TENANT_A}/123-notes.pdf`
  );
  assert.equal(
    extractSupabaseStudyMaterialPath(`study-materials/submissions/${TENANT_A}/hw.pdf`),
    `submissions/${TENANT_A}/hw.pdf`
  );
  assert.equal(
    extractSupabaseStudyMaterialPath(`study-materials/${TENANT_A}/../${TENANT_B}/secret.pdf`),
    null
  );
  assert.equal(extractSupabaseStudyMaterialPath('https://evil.example/file.pdf'), null);
});

test('Phase 2C.2: GET /api/storage/supabase-sign enforces tenant isolation and student submission ownership', async (t) => {
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/^SELECT s\.status/i.test(normalized) && /FROM institutional_students/i.test(normalized)) {
        return { rows: params[0] === STUDENT_A ? [{ status: 'active', inst_status: 'active' }] : [] };
      }
      if (/^SELECT s\.status/i.test(normalized) && /FROM institutional_staff/i.test(normalized)) {
        return { rows: params[0] === TEACHER_A ? [{ status: 'active', inst_status: 'active' }] : [] };
      }
      if (/FROM institutional_assignment_submissions/i.test(normalized)) {
        return {
          rows: params[3] === `submissions/${TENANT_A}/own-hw.pdf` ? [{ id: 'sub-own' }] : [],
        };
      }
      if (/FROM institutional_study_materials/i.test(normalized)) {
        return {
          rows: params[2] === `${TENANT_A}/syllabus.pdf` ? [{ id: 'mat-1' }] : [],
        };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });

  // 1. Unauthenticated caller -> 401
  const anonRes = await getSupabaseSign(
    new Request(`http://localhost:3000/api/storage/supabase-sign?ref=study-materials/${TENANT_A}/syllabus.pdf`)
  );
  assert.equal(anonRes.status, 401);

  // 2. Cross-tenant embedded UUID -> 403
  const crossTenantReq = await makeAuthedRequest(
    `http://localhost:3000/api/storage/supabase-sign?ref=${encodeURIComponent(
      `https://proj.supabase.co/storage/v1/object/public/study-materials/${TENANT_B}/syllabus.pdf`
    )}`,
    { role: 'TEACHER', sub: TEACHER_A, tenantId: TENANT_A }
  );
  const crossTenantRes = await getSupabaseSign(crossTenantReq);
  assert.equal(crossTenantRes.status, 403);

  // 3. Student A requesting Student B's legacy submission -> 403
  const otherSubReq = await makeAuthedRequest(
    `http://localhost:3000/api/storage/supabase-sign?ref=${encodeURIComponent(
      `https://proj.supabase.co/storage/v1/object/public/study-materials/submissions/${TENANT_A}/other-hw.pdf`
    )}`,
    { role: 'STUDENT', sub: STUDENT_A, tenantId: TENANT_A }
  );
  const otherSubRes = await getSupabaseSign(otherSubReq);
  assert.equal(otherSubRes.status, 403);

  // 4. Student A requesting their own legacy submission passes authorization (returns 503 only because supabaseAdmin env is unset in unit test)
  const ownSubReq = await makeAuthedRequest(
    `http://localhost:3000/api/storage/supabase-sign?ref=${encodeURIComponent(
      `https://proj.supabase.co/storage/v1/object/public/study-materials/submissions/${TENANT_A}/own-hw.pdf`
    )}`,
    { role: 'STUDENT', sub: STUDENT_A, tenantId: TENANT_A }
  );
  const ownSubRes = await getSupabaseSign(ownSubReq);
  assert.notEqual(ownSubRes.status, 403, 'Authorized student submission must pass ownership check');

  // 5. Teacher A requesting tenant material passes authorization
  const teacherReq = await makeAuthedRequest(
    `http://localhost:3000/api/storage/supabase-sign?ref=${encodeURIComponent(
      `study-materials/${TENANT_A}/syllabus.pdf`
    )}`,
    { role: 'TEACHER', sub: TEACHER_A, tenantId: TENANT_A }
  );
  const teacherRes = await getSupabaseSign(teacherReq);
  assert.notEqual(teacherRes.status, 403, 'Authorized teacher must pass tenant check');
});
