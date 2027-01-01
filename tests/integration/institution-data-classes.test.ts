import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';

import { GET as getInstitutionData } from '@/app/api/institution/data/route';
import { invalidateCacheAsync } from '@/lib/cache';
import { DatabaseUnavailableError } from '@/lib/db';
import { createSessionToken } from '@/lib/jwt';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const STAFF_EXAM_CONTROLLER = '33333333-3333-4333-8333-333333333333';
const STAFF_ADMISSIONS = '44444444-4444-4444-8444-444444444444';
const TEACHER_A = '55555555-5555-4555-8555-555555555555';
const STUDENT_A = '66666666-6666-4666-8666-666666666666';

interface ClassRow {
  institution_id: string;
  class_grade: string | null;
  section: string | null;
  class_label: string | null;
  is_active: boolean | null;
}

interface StudentRow {
  institution_id: string;
  class_grade: string | null;
  section: string | null;
  attendance_percentage: number | null;
  fee_status: string;
  fee_amount_paid: number | null;
  deleted_at: string | null;
}

interface RecordedQuery {
  sql: string;
  params: unknown[];
}

async function makeAuthedRequest(
  url: string,
  opts: {
    role: string;
    sub: string;
    tenantId: string | null;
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
    method: 'GET',
    headers: {
      cookie: `session_token=${token}`,
      ...(opts.headers || {}),
    },
  });
}

function installMockDbPool(
  t: TestContext,
  data: {
    classes: ClassRow[];
    students: StudentRow[];
    activeInstitutionIds?: string[];
    activeStaff?: Array<{ id: string; tenantId: string }>;
    activeStudents?: Array<{ id: string; tenantId: string }>;
    failClassesQuery?: boolean;
  }
): RecordedQuery[] {
  const previous = globalThis.__supabaseDbPool;
  const recorded: RecordedQuery[] = [];
  const activeInstIds = new Set(data.activeInstitutionIds ?? [TENANT_A, TENANT_B]);

  globalThis.__supabaseDbPool = {
    async query(sql: string, params: unknown[] = []) {
      const normalizedSql = sql.replace(/\s+/g, ' ').trim();
      recorded.push({ sql: normalizedSql, params });

      // Account status lookup from auth guard
      const statusRelation =
        /^SELECT (?:s\.)?status(?:,\s*i\.status AS inst_status)? FROM (institutions|institutional_students|institutional_staff)\b/i.exec(
          normalizedSql
        )?.[1]?.toLowerCase();
      if (statusRelation) {
        const userId = String(params[0] ?? '');
        const tenantId = String(params[1] ?? '');
        let active = false;
        if (statusRelation === 'institutions') {
          active = activeInstIds.has(userId);
        } else if (statusRelation === 'institutional_staff') {
          active = Boolean(data.activeStaff?.some((s) => s.id === userId && s.tenantId === tenantId));
        } else if (statusRelation === 'institutional_students') {
          active = Boolean(data.activeStudents?.some((s) => s.id === userId && s.tenantId === tenantId));
        }
        return { rows: active ? [{ status: 'active', inst_status: 'active' }] : [] };
      }

      const instId = String(params[0] ?? '');

      if (/SELECT id, name, slug, nickname, domain, status FROM institutions WHERE id = \$1/i.test(normalizedSql)) {
        if (!activeInstIds.has(instId)) return { rows: [] };
        return {
          rows: [
            {
              id: instId,
              name: instId === TENANT_A ? 'Campus A' : 'Campus B',
              slug: instId === TENANT_A ? 'campus-a' : 'campus-b',
              nickname: null,
              domain: null,
              status: 'active',
            },
          ],
        };
      }

      if (/FROM institutions i WHERE i\.id = \$1/i.test(normalizedSql)) {
        if (!activeInstIds.has(instId)) return { rows: [] };
        const stuCount = data.students.filter((s) => s.institution_id === instId && s.deleted_at === null).length;
        return {
          rows: [
            {
              id: instId,
              name: instId === TENANT_A ? 'Campus A' : 'Campus B',
              slug: instId === TENANT_A ? 'campus-a' : 'campus-b',
              domain: null,
              location: 'Bengaluru',
              city: 'Bengaluru',
              state: 'KA',
              contact_email: 'admin@test.local',
              contact_phone: '9999999999',
              status: 'active',
              plan_id: 'pro',
              app_display_name: 'Campus App',
              primary_color: '#185adb',
              teacher_primary_color: '#0f172a',
              logo_url: null,
              tagline: null,
              features: {},
              current_academic_year: '2026-27',
              notes: null,
              student_count: stuCount,
              staff_count: 2,
              max_student_capacity: 500,
              max_staff_capacity: 50,
              monthly_fee: 10000,
              per_student_fee: 100,
              base_fee: 5000,
              payment_status: 'paid',
              next_due_date: null,
              last_paid_at: null,
              last_paid_amount: 10000,
              billing_cycle: 'monthly',
            },
          ],
        };
      }

      if (/FROM institutional_schedules/i.test(normalizedSql)) return { rows: [] };
      if (/FROM public\.institutional_calendar_events/i.test(normalizedSql)) return { rows: [] };
      if (/FROM institutional_notices/i.test(normalizedSql)) return { rows: [] };

      if (/FROM institutional_classes/i.test(normalizedSql)) {
        if (data.failClassesQuery) {
          throw new DatabaseUnavailableError('Simulated institutional_classes query failure');
        }

        // Emulate SQL WHERE institution_id = $1 AND COALESCE(is_active, true) = true
        assert.match(normalizedSql, /WHERE institution_id = \$1 AND COALESCE\(is_active, true\) = true/i);
        const activeClasses = data.classes
          .filter((c) => c.institution_id === instId && (c.is_active ?? true) === true)
          .sort((a, b) => {
            const gCmp = (a.class_grade ?? '').localeCompare(b.class_grade ?? '');
            return gCmp !== 0 ? gCmp : (a.section ?? '').localeCompare(b.section ?? '');
          });

        const labels = activeClasses
          .map((c) => {
            const explicit = (c.class_label ?? '').trim();
            if (explicit) return explicit;
            const fallback = [c.class_grade, c.section]
              .map((part) => (part ?? '').trim())
              .filter(Boolean)
              .join(' ');
            return fallback;
          })
          .filter(Boolean);

        return {
          rows: [
            {
              classes_count: activeClasses.length,
              class_names: labels.length > 0 ? labels.join(', ') : null,
            },
          ],
        };
      }

      if (/FROM institutional_students/i.test(normalizedSql)) {
        // Ensure student aggregation no longer calculates class counts/names
        assert.doesNotMatch(normalizedSql, /classes_count|class_names|CONCAT\(class_grade/i);
        const activeStudents = data.students.filter((s) => s.institution_id === instId && s.deleted_at === null);
        const withAttendance = activeStudents.filter((s) => s.attendance_percentage !== null);
        const avgAttendance =
          withAttendance.length > 0
            ? Math.round(
                (withAttendance.reduce((sum, s) => sum + Number(s.attendance_percentage), 0) /
                  withAttendance.length) *
                  10
              ) / 10
            : null;
        const paidCount = activeStudents.filter((s) => s.fee_status === 'paid').length;
        const paidValues = activeStudents
          .map((s) => s.fee_amount_paid)
          .filter((v): v is number => v !== null);
        const totalFeesPaid = paidValues.length > 0 ? paidValues.reduce((sum, v) => sum + v, 0) : null;
        return {
          rows: [
            {
              avg_attendance: avgAttendance,
              paid_count: paidCount,
              total_fees_paid: totalFeesPaid,
            },
          ],
        };
      }

      throw new Error(`Unexpected SQL query in mock pool: ${normalizedSql}`);
    },
  };

  t.after(async () => {
    globalThis.__supabaseDbPool = previous;
    await invalidateCacheAsync(`api_institution_data_${TENANT_A}`);
    await invalidateCacheAsync(`api_institution_data_${TENANT_B}`);
  });

  return recorded;
}

test('GET /api/institution/data computes classesCount and classNames from active institutional_classes (mocked DB)', async (t) => {
  await invalidateCacheAsync(`api_institution_data_${TENANT_A}`);

  const recorded = installMockDbPool(t, {
    classes: [
      // Active populated class with explicit label
      { institution_id: TENANT_A, class_grade: 'Class 10', section: 'A', class_label: 'Class 10-A', is_active: true },
      // Newly created empty active class with NULL is_active (treated as active via COALESCE) and no label
      { institution_id: TENANT_A, class_grade: 'Class 11', section: 'B', class_label: null, is_active: null },
      // Empty active class with whitespace label (falls back to grade + section)
      { institution_id: TENANT_A, class_grade: 'Class 9', section: 'C', class_label: '   ', is_active: true },
      // Inactive class (must be excluded)
      { institution_id: TENANT_A, class_grade: 'Class 12', section: 'A', class_label: 'Class 12-A', is_active: false },
      // Another tenant's active class (must be excluded)
      { institution_id: TENANT_B, class_grade: 'Class 8', section: 'A', class_label: 'Campus B 8-A', is_active: true },
    ],
    students: [
      // Student assigned to Class 10 A
      {
        institution_id: TENANT_A,
        class_grade: 'Class 10',
        section: 'A',
        attendance_percentage: 92,
        fee_status: 'paid',
        fee_amount_paid: 12000,
        deleted_at: null,
      },
      // Unassigned students with NULL / empty grade and section (previously caused phantom class!)
      {
        institution_id: TENANT_A,
        class_grade: null,
        section: null,
        attendance_percentage: 88,
        fee_status: 'pending',
        fee_amount_paid: 0,
        deleted_at: null,
      },
      {
        institution_id: TENANT_A,
        class_grade: '',
        section: '',
        attendance_percentage: null,
        fee_status: 'paid',
        fee_amount_paid: 8000,
        deleted_at: null,
      },
    ],
  });

  const req = await makeAuthedRequest('http://localhost:3000/api/institution/data', {
    role: 'ADMIN',
    sub: TENANT_A,
    tenantId: TENANT_A,
  });
  const res = await getInstitutionData(req);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('X-Cache'), 'MISS');
  assert.ok(res.headers.get('Server-Timing'));
  assert.match(res.headers.get('set-cookie') ?? '', new RegExp(`alpha_active_institution_id=${TENANT_A}`));

  const body = await res.json();
  assert.deepEqual(Object.keys(body).sort(), [
    'calendarEvents',
    'institution',
    'notices',
    'schedules',
    'stats',
    'success',
  ]);
  assert.equal(body.success, true);
  assert.deepEqual(Object.keys(body.stats).sort(), [
    'attendanceContext',
    'classNames',
    'classesCount',
    'feeCollected',
    'feeContext',
    'staffCount',
    'studentCount',
    'todayAttendance',
  ]);

  // 3 active classes for TENANT_A (excludes inactive Class 12-A, TENANT_B class, and phantom unassigned student strings)
  assert.equal(body.stats.classesCount, 3);
  assert.equal(body.stats.classNames, 'Class 10-A, Class 11 B, Class 9 C');
  assert.equal(body.stats.studentCount, 3);
  assert.equal(body.stats.todayAttendance, '90%');
  assert.equal(body.stats.attendanceContext, 'Recorded attendance');
  assert.equal(body.stats.feeCollected, '₹20,000');
  assert.equal(body.stats.feeContext, 'Recorded payments');

  // Verify every data query was parameterized with TENANT_A
  const classQueries = recorded.filter((q) => /FROM institutional_classes/i.test(q.sql));
  assert.equal(classQueries.length, 1);
  assert.deepEqual(classQueries[0].params, [TENANT_A]);
});

test('GET /api/institution/data returns classesCount 0 and classNames null when only unassigned students exist (mocked DB)', async (t) => {
  await invalidateCacheAsync(`api_institution_data_${TENANT_A}`);

  installMockDbPool(t, {
    classes: [
      { institution_id: TENANT_A, class_grade: 'Class 10', section: 'A', class_label: 'Class 10-A', is_active: false },
    ],
    students: [
      {
        institution_id: TENANT_A,
        class_grade: null,
        section: '',
        attendance_percentage: 80,
        fee_status: 'paid',
        fee_amount_paid: 5000,
        deleted_at: null,
      },
    ],
  });

  const req = await makeAuthedRequest('http://localhost:3000/api/institution/data', {
    role: 'ADMIN',
    sub: TENANT_A,
    tenantId: TENANT_A,
  });
  const res = await getInstitutionData(req);
  assert.equal(res.status, 200);

  const body = await res.json();
  assert.equal(body.stats.classesCount, 0);
  assert.equal(body.stats.classNames, null);
  assert.equal(body.stats.studentCount, 1);
});

test('GET /api/institution/data enforces auth, RBAC, tenant spoofing protection, and non-finance redaction (mocked DB)', async (t) => {
  await invalidateCacheAsync(`api_institution_data_${TENANT_A}`);

  installMockDbPool(t, {
    classes: [
      { institution_id: TENANT_A, class_grade: 'Class 5', section: 'A', class_label: 'Class 5-A', is_active: true },
      { institution_id: TENANT_B, class_grade: 'Class 6', section: 'B', class_label: 'Class 6-B', is_active: true },
    ],
    students: [
      {
        institution_id: TENANT_A,
        class_grade: 'Class 5',
        section: 'A',
        attendance_percentage: 95,
        fee_status: 'paid',
        fee_amount_paid: 15000,
        deleted_at: null,
      },
    ],
    activeStaff: [
      { id: STAFF_EXAM_CONTROLLER, tenantId: TENANT_A },
      { id: STAFF_ADMISSIONS, tenantId: TENANT_A },
      { id: TEACHER_A, tenantId: TENANT_A },
    ],
    activeStudents: [{ id: STUDENT_A, tenantId: TENANT_A }],
  });

  // Unauthenticated -> 401
  const unauthedRes = await getInstitutionData(new Request('http://localhost:3000/api/institution/data'));
  assert.equal(unauthedRes.status, 401);

  // Disallowed roles -> 403
  for (const [role, sub] of [
    ['TEACHER', TEACHER_A],
    ['STUDENT', STUDENT_A],
  ] as const) {
    const res = await getInstitutionData(
      await makeAuthedRequest('http://localhost:3000/api/institution/data', {
        role,
        sub,
        tenantId: TENANT_A,
      })
    );
    assert.equal(res.status, 403, `${role} should be forbidden`);
  }

  // Cross-tenant query/header spoofing -> 403
  const spoofQueryRes = await getInstitutionData(
    await makeAuthedRequest(`http://localhost:3000/api/institution/data?institutionId=${TENANT_B}`, {
      role: 'ADMIN',
      sub: TENANT_A,
      tenantId: TENANT_A,
    })
  );
  assert.equal(spoofQueryRes.status, 403);

  const spoofHeaderRes = await getInstitutionData(
    await makeAuthedRequest('http://localhost:3000/api/institution/data', {
      role: 'ADMIN',
      sub: TENANT_A,
      tenantId: TENANT_A,
      headers: { 'x-institution-id': TENANT_B },
    })
  );
  assert.equal(spoofHeaderRes.status, 403);

  // Restricted non-finance roles receive active class counts but redacted billing/fees
  for (const [role, sub] of [
    ['EXAM_CONTROLLER', STAFF_EXAM_CONTROLLER],
    ['ADMISSIONS', STAFF_ADMISSIONS],
  ] as const) {
    const res = await getInstitutionData(
      await makeAuthedRequest('http://localhost:3000/api/institution/data', {
        role,
        sub,
        tenantId: TENANT_A,
      })
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.stats.classesCount, 1);
    assert.equal(body.stats.classNames, 'Class 5-A');
    assert.equal(body.stats.feeCollected, null);
    assert.equal(body.stats.feeContext, null);
    assert.equal(body.institution.monthly_fee, null);
  }
});

test('GET /api/institution/data returns 503 when institutional_classes query fails (mocked DB)', async (t) => {
  await invalidateCacheAsync(`api_institution_data_${TENANT_A}`);

  installMockDbPool(t, {
    classes: [],
    students: [],
    failClassesQuery: true,
  });

  const req = await makeAuthedRequest('http://localhost:3000/api/institution/data', {
    role: 'ADMIN',
    sub: TENANT_A,
    tenantId: TENANT_A,
  });
  const res = await getInstitutionData(req);
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.equal(body.success, false);
  assert.equal(body.stats, undefined);
  assert.match(String(body.error), /Simulated institutional_classes query failure/);
});
