import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';

import { createSessionToken } from '@/lib/jwt';
import { invalidateCache } from '@/lib/cache';
import { canUseAccount, isAccountDisabled } from '@/lib/auth/account-status';
import { Role } from '@/types';

import { GET as getStudents } from '@/app/api/institution/students/route';
import {
  GET as getStudentById,
  DELETE as deleteStudentById,
} from '@/app/api/institution/students/[id]/route';
import { GET as getStaff } from '@/app/api/institution/staff/route';
import {
  GET as getStaffById,
  DELETE as deleteStaffById,
} from '@/app/api/institution/staff/[id]/route';

const SCHOOL_A = '11111111-1111-4111-8111-111111111111';
const SCHOOL_B = '22222222-2222-4222-8222-222222222222';
const ADMIN_A = SCHOOL_A;
const ACCOUNTANT_A = '33333333-3333-4333-8333-333333333331';
const TEACHER_A = '33333333-3333-4333-8333-333333333332';
const TEACHER_B = '44444444-4444-4444-8444-444444444442';
const STUDENT_A = '55555555-5555-4555-8555-555555555551';
const STUDENT_B = '66666666-6666-4666-8666-666666666661';
const PARENT_A = '77777777-7777-4777-8777-777777777771';
const SUPER_ADMIN_ID = '99999999-9999-4999-8999-999999999999';

interface MockStudentRow {
  id: string;
  institution_id: string;
  student_code: string;
  full_name: string;
  student_email: string;
  class_id: string | null;
  class_grade: string;
  section: string;
  roll_number: string;
  dob: string;
  gender: string;
  blood_group: string | null;
  parent_name: string;
  parent_phone: string;
  parent_email: string;
  emergency_contact: string | null;
  address: string;
  attendance_percentage: number;
  fee_status: string;
  fee_amount_due: number;
  fee_amount_paid: number;
  fee_history: unknown[];
  grievances: unknown[];
  remarks: unknown[];
  account_access: Record<string, unknown>;
  status: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

interface MockStaffRow {
  id: string;
  institution_id: string;
  staff_code: string;
  full_name: string;
  email: string;
  phone: string;
  designation: string;
  staff_type: string;
  department: string;
  employment_type: string;
  date_joined: string;
  reporting_to: string;
  status: string;
  avatar_url: string | null;
  monthly_salary: number;
  personal_details: Record<string, unknown>;
  employment_details: Record<string, unknown>;
  academic_duties: Record<string, unknown>;
  attendance_stats: Record<string, unknown>;
  leave_details: Record<string, unknown>;
  salary_payroll: Record<string, unknown>;
  documents: unknown[];
  performance: Record<string, unknown>;
  account_access: Record<string, unknown>;
  career_history: unknown[];
  created_at: string;
  updated_at: string;
}

interface MockAuditLogRow {
  actor_name: string;
  actor_email: string;
  action: string;
  entity: string;
  entity_id: string;
  details: string;
  ip_address: string;
  severity: string;
}

interface MockDbState {
  institutions: Array<{ id: string; name: string; slug: string; status: string; student_count: number; staff_count: number }>;
  students: MockStudentRow[];
  staff: MockStaffRow[];
  auditLogs: MockAuditLogRow[];
  failAuditInsert?: boolean;
}

function createMockDbHarness(t: TestContext, initialState?: Partial<MockDbState>): MockDbState {
  const state: MockDbState = {
    institutions: initialState?.institutions ?? [
      { id: SCHOOL_A, name: 'Green Valley School', slug: 'green-valley', status: 'active', student_count: 1, staff_count: 1 },
      { id: SCHOOL_B, name: 'Oakridge Academy', slug: 'oakridge', status: 'active', student_count: 1, staff_count: 1 },
    ],
    students: initialState?.students ?? [
      {
        id: STUDENT_A,
        institution_id: SCHOOL_A,
        student_code: '26101',
        full_name: 'Aarav Sharma',
        student_email: 'aarav@greenvalley.edu',
        class_id: null,
        class_grade: 'Class 10',
        section: 'A',
        roll_number: '1',
        dob: '2011-05-12',
        gender: 'Male',
        blood_group: 'O+',
        parent_name: 'Rajesh Sharma',
        parent_phone: '+91 98111 11111',
        parent_email: 'rajesh@example.com',
        emergency_contact: '+91 98111 11111',
        address: 'Bengaluru',
        attendance_percentage: 96,
        fee_status: 'paid',
        fee_amount_due: 0,
        fee_amount_paid: 25000,
        fee_history: [],
        grievances: [],
        remarks: [],
        account_access: { login_username: '26101' },
        status: 'active',
        deleted_at: null,
        created_at: '2026-01-10T00:00:00.000Z',
        updated_at: '2026-01-10T00:00:00.000Z',
      },
      {
        id: STUDENT_B,
        institution_id: SCHOOL_B,
        student_code: '26201',
        full_name: 'Diya Verma',
        student_email: 'diya@oakridge.edu',
        class_id: null,
        class_grade: 'Class 9',
        section: 'B',
        roll_number: '4',
        dob: '2012-03-19',
        gender: 'Female',
        blood_group: 'A+',
        parent_name: 'Anil Verma',
        parent_phone: '+91 98222 22222',
        parent_email: 'anil@example.com',
        emergency_contact: '+91 98222 22222',
        address: 'Mysuru',
        attendance_percentage: 98,
        fee_status: 'paid',
        fee_amount_due: 0,
        fee_amount_paid: 22000,
        fee_history: [],
        grievances: [],
        remarks: [],
        account_access: { login_username: '26201' },
        status: 'active',
        deleted_at: null,
        created_at: '2026-01-10T00:00:00.000Z',
        updated_at: '2026-01-10T00:00:00.000Z',
      },
    ],
    staff: initialState?.staff ?? [
      {
        id: TEACHER_A,
        institution_id: SCHOOL_A,
        staff_code: 'FAC-2026-001',
        full_name: 'Dr. Meera Nair',
        email: 'meera@greenvalley.edu',
        phone: '+91 98333 33333',
        designation: 'Senior Physics Faculty',
        staff_type: 'Teacher',
        department: 'Physics',
        employment_type: 'Full-time',
        date_joined: '2024-06-01',
        reporting_to: 'Principal',
        status: 'active',
        avatar_url: null,
        monthly_salary: 65000,
        personal_details: {},
        employment_details: {},
        academic_duties: {},
        attendance_stats: {},
        leave_details: {},
        salary_payroll: {},
        documents: [],
        performance: {},
        account_access: { login_username: 'fac-2026-001@alphaeduhub.in' },
        career_history: [],
        created_at: '2024-06-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: TEACHER_B,
        institution_id: SCHOOL_B,
        staff_code: 'FAC-2026-002',
        full_name: 'Arjun Rao',
        email: 'arjun@oakridge.edu',
        phone: '+91 98444 44444',
        designation: 'Mathematics Lecturer',
        staff_type: 'Teacher',
        department: 'Mathematics',
        employment_type: 'Full-time',
        date_joined: '2024-07-01',
        reporting_to: 'Principal',
        status: 'active',
        avatar_url: null,
        monthly_salary: 55000,
        personal_details: {},
        employment_details: {},
        academic_duties: {},
        attendance_stats: {},
        leave_details: {},
        salary_payroll: {},
        documents: [],
        performance: {},
        account_access: { login_username: 'fac-2026-002@alphaeduhub.in' },
        career_history: [],
        created_at: '2024-07-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ],
    auditLogs: [],
    failAuditInsert: initialState?.failAuditInsert ?? false,
  };

  let snapshot: MockDbState | null = null;

  const runQuery = async (sql: string, params: unknown[] = []): Promise<{ rows: unknown[] }> => {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (/^BEGIN$/i.test(normalized)) {
      snapshot = structuredClone(state);
      return { rows: [] };
    }
    if (/^COMMIT$/i.test(normalized)) {
      snapshot = null;
      return { rows: [] };
    }
    if (/^ROLLBACK$/i.test(normalized)) {
      if (snapshot) {
        state.institutions = snapshot.institutions;
        state.students = snapshot.students;
        state.staff = snapshot.staff;
        state.auditLogs = snapshot.auditLogs;
        snapshot = null;
      }
      return { rows: [] };
    }

    // Account-status guard lookups (canUseAccount)
    if (/^SELECT status FROM institutions WHERE/i.test(normalized)) {
      const inst = state.institutions.find((i) => i.id === params[0]);
      return { rows: inst ? [{ status: inst.status }] : [] };
    }
    if (/^SELECT status FROM institutional_students WHERE/i.test(normalized)) {
      if (params[0] === PARENT_A && params[1] === SCHOOL_A) {
        return { rows: [{ status: 'active' }] };
      }
      const stu = state.students.find(
        (s) => s.id === params[0] && s.institution_id === params[1] && s.deleted_at === null
      );
      return { rows: stu ? [{ status: stu.status }] : [] };
    }
    if (/^SELECT status FROM institutional_staff WHERE/i.test(normalized)) {
      if (params[0] === ACCOUNTANT_A && params[1] === SCHOOL_A) {
        return { rows: [{ status: 'active' }] };
      }
      const stf = state.staff.find(
        (s) =>
          s.id === params[0] &&
          s.institution_id === params[1] &&
          s.status.toLowerCase() !== 'archived'
      );
      return { rows: stf ? [{ status: stf.status }] : [] };
    }

    // resolveTenant institution lookup
    if (/^SELECT id, name, slug, domain, status FROM institutions WHERE id = \$1/i.test(normalized)) {
      const inst = state.institutions.find((i) => i.id === params[0]);
      return {
        rows: inst
          ? [{ id: inst.id, name: inst.name, slug: inst.slug, domain: `${inst.slug}.local`, status: inst.status }]
          : [],
      };
    }

    // Soft-archive UPDATE on institutional_students (never DELETE FROM)
    if (/^UPDATE institutional_students SET deleted_at = NOW\(\)/i.test(normalized)) {
      const [id, instId] = params as [string, string];
      const match = state.students.find(
        (s) => s.id === id && s.institution_id === instId && s.deleted_at === null
      );
      if (!match) return { rows: [] };
      match.deleted_at = new Date().toISOString();
      match.updated_at = match.deleted_at;
      return {
        rows: [
          {
            id: match.id,
            full_name: match.full_name,
            code: match.student_code,
            class_grade: match.class_grade,
            section: match.section,
          },
        ],
      };
    }

    // Soft-archive UPDATE on institutional_staff (never DELETE FROM)
    if (/^UPDATE institutional_staff SET status = 'archived'/i.test(normalized)) {
      const [id, instId] = params as [string, string];
      const match = state.staff.find(
        (s) =>
          s.id === id &&
          s.institution_id === instId &&
          s.status.toLowerCase() !== 'archived'
      );
      if (!match) return { rows: [] };
      match.status = 'archived';
      match.updated_at = new Date().toISOString();
      return {
        rows: [
          {
            id: match.id,
            full_name: match.full_name,
            code: match.staff_code,
            department: match.department,
            designation: match.designation,
          },
        ],
      };
    }

    // Institution student_count / staff_count recompute
    if (/^UPDATE institutions SET student_count =/i.test(normalized)) {
      const inst = state.institutions.find((i) => i.id === params[0]);
      if (inst) {
        inst.student_count = state.students.filter(
          (s) => s.institution_id === inst.id && s.deleted_at === null
        ).length;
      }
      return { rows: [] };
    }
    if (/^UPDATE institutions SET staff_count =/i.test(normalized)) {
      const inst = state.institutions.find((i) => i.id === params[0]);
      if (inst) {
        inst.staff_count = state.staff.filter(
          (s) => s.institution_id === inst.id && s.status.toLowerCase() !== 'archived'
        ).length;
      }
      return { rows: [] };
    }

    // Audit log insertion
    if (/^INSERT INTO audit_logs/i.test(normalized)) {
      if (state.failAuditInsert) {
        throw new Error('Simulated audit log write failure');
      }
      state.auditLogs.push({
        actor_name: String(params[0]),
        actor_email: String(params[1]),
        action: String(params[2]),
        entity: String(params[3]),
        entity_id: String(params[4]),
        details: String(params[5]),
        ip_address: String(params[6]),
        severity: String(params[7]),
      });
      return { rows: [] };
    }

    // Active student list GET
    if (/FROM institutional_students WHERE institution_id = \$1 AND deleted_at IS NULL/i.test(normalized)) {
      const rows = state.students.filter(
        (s) => s.institution_id === params[0] && s.deleted_at === null
      );
      return { rows };
    }

    // Active student detail GET
    if (/FROM institutional_students s LEFT JOIN institutions i ON s\.institution_id = i\.id WHERE s\.id = \$1 AND s\.deleted_at IS NULL/i.test(normalized)) {
      const [id, tenantScope] = params as [string, string | null];
      const stu = state.students.find(
        (s) =>
          s.id === id &&
          s.deleted_at === null &&
          (tenantScope === null || s.institution_id === tenantScope)
      );
      return {
        rows: stu
          ? [{ ...stu, institution_name: state.institutions.find((i) => i.id === stu.institution_id)?.name ?? null }]
          : [],
      };
    }

    // Active staff list GET
    if (/FROM institutional_staff s WHERE s\.institution_id = \$1 AND LOWER\(COALESCE\(s\.status, 'active'\)\) <> 'archived'/i.test(normalized)) {
      const rows = state.staff.filter(
        (s) => s.institution_id === params[0] && s.status.toLowerCase() !== 'archived'
      );
      return { rows };
    }

    // Active staff detail GET
    if (/FROM institutional_staff WHERE \(staff_code = \$1 OR id::text = \$1\) AND LOWER\(COALESCE\(status, 'active'\)\) <> 'archived'/i.test(normalized)) {
      const [id, tenantScope] = params as [string, string | null];
      const stf = state.staff.find(
        (s) =>
          (s.id === id || s.staff_code === id) &&
          s.status.toLowerCase() !== 'archived' &&
          (tenantScope === null || s.institution_id === tenantScope)
      );
      return {
        rows: stf ? [{ ...stf, date_joined_iso: stf.date_joined, date_joined_formatted: stf.date_joined }] : [],
      };
    }

    // Supporting queries for staff/student GET endpoints
    if (/^SELECT DISTINCT TRIM\(name\) AS name FROM institutional_subjects/i.test(normalized)) return { rows: [] };
    if (/^SELECT DISTINCT TRIM\(s\.name\) AS name FROM institutional_class_subjects/i.test(normalized)) return { rows: [] };
    if (/^SELECT subjects FROM institutional_classes/i.test(normalized)) return { rows: [] };
    if (/^SELECT id, TRIM\(name\) AS name/i.test(normalized)) return { rows: [] };
    if (/^SELECT COALESCE\(MAX\(\(regexp_match/i.test(normalized)) return { rows: [{ max_num: 1 }] };
    if (/^SELECT id, receipt_number/i.test(normalized)) return { rows: [] };
    if (/^SELECT fs\.\*, c\.class_label/i.test(normalized)) return { rows: [] };
    if (/^SELECT id, name, slug, current_academic_year FROM institutions/i.test(normalized)) {
      const inst = state.institutions.find((i) => i.id === params[0]);
      return { rows: inst ? [{ ...inst, current_academic_year: '2026-2027' }] : [] };
    }
    if (/^SELECT id, class_grade, section/i.test(normalized)) return { rows: [] };
    if (/^SELECT id, name, code, category/i.test(normalized)) return { rows: [] };
    if (/^SELECT id, name, staff_type, department/i.test(normalized)) return { rows: [] };
    if (/^SELECT s\.name, ss\.is_primary/i.test(normalized)) return { rows: [] };

    throw new Error(`Unexpected SQL in mock pool: ${normalized}`);
  };

  const runtime = globalThis as typeof globalThis & { __supabaseDbPool?: unknown };
  const previousPool = runtime.__supabaseDbPool;

  runtime.__supabaseDbPool = {
    query: runQuery,
    async connect() {
      return {
        query: runQuery,
        release() {},
      };
    },
  };

  t.after(() => {
    runtime.__supabaseDbPool = previousPool;
    invalidateCache('');
  });

  return state;
}

async function makeAuthedRequest(
  url: string,
  opts: {
    method?: string;
    role: (typeof Role)[keyof typeof Role];
    sub: string;
    tenantId: string | null;
    body?: unknown;
    rawBody?: string;
    headers?: Record<string, string>;
  }
): Promise<Request> {
  const token = await createSessionToken(
    {
      sub: opts.sub,
      tenantId: opts.tenantId,
      role: opts.role,
      email: `${opts.role.toLowerCase()}@school.test`,
      firstName: 'Campus',
      lastName: 'User',
      mustChangePassword: false,
    },
    '1h'
  );

  return new Request(url, {
    method: opts.method || 'GET',
    headers: {
      cookie: `session_token=${token}`,
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...(opts.headers || {}),
    },
    ...(opts.rawBody !== undefined
      ? { body: opts.rawBody }
      : opts.body !== undefined
        ? { body: JSON.stringify(opts.body) }
        : {}),
  });
}

test('Soft-archive DELETE endpoints reject unauthenticated (401), invalid params/body (400), and non-ADMIN roles (403)', async (t) => {
  const db = createMockDbHarness(t);

  // Unauthenticated -> 401
  assert.equal(
    (
      await deleteStudentById(
        new Request(`http://localhost:3000/api/institution/students/${STUDENT_A}`, { method: 'DELETE' }),
        { params: Promise.resolve({ id: STUDENT_A }) }
      )
    ).status,
    401
  );
  assert.equal(
    (
      await deleteStaffById(
        new Request(`http://localhost:3000/api/institution/staff/${TEACHER_A}`, { method: 'DELETE' }),
        { params: Promise.resolve({ id: TEACHER_A }) }
      )
    ).status,
    401
  );

  // Non-ADMIN roles -> 403 and zero rows modified
  const forbiddenRoles: Array<{ role: (typeof Role)[keyof typeof Role]; sub: string; tenantId: string | null }> = [
    { role: Role.ACCOUNTANT, sub: ACCOUNTANT_A, tenantId: SCHOOL_A },
    { role: Role.TEACHER, sub: TEACHER_A, tenantId: SCHOOL_A },
    { role: Role.STUDENT, sub: STUDENT_A, tenantId: SCHOOL_A },
    { role: Role.PARENT, sub: PARENT_A, tenantId: SCHOOL_A },
    { role: Role.SUPER_ADMIN, sub: SUPER_ADMIN_ID, tenantId: null },
  ];

  for (const caller of forbiddenRoles) {
    const stuRes = await deleteStudentById(
      await makeAuthedRequest(`http://localhost:3000/api/institution/students/${STUDENT_A}`, {
        method: 'DELETE',
        ...caller,
      }),
      { params: Promise.resolve({ id: STUDENT_A }) }
    );
    assert.equal(stuRes.status, 403, `Expected 403 for ${caller.role} deleting student`);

    const stfRes = await deleteStaffById(
      await makeAuthedRequest(`http://localhost:3000/api/institution/staff/${TEACHER_A}`, {
        method: 'DELETE',
        ...caller,
      }),
      { params: Promise.resolve({ id: TEACHER_A }) }
    );
    assert.equal(stfRes.status, 403, `Expected 403 for ${caller.role} deleting staff`);
  }

  // Invalid / oversized id param -> 400
  for (const badId of ['not-a-uuid', 'FAC-2026-001', 'a'.repeat(120)]) {
    const stuRes = await deleteStudentById(
      await makeAuthedRequest(`http://localhost:3000/api/institution/students/${badId}`, {
        method: 'DELETE',
        role: Role.ADMIN,
        sub: ADMIN_A,
        tenantId: SCHOOL_A,
      }),
      { params: Promise.resolve({ id: badId }) }
    );
    assert.equal(stuRes.status, 400);

    const stfRes = await deleteStaffById(
      await makeAuthedRequest(`http://localhost:3000/api/institution/staff/${badId}`, {
        method: 'DELETE',
        role: Role.ADMIN,
        sub: ADMIN_A,
        tenantId: SCHOOL_A,
      }),
      { params: Promise.resolve({ id: badId }) }
    );
    assert.equal(stfRes.status, 400);
  }

  // Strict body validation rejects unknown tenantId field -> 400
  const spoofBodyRes = await deleteStudentById(
    await makeAuthedRequest(`http://localhost:3000/api/institution/students/${STUDENT_A}`, {
      method: 'DELETE',
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
      body: { tenantId: SCHOOL_B },
    }),
    { params: Promise.resolve({ id: STUDENT_A }) }
  );
  assert.equal(spoofBodyRes.status, 400);

  // Header/query cross-tenant override -> 403
  const headerSpoofRes = await deleteStaffById(
    await makeAuthedRequest(`http://localhost:3000/api/institution/staff/${TEACHER_A}`, {
      method: 'DELETE',
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
      headers: { 'x-institution-id': SCHOOL_B },
    }),
    { params: Promise.resolve({ id: TEACHER_A }) }
  );
  assert.equal(headerSpoofRes.status, 403);

  assert.equal(db.students.find((s) => s.id === STUDENT_A)?.deleted_at, null);
  assert.equal(db.staff.find((s) => s.id === TEACHER_A)?.status, 'active');
  assert.equal(db.auditLogs.length, 0);
});

test('Soft-archive student sets deleted_at without physical deletion, logs audit row, rejects cross-tenant & repeat calls with 404, and hides from active lists', async (t) => {
  const db = createMockDbHarness(t);

  // Cross-tenant ID -> 404 and leaves School B untouched
  const crossTenantRes = await deleteStudentById(
    await makeAuthedRequest(`http://localhost:3000/api/institution/students/${STUDENT_B}`, {
      method: 'DELETE',
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
    }),
    { params: Promise.resolve({ id: STUDENT_B }) }
  );
  assert.equal(crossTenantRes.status, 404);
  assert.equal(db.students.find((s) => s.id === STUDENT_B)?.deleted_at, null);

  // Soft-archive School A student
  const archiveRes = await deleteStudentById(
    await makeAuthedRequest(`http://localhost:3000/api/institution/students/${STUDENT_A}`, {
      method: 'DELETE',
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
      body: { confirmName: 'Aarav Sharma' },
    }),
    { params: Promise.resolve({ id: STUDENT_A }) }
  );
  assert.equal(archiveRes.status, 200);
  const archiveJson = await archiveRes.json();
  assert.equal(archiveJson.success, true);
  assert.equal(archiveJson.archived, true);

  // Row MUST still exist in DB with deleted_at set
  const storedStudent = db.students.find((s) => s.id === STUDENT_A);
  assert.ok(storedStudent, 'Student row must NOT be physically deleted');
  assert.ok(storedStudent.deleted_at !== null, 'Student deleted_at timestamp must be set');
  assert.equal(db.institutions.find((i) => i.id === SCHOOL_A)?.student_count, 0);

  // Audit log created with student.archived
  assert.equal(db.auditLogs.length, 1);
  assert.equal(db.auditLogs[0].action, 'student.archived');
  assert.equal(db.auditLogs[0].entity, 'institutional_students');
  assert.equal(db.auditLogs[0].entity_id, STUDENT_A);
  assert.ok(db.auditLogs[0].details.includes(SCHOOL_A));
  assert.ok(db.auditLogs[0].details.includes('Aarav Sharma'));

  // Active list & detail GET exclude archived student
  const listRes = await getStudents(
    await makeAuthedRequest('http://localhost:3000/api/institution/students', {
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
    })
  );
  assert.equal(listRes.status, 200);
  const listJson = await listRes.json();
  assert.equal(listJson.students.length, 0);

  const detailRes = await getStudentById(
    await makeAuthedRequest(`http://localhost:3000/api/institution/students/${STUDENT_A}`, {
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
    }),
    { params: Promise.resolve({ id: STUDENT_A }) }
  );
  assert.equal(detailRes.status, 404);

  // Already-archived student returns 404 on repeat DELETE
  const repeatRes = await deleteStudentById(
    await makeAuthedRequest(`http://localhost:3000/api/institution/students/${STUDENT_A}`, {
      method: 'DELETE',
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
    }),
    { params: Promise.resolve({ id: STUDENT_A }) }
  );
  assert.equal(repeatRes.status, 404);
  assert.equal(await canUseAccount(STUDENT_A, 'STUDENT', SCHOOL_A), false);
});

test('Soft-archive staff sets status="archived" without physical deletion, logs audit row, rejects cross-tenant & repeat calls with 404, and disables account/lists', async (t) => {
  const db = createMockDbHarness(t);

  // Cross-tenant ID -> 404 and leaves School B staff untouched
  const crossTenantRes = await deleteStaffById(
    await makeAuthedRequest(`http://localhost:3000/api/institution/staff/${TEACHER_B}`, {
      method: 'DELETE',
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
    }),
    { params: Promise.resolve({ id: TEACHER_B }) }
  );
  assert.equal(crossTenantRes.status, 404);
  assert.equal(db.staff.find((s) => s.id === TEACHER_B)?.status, 'active');

  // Soft-archive School A staff member
  const archiveRes = await deleteStaffById(
    await makeAuthedRequest(`http://localhost:3000/api/institution/staff/${TEACHER_A}`, {
      method: 'DELETE',
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
      body: { confirmName: 'Dr. Meera Nair' },
    }),
    { params: Promise.resolve({ id: TEACHER_A }) }
  );
  assert.equal(archiveRes.status, 200);
  const archiveJson = await archiveRes.json();
  assert.equal(archiveJson.success, true);
  assert.equal(archiveJson.archived, true);

  // Row MUST still exist in DB with status='archived'
  const storedStaff = db.staff.find((s) => s.id === TEACHER_A);
  assert.ok(storedStaff, 'Staff row must NOT be physically deleted');
  assert.equal(storedStaff.status, 'archived');
  assert.equal(isAccountDisabled(storedStaff.status), true);
  assert.equal(db.institutions.find((i) => i.id === SCHOOL_A)?.staff_count, 0);

  // Audit log created with staff.archived
  assert.equal(db.auditLogs.length, 1);
  assert.equal(db.auditLogs[0].action, 'staff.archived');
  assert.equal(db.auditLogs[0].entity, 'institutional_staff');
  assert.equal(db.auditLogs[0].entity_id, TEACHER_A);
  assert.ok(db.auditLogs[0].details.includes(SCHOOL_A));
  assert.ok(db.auditLogs[0].details.includes('Dr. Meera Nair'));

  // Active list & detail GET exclude archived staff
  const listRes = await getStaff(
    await makeAuthedRequest('http://localhost:3000/api/institution/staff', {
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
    })
  );
  assert.equal(listRes.status, 200);
  const listJson = await listRes.json();
  assert.equal(listJson.staff.length, 0);

  const detailRes = await getStaffById(
    await makeAuthedRequest(`http://localhost:3000/api/institution/staff/${TEACHER_A}`, {
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
    }),
    { params: Promise.resolve({ id: TEACHER_A }) }
  );
  assert.equal(detailRes.status, 404);

  // Already-archived staff returns 404 on repeat DELETE and loses session eligibility
  const repeatRes = await deleteStaffById(
    await makeAuthedRequest(`http://localhost:3000/api/institution/staff/${TEACHER_A}`, {
      method: 'DELETE',
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
    }),
    { params: Promise.resolve({ id: TEACHER_A }) }
  );
  assert.equal(repeatRes.status, 404);
  assert.equal(await canUseAccount(TEACHER_A, 'TEACHER', SCHOOL_A), false);
});

test('Soft-archive rolls back transaction if audit log insertion fails', async (t) => {
  const db = createMockDbHarness(t, { failAuditInsert: true });

  const res = await deleteStaffById(
    await makeAuthedRequest(`http://localhost:3000/api/institution/staff/${TEACHER_A}`, {
      method: 'DELETE',
      role: Role.ADMIN,
      sub: ADMIN_A,
      tenantId: SCHOOL_A,
      body: { confirmName: 'Dr. Meera Nair' },
    }),
    { params: Promise.resolve({ id: TEACHER_A }) }
  );
  assert.equal(res.status, 500);
  assert.equal(db.staff.find((s) => s.id === TEACHER_A)?.status, 'active');
  assert.equal(db.institutions.find((i) => i.id === SCHOOL_A)?.staff_count, 1);
  assert.equal(db.auditLogs.length, 0);
});
