import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';

import { createSessionToken } from '@/lib/jwt';
import { invalidateCache } from '@/lib/cache';
import { resetMemoryRateLimiter } from '@/lib/rate-limit';
import { Role } from '@/types';
import { POST as bulkUploadStaff } from '@/app/api/institution/staff/bulk-upload/route';
import { POST as previewBulkStaff } from '@/app/api/institution/staff/bulk-upload/preview/route';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const ADMISSIONS_A = 'cccccccc-1111-4111-8111-111111111111';
const TEACHER_A = 'eeeeeeee-1111-4111-8111-111111111111';
const DESIG_A = 'aaaa1111-1111-4111-8111-111111111111';
const DESIG_B = 'bbbb2222-2222-4222-8222-222222222222';
const CLASS_A = 'aaaa3333-1111-4111-8111-111111111111';
const CLASS_B = 'bbbb4444-2222-4222-8222-222222222222';

interface MockStaffRow {
  id: string;
  institution_id: string;
  staff_code: string;
  full_name: string;
  email: string;
  phone: string;
  portal_role: string;
}

function setupStaffMockDb(t: TestContext) {
  const staff: MockStaffRow[] = [
    {
      id: '77777777-1111-4111-8111-111111111101',
      institution_id: TENANT_A,
      staff_code: 'STF-EX-01',
      full_name: 'Existing Staff A',
      email: 'existing.a@school.in',
      phone: '9800000010',
      portal_role: 'TEACHER',
    },
    {
      id: '77777777-2222-4222-8222-222222222202',
      institution_id: TENANT_B,
      staff_code: 'STF-EX-01',
      full_name: 'Existing Staff B',
      email: 'existing.b@school.in',
      phone: '9800000020',
      portal_role: 'TEACHER',
    },
  ];
  const auditLogs: Array<{ action: string; entity: string; details: string }> = [];
  let seq = 1;
  const runtime = globalThis as unknown as {
    __supabaseDbPool?: {
      query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
    };
  };
  const previousPool = runtime.__supabaseDbPool;
  resetMemoryRateLimiter();
  invalidateCache('');

  runtime.__supabaseDbPool = {
    async query(rawSql: string, params: unknown[] = []) {
      const sql = rawSql.replace(/\s+/g, ' ').trim();
      if (/^SELECT status FROM institutions WHERE id(?:::text)? = \$1/i.test(sql)) {
        return { rows: params[0] === TENANT_A ? [{ status: 'active' }] : [] };
      }
      if (/^SELECT s\.status, i\.status AS inst_status FROM institutional_staff/i.test(sql)) {
        const staffId = String(params[0] || '');
        const instId = String(params[1] || '');
        if (instId === TENANT_A && [ADMISSIONS_A, TEACHER_A].includes(staffId)) {
          return { rows: [{ status: 'active', inst_status: 'active' }] };
        }
        return { rows: [] };
      }
      if (/^SELECT id, name, slug, nickname, domain, status FROM institutions WHERE id = \$1/i.test(sql)) {
        return params[0] === TENANT_A
          ? { rows: [{ id: TENANT_A, name: 'Alpha School', slug: 'alpha', nickname: 'alpha', domain: 'alpha.test', status: 'active' }] }
          : { rows: [] };
      }
      if (/^SELECT id, full_name, staff_code, LOWER\(email\) AS email FROM institutional_staff/i.test(sql)) {
        const instId = String(params[0] || '');
        return {
          rows: staff
            .filter((s) => s.institution_id === instId)
            .map((s) => ({
              id: s.id,
              full_name: s.full_name,
              staff_code: s.staff_code,
              email: s.email.toLowerCase(),
            })),
        };
      }
      if (/^SELECT id, TRIM\(name\) AS name, staff_type, department FROM institutional_designations/i.test(sql)) {
        const instId = String(params[0] || '');
        const rows =
          instId === TENANT_A
            ? [
                { id: DESIG_A, name: 'Senior Lecturer', staff_type: 'Teacher', department: 'Physics' },
                { id: DESIG_A.replace('111111111111', '111111111112'), name: 'Accountant', staff_type: 'Non-Teaching', department: 'Accounts' },
              ]
            : [{ id: DESIG_B, name: 'School B Dean', staff_type: 'Teacher', department: 'Botany' }];
        return { rows };
      }
      if (/^SELECT DISTINCT TRIM\(name\) AS name FROM institutional_subjects/i.test(sql)) {
        return { rows: [{ name: 'Physics' }, { name: 'Mathematics' }] };
      }
      if (/^SELECT id, class_grade, section, class_label, room_number, homeroom_teacher_id FROM institutional_classes/i.test(sql)) {
        const instId = String(params[0] || '');
        return {
          rows:
            instId === TENANT_A
              ? [{ id: CLASS_A, class_grade: 'Class 10', section: 'A', class_label: 'Class 10 - A', room_number: '101', homeroom_teacher_id: null }]
              : [{ id: CLASS_B, class_grade: 'Class 8', section: 'B', class_label: 'Class 8 - B', room_number: '201', homeroom_teacher_id: null }],
        };
      }
      if (/^SELECT COALESCE\(MAX/i.test(sql) || /^SELECT staff_code FROM institutional_staff/i.test(sql)) {
        return { rows: staff.map((s) => ({ staff_code: s.staff_code, max_num: 10 })) };
      }
      if (/^INSERT INTO audit_logs/i.test(sql)) {
        auditLogs.push({ action: String(params[2] || ''), entity: String(params[3] || ''), details: String(params[5] || '') });
        return { rows: [] };
      }
      if (/^INSERT INTO institutional_staff/i.test(sql)) {
        const id = `77777777-3333-4333-8333-${String(seq++).padStart(12, '0')}`;
        staff.push({
          id,
          institution_id: String(params[0] || ''),
          staff_code: String(params[1] || ''),
          full_name: String(params[2] || ''),
          email: String(params[3] || ''),
          phone: String(params[4] || ''),
          portal_role: String(params[7] || 'TEACHER'),
        });
        return { rows: [{ id }] };
      }
      return { rows: [] };
    },
  };

  t.after(() => {
    runtime.__supabaseDbPool = previousPool;
    resetMemoryRateLimiter();
    invalidateCache('');
  });

  return { staff, auditLogs };
}

async function authedStaffPreviewPost(
  opts: { role: (typeof Role)[keyof typeof Role]; sub: string; tenantId: string | null; body: unknown; headers?: Record<string, string> }
): Promise<Request> {
  const token = await createSessionToken(
    { sub: opts.sub, tenantId: opts.tenantId, role: opts.role, email: `${opts.role.toLowerCase()}@alpha.test`, mustChangePassword: false },
    '1h'
  );
  return new Request('http://localhost:3000/api/institution/staff/bulk-upload/preview', {
    method: 'POST',
    headers: { cookie: `session_token=${token}`, authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(opts.headers || {}) },
    body: JSON.stringify(opts.body),
  });
}

async function authedStaffPost(
  opts: { role: (typeof Role)[keyof typeof Role]; sub: string; tenantId: string | null; body: unknown; headers?: Record<string, string> }
): Promise<Request> {
  const token = await createSessionToken(
    { sub: opts.sub, tenantId: opts.tenantId, role: opts.role, email: `${opts.role.toLowerCase()}@alpha.test`, mustChangePassword: false },
    '1h'
  );
  return new Request('http://localhost:3000/api/institution/staff/bulk-upload', {
    method: 'POST',
    headers: { cookie: `session_token=${token}`, authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(opts.headers || {}) },
    body: JSON.stringify(opts.body),
  });
}

test('Staff bulk upload enforces 401/403 RBAC, cross-tenant isolation, and strict Zod boundaries', async (t) => {
  setupStaffMockDb(t);

  const anonRes = await bulkUploadStaff(
    new Request('http://localhost:3000/api/institution/staff/bulk-upload', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ staffMembers: [{ full_name: 'A' }] }),
    })
  );
  assert.equal(anonRes.status, 401);

  for (const forbidden of [
    { role: Role.ADMISSIONS, sub: ADMISSIONS_A },
    { role: Role.TEACHER, sub: TEACHER_A },
  ]) {
    const res = await bulkUploadStaff(
      await authedStaffPost({ role: forbidden.role, sub: forbidden.sub, tenantId: TENANT_A, body: { staffMembers: [{}] } })
    );
    assert.equal(res.status, 403);
  }

  const spoofRes = await bulkUploadStaff(
    await authedStaffPost({
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      headers: { 'x-institution-id': TENANT_B },
      body: { staffMembers: [{ full_name: 'X', email: 'x@alpha.test', phone: '9876543210' }] },
    })
  );
  assert.equal(spoofRes.status, 403);
});

test('Staff bulk upload rejects negative/non-numeric salary at Zod boundary (400) and skips row-level invalid email/phone/duplicates without raw SQL leaks', async (t) => {
  const { staff } = setupStaffMockDb(t);

  const zodRejectRes = await bulkUploadStaff(
    await authedStaffPost({
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      body: {
        staffMembers: [
          { full_name: 'Negative Salary', email: 'good2@school.in', phone: '9876543211', monthly_salary: -100 },
        ],
      },
    })
  );
  assert.equal(zodRejectRes.status, 400);

  const res = await bulkUploadStaff(
    await authedStaffPost({
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      body: {
        staffMembers: [
          { full_name: 'Invalid Email', email: 'bad-email', phone: '9876543210' },
          { full_name: 'Invalid Phone', email: 'good1@school.in', phone: 'abc' },
          { full_name: 'Dup Code', email: 'good3@school.in', phone: '9876543212', staff_code: 'STF-EX-01' },
          { full_name: 'Dup Email', email: 'existing.a@school.in', phone: '9876543213', staff_code: 'STF-NEW-1' },
          { full_name: 'Valid Accountant', email: 'accounts.new@school.in', phone: '9876543214', designation: 'Accountant', staff_type: 'Non-Teaching', monthly_salary: 45000, staff_code: 'STF-NEW-2' },
        ],
      },
    })
  );

  assert.equal(res.status, 200);
  const json = (await res.json()) as { success: boolean; insertedCount: number; errors?: string[] };
  assert.equal(json.success, true);
  assert.equal(json.insertedCount, 1);
  assert.equal(json.errors?.length, 4);
  assert.equal(json.errors?.some((e) => /duplicate key value|institutional_staff_inst_code_key/i.test(e)), false);

  const inserted = staff.find((s) => s.staff_code === 'STF-NEW-2');
  assert.ok(inserted);
  assert.equal(inserted.institution_id, TENANT_A);
  assert.equal(inserted.portal_role, 'FINANCE');
});

test('Staff smart importer preview enforces 401/403 RBAC, tenant isolation, and catalog resolution', async (t) => {
  setupStaffMockDb(t);

  const anonRes = await previewBulkStaff(
    new Request('http://localhost:3000/api/institution/staff/bulk-upload/preview', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rows: [{ rowNumber: 2, email: 'a@school.in' }] }),
    })
  );
  assert.equal(anonRes.status, 401);

  for (const forbidden of [
    { role: Role.ADMISSIONS, sub: ADMISSIONS_A },
    { role: Role.TEACHER, sub: TEACHER_A },
  ]) {
    const res = await previewBulkStaff(
      await authedStaffPreviewPost({
        role: forbidden.role,
        sub: forbidden.sub,
        tenantId: TENANT_A,
        body: { rows: [{ rowNumber: 2, email: 'a@school.in' }] },
      })
    );
    assert.equal(res.status, 403);
  }

  const spoofRes = await previewBulkStaff(
    await authedStaffPreviewPost({
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      headers: { 'x-institution-id': TENANT_B },
      body: { rows: [{ rowNumber: 2, email: 'a@school.in' }] },
    })
  );
  assert.equal(spoofRes.status, 403);

  const strictRes = await previewBulkStaff(
    await authedStaffPreviewPost({
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      body: { rows: [{ rowNumber: 2, email: 'a@school.in' }], institutionId: TENANT_B },
    })
  );
  assert.equal(strictRes.status, 400);

  const validPreview = await previewBulkStaff(
    await authedStaffPreviewPost({
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      body: {
        rows: [
          { rowNumber: 2, staff_code: 'STF-EX-01', email: 'fresh1@school.in', designation: 'Senior Lecturer', department: 'Physics' },
          { rowNumber: 3, staff_code: 'STF-NEW-9', email: 'existing.a@school.in', designation: 'School B Dean', department: 'Accounts' },
          { rowNumber: 4, staff_code: 'STF-NEW-10', email: 'existing.b@school.in', designation: 'Accountant', staff_type: 'Non-Teaching' },
        ],
      },
    })
  );
  assert.equal(validPreview.status, 200);
  const previewJson = (await validPreview.json()) as {
    success: boolean;
    hasDesignationCatalog: boolean;
    resolutions: Array<{
      duplicateInDbCode: boolean;
      duplicateInDbEmail: boolean;
      designationInCatalog: boolean;
      matchedDesignation: string | null;
      resolvedPortalRole: string;
    }>;
  };
  assert.equal(previewJson.hasDesignationCatalog, true);
  assert.equal(previewJson.resolutions[0].duplicateInDbCode, true);
  assert.equal(previewJson.resolutions[0].designationInCatalog, true);
  assert.equal(previewJson.resolutions[1].duplicateInDbEmail, true);
  // Tenant B designation is NOT treated as Tenant A's catalog designation
  assert.equal(previewJson.resolutions[1].designationInCatalog, false);
  // Tenant B existing email does NOT flag false duplicate in Tenant A
  assert.equal(previewJson.resolutions[2].duplicateInDbEmail, false);
  assert.equal(previewJson.resolutions[2].resolvedPortalRole, 'FINANCE');
});

test('Staff bulk upload all-or-nothing mode (onDuplicate=error) prevents partial commits & writes audit log on success', async (t) => {
  const { staff, auditLogs } = setupStaffMockDb(t);
  const initialCount = staff.length;

  // Row 1 is valid, Row 2 has cross-tenant homeroom_class_id -> 0 rows committed!
  const abortRes = await bulkUploadStaff(
    await authedStaffPost({
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      body: {
        onDuplicate: 'error',
        sourceFormat: 'smart_importer',
        staffMembers: [
          { full_name: 'Atomic Good', email: 'atomic.good@school.in', phone: '9876543210' },
          { full_name: 'Atomic Foreign Homeroom', email: 'atomic.bad@school.in', phone: '9876543211', homeroom_class_id: CLASS_B },
        ],
      },
    })
  );
  assert.equal(abortRes.status, 400);
  assert.equal(staff.length, initialCount);

  // Also reject foreign designation_id with 0 partial inserts
  const foreignDesigRes = await bulkUploadStaff(
    await authedStaffPost({
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      body: {
        onDuplicate: 'error',
        staffMembers: [
          { full_name: 'Atomic Foreign Desig', email: 'atomic.desig@school.in', phone: '9876543212', designation_id: DESIG_B },
        ],
      },
    })
  );
  assert.equal(foreignDesigRes.status, 400);
  assert.equal(staff.length, initialCount);

  // Valid smart import batch commits cleanly and records audit log
  const commitRes = await bulkUploadStaff(
    await authedStaffPost({
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      body: {
        onDuplicate: 'error',
        sourceFormat: 'smart_importer',
        staffMembers: [
          {
            full_name: 'Atomic Committed Teacher',
            email: 'atomic.ok@school.in',
            phone: '9876543219',
            designation: 'Senior Lecturer',
            department: 'Physics',
            date_joined: '2026-06-01',
            dob: '1988-03-14',
            qualification: 'M.Sc Physics',
            address: '12 MG Road',
          },
        ],
      },
    })
  );
  assert.equal(commitRes.status, 200);
  const commitJson = (await commitRes.json()) as { success: boolean; insertedCount: number };
  assert.equal(commitJson.success, true);
  assert.equal(commitJson.insertedCount, 1);
  assert.equal(staff.length, initialCount + 1);
  assert.equal(auditLogs.some((a) => a.action === 'BULK_IMPORT_STAFF'), true);
});
