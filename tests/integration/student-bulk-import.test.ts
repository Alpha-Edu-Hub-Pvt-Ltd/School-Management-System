import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';

import { createSessionToken } from '@/lib/jwt';
import { invalidateCache } from '@/lib/cache';
import { resetMemoryRateLimiter } from '@/lib/rate-limit';
import { Role } from '@/types';
import { POST as previewBulkStudents } from '@/app/api/institution/students/bulk-upload/preview/route';
import { POST as commitBulkStudents } from '@/app/api/institution/students/bulk-upload/route';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const CLASS_A_10A = 'aaaaaaaa-1111-4111-8111-111111111111';
const CLASS_B_10A = 'bbbbbbbb-2222-4222-8222-222222222222';
const ADMISSIONS_STAFF_A = 'cccccccc-1111-4111-8111-111111111111';
const FINANCE_STAFF_A = 'dddddddd-1111-4111-8111-111111111111';
const TEACHER_STAFF_A = 'eeeeeeee-1111-4111-8111-111111111111';

interface MockClassRow {
  id: string;
  institution_id: string;
  class_grade: string;
  section: string;
  class_label: string;
  is_active: boolean;
}

interface MockStudentRow {
  id: string;
  institution_id: string;
  student_code: string;
  full_name: string;
  student_email: string;
  class_id: string | null;
  class_grade: string;
  section: string;
  dob: string | null;
  parent_name: string;
  parent_phone: string;
  fee_status: string;
  fee_amount_due: number;
  deleted_at: string | null;
}

function setupImportMockDb(t: TestContext) {
  const classes: MockClassRow[] = [
    {
      id: CLASS_A_10A,
      institution_id: TENANT_A,
      class_grade: 'Class 10',
      section: 'A',
      class_label: 'Class 10 - A',
      is_active: true,
    },
    {
      id: CLASS_B_10A,
      institution_id: TENANT_B,
      class_grade: 'Class 10',
      section: 'A',
      class_label: 'Class 10 - A',
      is_active: true,
    },
  ];

  const students: MockStudentRow[] = [
    {
      id: '55555555-5555-4555-8555-555555555501',
      institution_id: TENANT_A,
      student_code: '26101',
      full_name: 'Existing Tenant A Student',
      student_email: 'existing.a@school.in',
      class_id: CLASS_A_10A,
      class_grade: 'Class 10',
      section: 'A',
      dob: '2011-01-10',
      parent_name: 'Meena Devi',
      parent_phone: '9800000001',
      fee_status: 'due',
      fee_amount_due: 25000,
      deleted_at: null,
    },
    {
      id: '55555555-5555-4555-8555-555555555502',
      institution_id: TENANT_B,
      student_code: '26999',
      full_name: 'Other School Student',
      student_email: 'other.b@school.in',
      class_id: CLASS_B_10A,
      class_grade: 'Class 10',
      section: 'A',
      dob: '2011-02-12',
      parent_name: 'Suresh B',
      parent_phone: '9800000002',
      fee_status: 'paid',
      fee_amount_due: 0,
      deleted_at: null,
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

      // canUseAccount() status lookup
      if (/^SELECT status FROM institutions WHERE id(?:::text)? = \$1/i.test(sql)) {
        const instId = String(params[0] || '');
        if (instId === TENANT_A || instId === TENANT_B) {
          return { rows: [{ status: 'active' }] };
        }
        return { rows: [] };
      }

      if (/^SELECT s\.status, i\.status AS inst_status FROM institutional_staff/i.test(sql)) {
        const staffId = String(params[0] || '');
        const instId = String(params[1] || '');
        if (
          instId === TENANT_A &&
          [ADMISSIONS_STAFF_A, FINANCE_STAFF_A, TEACHER_STAFF_A].includes(staffId)
        ) {
          return { rows: [{ status: 'active', inst_status: 'active' }] };
        }
        return { rows: [] };
      }

      // resolveTenant()
      if (/^SELECT id, name, slug, nickname, domain, status FROM institutions WHERE id = \$1/i.test(sql)) {
        const instId = String(params[0] || '');
        if (instId === TENANT_A) {
          return {
            rows: [
              {
                id: TENANT_A,
                name: 'Alpha High School',
                slug: 'alpha',
                nickname: 'alpha',
                domain: 'alpha.schoolerp.in',
                status: 'active',
              },
            ],
          };
        }
        return { rows: [] };
      }

      // Class list lookup scoped by institution_id
      if (/^SELECT id, class_grade, section, class_label FROM institutional_classes/i.test(sql)) {
        const instId = String(params[0] || '');
        return {
          rows: classes.filter((c) => c.institution_id === instId && c.is_active),
        };
      }

      // Active student identity lookup for duplicate check
      if (
        /^SELECT id, full_name, student_code, student_email FROM institutional_students/i.test(
          sql
        )
      ) {
        const instId = String(params[0] || '');
        return {
          rows: students.filter((s) => s.institution_id === instId && s.deleted_at === null),
        };
      }

      // Class fee lookup
      if (/^SELECT total_annual_fee FROM institutional_fee_structures/i.test(sql)) {
        const instId = String(params[0] || '');
        if (instId === TENANT_A) {
          return { rows: [{ total_annual_fee: 32000 }] };
        }
        return { rows: [] };
      }

      // Student code sequence count query
      if (/^SELECT COUNT\(\*\)::int AS cnt,/i.test(sql)) {
        const instId = String(params[0] || '');
        const matching = students.filter((s) => s.institution_id === instId);
        return {
          rows: [{ cnt: matching.length, max_num: 105 }],
        };
      }

      // INSERT INTO institutional_students
      if (/^INSERT INTO institutional_students/i.test(sql)) {
        const instId = String(params[0] || '');
        const newId = `55555555-5555-4555-8555-5555555566${String(seq++).padStart(2, '0')}`;
        students.push({
          id: newId,
          institution_id: instId,
          student_code: String(params[1] || ''),
          full_name: String(params[2] || ''),
          student_email: String(params[3] || ''),
          class_id: (params[4] as string | null) ?? null,
          class_grade: String(params[5] || ''),
          section: String(params[6] || ''),
          dob: (params[8] as string | null) ?? null,
          parent_name: String(params[11] || ''),
          parent_phone: String(params[12] || ''),
          fee_status: String(params[16] || 'unpaid'),
          fee_amount_due: Number(params[17] || 0),
          deleted_at: null,
        });
        return { rows: [{ id: newId }] };
      }

      // Update account_access after email attempt
      if (/^UPDATE institutional_students SET account_access = \$1/i.test(sql)) {
        return { rows: [] };
      }

      // Update institution student_count
      if (/^UPDATE institutions SET student_count/i.test(sql)) {
        return { rows: [] };
      }

      // Audit logs insert
      if (/^INSERT INTO audit_logs/i.test(sql)) {
        auditLogs.push({
          action: String(params[2] || ''),
          entity: String(params[3] || ''),
          details: String(params[5] || ''),
        });
        return { rows: [] };
      }

      return { rows: [] };
    },
  };

  t.after(() => {
    runtime.__supabaseDbPool = previousPool;
    resetMemoryRateLimiter();
    invalidateCache('');
  });

  return { students, auditLogs };
}

async function createAuthedPost(
  url: string,
  opts: {
    role: (typeof Role)[keyof typeof Role];
    sub: string;
    tenantId: string | null;
    body: unknown;
    headers?: Record<string, string>;
  }
): Promise<Request> {
  const token = await createSessionToken(
    {
      sub: opts.sub,
      tenantId: opts.tenantId,
      role: opts.role,
      email: `${opts.role.toLowerCase()}@alpha.test`,
      firstName: 'Admin',
      lastName: 'User',
      mustChangePassword: false,
    },
    '1h'
  );

  return new Request(url, {
    method: 'POST',
    headers: {
      cookie: `session_token=${token}`,
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...(opts.headers || {}),
    },
    body: JSON.stringify(opts.body),
  });
}

test('Smart importer preview & bulk-upload enforce 401/403 RBAC, tenant isolation, and strict Zod boundaries', async (t) => {
  setupImportMockDb(t);

  // Unauthenticated preview -> 401
  const anonRes = await previewBulkStudents(
    new Request('http://localhost:3000/api/institution/students/bulk-upload/preview', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rows: [{ rowNumber: 1 }] }),
    })
  );
  assert.equal(anonRes.status, 401);

  // Forbidden roles -> 403
  for (const forbidden of [
    { role: Role.TEACHER, sub: TEACHER_STAFF_A },
    { role: Role.FINANCE, sub: FINANCE_STAFF_A },
  ]) {
    const prevRes = await previewBulkStudents(
      await createAuthedPost('http://localhost:3000/api/institution/students/bulk-upload/preview', {
        role: forbidden.role,
        sub: forbidden.sub,
        tenantId: TENANT_A,
        body: { rows: [{ rowNumber: 1 }] },
      })
    );
    assert.equal(prevRes.status, 403);
  }

  // Cross-tenant header override -> 403
  const spoofHeaderRes = await previewBulkStudents(
    await createAuthedPost('http://localhost:3000/api/institution/students/bulk-upload/preview', {
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      headers: { 'x-institution-id': TENANT_B },
      body: { rows: [{ rowNumber: 1 }] },
    })
  );
  assert.equal(spoofHeaderRes.status, 403);

  // Invalid Zod payload (unknown extra top-level tenantId property) -> 400
  const invalidPayloadRes = await commitBulkStudents(
    await createAuthedPost('http://localhost:3000/api/institution/students/bulk-upload', {
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      body: {
        tenantId: TENANT_B,
        students: [
          {
            full_name: 'Bad Payload',
            student_email: 'bad@school.in',
            parent_name: 'Parent',
            parent_phone: '9876543210',
          },
        ],
      },
    })
  );
  assert.equal(invalidPayloadRes.status, 400);
});

test('Preview endpoint resolves tenant classes, resolves class fees, and flags only current-tenant duplicates', async (t) => {
  setupImportMockDb(t);

  const res = await previewBulkStudents(
    await createAuthedPost('http://localhost:3000/api/institution/students/bulk-upload/preview', {
      role: Role.ADMISSIONS,
      sub: ADMISSIONS_STAFF_A,
      tenantId: TENANT_A,
      body: {
        rows: [
          // Row 2 matches Tenant A existing student code 26101 and matches Class 10-A
          {
            rowNumber: 2,
            student_code: '26101',
            student_email: 'new@school.in',
            class_grade: '10',
            section: 'A',
          },
          // Row 3 matches Tenant B student_code 26999 — must NOT collide across tenants
          {
            rowNumber: 3,
            student_code: '26999',
            student_email: 'other.b@school.in',
            class_grade: 'Class 10',
            section: 'A',
          },
        ],
      },
    })
  );

  assert.equal(res.status, 200);
  const json = (await res.json()) as {
    success: boolean;
    totalExistingStudents: number;
    resolutions: Array<{
      rowNumber: number;
      matchedClassId: string | null;
      resolvedFeeDue: number | null;
      duplicateInDbCode: boolean;
      duplicateInDbEmail: boolean;
    }>;
  };

  assert.equal(json.success, true);
  assert.equal(json.totalExistingStudents, 1);

  assert.equal(json.resolutions[0].matchedClassId, CLASS_A_10A);
  assert.equal(json.resolutions[0].resolvedFeeDue, 32000);
  assert.equal(json.resolutions[0].duplicateInDbCode, true);

  assert.equal(json.resolutions[1].matchedClassId, CLASS_A_10A);
  assert.equal(json.resolutions[1].duplicateInDbCode, false);
  assert.equal(json.resolutions[1].duplicateInDbEmail, false);
});

test('Bulk upload inserts mapped students scoped to tenant, resolves class_id & fees, skips duplicates, and logs audit event', async (t) => {
  const { students, auditLogs } = setupImportMockDb(t);

  const res = await commitBulkStudents(
    await createAuthedPost('http://localhost:3000/api/institution/students/bulk-upload', {
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      body: {
        sourceFormat: 'smart_importer',
        onDuplicate: 'skip',
        students: [
          // Duplicate code of Tenant A existing student -> skipped
          {
            student_code: '26101',
            full_name: 'Duplicate Code',
            student_email: 'dup.code@school.in',
            parent_name: 'Parent A',
            parent_phone: '9876543210',
          },
          // New student with Excel-style grade '10', section 'A', DD/MM/YYYY dob -> inserted & class_id resolved
          {
            student_code: 'ADM-5001',
            full_name: 'Kavya Nair',
            student_email: 'kavya.nair@student.alphaeduhub.com',
            class_grade: '10',
            section: 'A',
            dob: '14/08/2012',
            gender: 'F',
            parent_name: 'Suresh Nair',
            parent_phone: '9845012345',
          },
        ],
      },
    })
  );

  assert.equal(res.status, 200);
  const json = (await res.json()) as {
    success: boolean;
    importedCount: number;
    skippedCount: number;
    results: Array<{ student_code: string; username: string }>;
  };

  assert.equal(json.success, true);
  assert.equal(json.importedCount, 1);
  assert.equal(json.skippedCount, 1);
  assert.equal(json.results[0].student_code, 'ADM-5001');
  assert.equal(json.results[0].username, 'adm-5001@alpha');

  const inserted = students.find((s) => s.student_code === 'ADM-5001');
  assert.ok(inserted);
  assert.equal(inserted.institution_id, TENANT_A);
  assert.equal(inserted.class_id, CLASS_A_10A);
  assert.equal(inserted.class_grade, 'Class 10');
  assert.equal(inserted.dob, '2012-08-14');
  assert.equal(inserted.fee_amount_due, 32000);
  assert.equal(inserted.fee_status, 'due');

  assert.equal(auditLogs.length, 1);
  assert.equal(auditLogs[0].action, 'BULK_IMPORT_STUDENTS');
  assert.equal(auditLogs[0].entity, 'institutional_students');
  assert.ok(auditLogs[0].details.includes(TENANT_A));
});

test('Bulk upload rejects negative/non-numeric fees, invalid phones, cross-tenant class_id, and leaves 0 partial rows on error', async (t) => {
  const { students } = setupImportMockDb(t);
  const initialCount = students.length;

  const badFeeRes = await commitBulkStudents(
    await createAuthedPost('http://localhost:3000/api/institution/students/bulk-upload', {
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      body: {
        students: [
          {
            student_code: 'FEE-NEG-1',
            full_name: 'Neg Fee',
            student_email: 'neg@school.in',
            parent_name: 'Parent',
            parent_phone: '9876543210',
            fee_amount_due: -500,
          },
        ],
      },
    })
  );
  assert.equal(badFeeRes.status, 400);

  const partialErrRes = await commitBulkStudents(
    await createAuthedPost('http://localhost:3000/api/institution/students/bulk-upload', {
      role: Role.ADMIN,
      sub: TENANT_A,
      tenantId: TENANT_A,
      body: {
        onDuplicate: 'error',
        students: [
          {
            student_code: 'ATOMIC-1',
            full_name: 'Valid First Row',
            student_email: 'atomic1@school.in',
            parent_name: 'Parent One',
            parent_phone: '9876543210',
          },
          {
            student_code: 'ATOMIC-2',
            full_name: 'Bad Cross Class',
            student_email: 'atomic2@school.in',
            class_id: CLASS_B_10A,
            parent_name: 'Parent Two',
            parent_phone: 'not-a-phone',
          },
        ],
      },
    })
  );
  assert.equal(partialErrRes.status, 400);
  assert.equal(students.length, initialCount, 'Zero partial rows should be committed when onDuplicate=error fails validation');
});
