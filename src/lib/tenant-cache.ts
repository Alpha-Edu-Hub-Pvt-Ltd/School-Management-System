import { query, fallbackOnOptionalError } from '@/lib/db';

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  staleUntil: number;
  isRevalidating?: boolean;
}

const store = new Map<string, CacheEntry<unknown>>();
const DEFAULT_TTL_MS = 60 * 1000;
const DEFAULT_STALE_TTL_MS = 5 * 60 * 1000;

/**
 * High-performance Tenant-isolated Cache with Stale-While-Revalidate (SWR).
 */
export async function getOrSetTenantCache<T>(
  tenantId: string,
  category: string,
  fetcher: () => Promise<T>,
  ttlMs: number = DEFAULT_TTL_MS,
  staleTtlMs: number = DEFAULT_STALE_TTL_MS
): Promise<T> {
  if (!tenantId) {
    throw new Error('Tenant isolation security check failed: tenantId required for cache access');
  }

  const cacheKey = `${tenantId}:${category}`;
  const now = Date.now();
  const cached = store.get(cacheKey) as CacheEntry<T> | undefined;

  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  if (cached && cached.staleUntil > now) {
    if (!cached.isRevalidating) {
      cached.isRevalidating = true;
      fetcher()
        .then((fresh) => {
          store.set(cacheKey, {
            data: fresh,
            expiresAt: Date.now() + ttlMs,
            staleUntil: Date.now() + staleTtlMs,
            isRevalidating: false,
          });
        })
        .catch((err) => {
          if (cached) cached.isRevalidating = false;
          console.warn(
            `[CACHE-REVALIDATE-WARN] Background revalidation failed for ${cacheKey}:`,
            err?.message || err
          );
        });
    }
    return cached.data;
  }

  const freshData = await fetcher();
  store.set(cacheKey, {
    data: freshData,
    expiresAt: now + ttlMs,
    staleUntil: now + staleTtlMs,
    isRevalidating: false,
  });

  return freshData;
}

/**
 * Invalidate cache for a specific tenant and category, or globally across categories.
 */
export function invalidateTenantCache(tenantId?: string, category?: string) {
  if (!tenantId) {
    if (!category || category === 'all') {
      store.clear();
    } else {
      store.forEach((_, key) => {
        if (key.includes(`:${category}`) || key.endsWith(`:${category}`)) {
          store.delete(key);
        }
      });
    }
    return;
  }

  if (!category || category === 'all') {
    const prefix = `${tenantId}:`;
    store.forEach((_, key) => {
      if (key.startsWith(prefix)) {
        store.delete(key);
      }
    });
  } else {
    const prefix = `${tenantId}:${category}`;
    store.forEach((_, key) => {
      if (key === prefix || key.startsWith(`${prefix}:`)) {
        store.delete(key);
      }
    });
  }
}

export async function getCachedAdminDashboardData(tenantId: string) {
  return getOrSetTenantCache(tenantId, 'dashboard', async () => {
    const todayStr = new Date().toISOString().split('T')[0];

    const [students, staff, attendance, fees, notices, audits, classes] = await Promise.all([
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM institutional_students WHERE institution_id::text = $1 AND deleted_at IS NULL;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM institutional_staff WHERE institution_id::text = $1 AND LOWER(COALESCE(status, 'active')) <> 'archived';`,
        [tenantId]
      ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
      query<{ status: string }>(
        `SELECT status FROM institutional_attendance_records WHERE institution_id::text = $1 AND date = $2::date;`,
        [tenantId, todayStr]
      ).catch(fallbackOnOptionalError([])),
      query<{ paid: string; due: string }>(
        `SELECT COALESCE(SUM(fee_amount_paid), 0)::text AS paid,
                COALESCE(SUM(fee_amount_due), 0)::text AS due
         FROM institutional_students
         WHERE institution_id::text = $1 AND deleted_at IS NULL;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([{ paid: '0', due: '0' }])),
      query(
        `SELECT id::text, title, content, priority, audience AS "targetAudience", created_at AS "publishedAt"
         FROM institutional_notices
         WHERE institution_id::text = $1
         ORDER BY created_at DESC
         LIMIT 6;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id::text, action, resource_type AS "entityType", resource_id AS "entityId",
                actor_email AS "actorEmail", created_at AS "createdAt"
         FROM audit_logs
         ORDER BY created_at DESC
         LIMIT 8;`
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id::text, class_grade AS "classGradeName", section AS name
         FROM institutional_classes
         WHERE institution_id::text = $1
         ORDER BY class_grade ASC, section ASC;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const paidAmount = parseFloat(fees[0]?.paid || '0');
    const balanceAmount = parseFloat(fees[0]?.due || '0');

    return {
      studentCount: Number(students[0]?.cnt || 0),
      staffCount: Number(staff[0]?.cnt || 0),
      todayAttendance: attendance,
      feeSummary: {
        netAmount: paidAmount + balanceAmount,
        paidAmount,
        balanceAmount,
      },
      notices,
      audits,
      classes,
    };
  });
}

export async function getCachedAdminStudents(
  tenantId: string,
  page: number = 1,
  pageSize: number = 50
) {
  return getOrSetTenantCache(tenantId, `students:p${page}:${pageSize}`, async () => {
    const safePage = Math.max(1, page);
    const safeSize = Math.min(200, Math.max(1, pageSize));
    const offset = (safePage - 1) * safeSize;

    const [rows, countRows] = await Promise.all([
      query(
        `SELECT id::text, student_code AS "admissionNumber",
                COALESCE(full_name, CONCAT_WS(' ', first_name, last_name)) AS "fullName",
                student_email AS email, class_grade AS "classGrade", section,
                roll_number AS "rollNumber", fee_status AS "feeStatus",
                attendance_percentage AS "attendancePercentage", status
         FROM institutional_students
         WHERE institution_id::text = $1 AND deleted_at IS NULL
         ORDER BY class_grade ASC NULLS LAST, section ASC NULLS LAST, full_name ASC NULLS LAST
         LIMIT $2 OFFSET $3;`,
        [tenantId, safeSize, offset]
      ),
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM institutional_students WHERE institution_id::text = $1 AND deleted_at IS NULL;`,
        [tenantId]
      ),
    ]);

    return {
      students: rows,
      total: Number(countRows[0]?.cnt || 0),
      page: safePage,
      pageSize: safeSize,
    };
  });
}

export async function getCachedAdminTeachers(tenantId: string) {
  return getOrSetTenantCache(tenantId, 'teachers', async () => {
    return query(
      `SELECT id::text, COALESCE(staff_code, employee_id) AS "employeeCode",
              COALESCE(full_name, CONCAT_WS(' ', first_name, last_name)) AS "fullName",
              email, phone, role, department, designation,
              assigned_grade AS "assignedGrade", assigned_section AS "assignedSection",
              assigned_subject AS "assignedSubject", status
       FROM institutional_staff
       WHERE institution_id::text = $1
         AND LOWER(COALESCE(status, 'active')) <> 'archived'
       ORDER BY COALESCE(full_name, first_name) ASC;`,
      [tenantId]
    ).catch(fallbackOnOptionalError([]));
  });
}

export async function getCachedAdminFees(tenantId: string) {
  return getOrSetTenantCache(tenantId, 'fees', async () => {
    const [summaryRows, receipts] = await Promise.all([
      query<{ total_paid: string; total_due: string }>(
        `SELECT COALESCE(SUM(fee_amount_paid), 0)::text AS total_paid,
                COALESCE(SUM(fee_amount_due), 0)::text AS total_due
         FROM institutional_students
         WHERE institution_id::text = $1 AND deleted_at IS NULL;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([{ total_paid: '0', total_due: '0' }])),
      query(
        `SELECT id::text, receipt_number AS "receiptNumber", student_name AS "studentName",
                amount_paid AS "amountPaid", payment_mode AS "paymentMode",
                payment_date AS "paymentDate", status
         FROM institutional_fee_receipts
         WHERE institution_id::text = $1
         ORDER BY payment_date DESC NULLS LAST, created_at DESC
         LIMIT 50;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    return {
      totalCollected: parseFloat(summaryRows[0]?.total_paid || '0'),
      totalPending: parseFloat(summaryRows[0]?.total_due || '0'),
      receipts,
    };
  });
}

export async function getCachedAdminAcademics(tenantId: string) {
  return getOrSetTenantCache(tenantId, 'academics', async () => {
    const [classes, exams, timetable] = await Promise.all([
      query(
        `SELECT id::text, class_grade AS "classGrade", section, class_label AS "classLabel", academic_year AS "academicYear"
         FROM institutional_classes
         WHERE institution_id::text = $1
         ORDER BY class_grade ASC, section ASC;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id::text, title, exam_type AS "examType", status, start_date AS "startDate", end_date AS "endDate"
         FROM institutional_examinations
         WHERE institution_id::text = $1
         ORDER BY created_at DESC
         LIMIT 15;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id::text, grade, section, day_of_week AS "dayOfWeek", period_number AS "periodNumber", subject, teacher_name AS "teacherName"
         FROM institutional_timetable_master
         WHERE institution_id::text = $1
         ORDER BY grade ASC, section ASC, period_number ASC
         LIMIT 100;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    return { classes, exams, timetable };
  });
}

export async function getCachedTeacherDashboard(tenantId: string, userId: string) {
  return getOrSetTenantCache(tenantId, `teacher:${userId}:dash`, async () => {
    const [staffRows, scheduleRows, notices] = await Promise.all([
      query(
        `SELECT id::text, COALESCE(full_name, CONCAT_WS(' ', first_name, last_name)) AS "fullName",
                assigned_grade AS "assignedGrade", assigned_section AS "assignedSection",
                assigned_subject AS "assignedSubject"
         FROM institutional_staff
         WHERE institution_id::text = $1 AND id::text = $2
         LIMIT 1;`,
        [tenantId, userId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id::text, grade, section, day_of_week AS "dayOfWeek", period_number AS "periodNumber",
                start_time AS "startTime", end_time AS "endTime", subject
         FROM institutional_timetable_master
         WHERE institution_id::text = $1 AND teacher_id::text = $2
         ORDER BY period_number ASC;`,
        [tenantId, userId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id::text, title, content, priority, created_at AS "publishedAt"
         FROM institutional_notices
         WHERE institution_id::text = $1
         ORDER BY created_at DESC
         LIMIT 5;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    return {
      profile: staffRows[0] || null,
      schedule: scheduleRows,
      notices,
    };
  });
}

export async function getCachedUserProfileWithProfiles(userId: string) {
  return getOrSetTenantCache(
    'global',
    `user:${userId}:profile`,
    async () => {
      const [platformRows, staffRows] = await Promise.all([
        query(
          `SELECT id::text, full_name AS "fullName", email, role, status
           FROM platform_users
           WHERE id::text = $1
           LIMIT 1;`,
          [userId]
        ).catch(fallbackOnOptionalError([])),
        query(
          `SELECT id::text, institution_id::text AS "institutionId",
                  COALESCE(full_name, CONCAT_WS(' ', first_name, last_name)) AS "fullName",
                  email, role, status
           FROM institutional_staff
           WHERE id::text = $1
           LIMIT 1;`,
          [userId]
        ).catch(fallbackOnOptionalError([])),
      ]);

      return {
        user: platformRows[0] || staffRows[0] || null,
        staffProfile: staffRows[0] || null,
      };
    },
    2 * 60 * 1000
  );
}

export async function getCachedTenantSubjects(tenantId: string) {
  return getOrSetTenantCache(
    tenantId,
    'subjects',
    async () => {
      return query(
        `SELECT DISTINCT subject AS name
         FROM institutional_timetable_master
         WHERE institution_id::text = $1 AND is_break = false AND subject IS NOT NULL
         ORDER BY subject ASC;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([]));
    },
    10 * 60 * 1000
  );
}

export async function getCachedTenantNotices(tenantId: string, take?: number) {
  return getOrSetTenantCache(
    tenantId,
    `notices:${take ?? 'all'}`,
    async () => {
      const limitClause = take ? `LIMIT ${Math.max(1, Math.min(100, Math.floor(take)))}` : '';
      return query(
        `SELECT id::text, title, content, priority, audience, author_name AS "authorName", created_at AS "publishedAt"
         FROM institutional_notices
         WHERE institution_id::text = $1
         ORDER BY created_at DESC
         ${limitClause};`,
        [tenantId]
      ).catch(fallbackOnOptionalError([]));
    },
    3 * 60 * 1000,
    15 * 60 * 1000
  );
}

export async function getCachedTenantHolidays(tenantId: string, take: number = 6) {
  return getOrSetTenantCache(
    tenantId,
    `holidays:${take}`,
    async () => {
      const safeTake = Math.max(1, Math.min(50, Math.floor(take)));
      return query(
        `SELECT id::text, title, description, event_date AS date, category
         FROM institutional_schedules
         WHERE institution_id::text = $1 AND LOWER(COALESCE(category, '')) = 'holiday'
         ORDER BY event_date ASC
         LIMIT $2;`,
        [tenantId, safeTake]
      ).catch(fallbackOnOptionalError([]));
    },
    10 * 60 * 1000,
    60 * 60 * 1000
  );
}

export async function getCachedTenantEvents(tenantId: string, take: number = 6) {
  return getOrSetTenantCache(
    tenantId,
    `events:${take}`,
    async () => {
      const safeTake = Math.max(1, Math.min(50, Math.floor(take)));
      return query(
        `SELECT id::text, title, description, event_date AS "eventDate", category
         FROM institutional_schedules
         WHERE institution_id::text = $1
         ORDER BY event_date ASC
         LIMIT $2;`,
        [tenantId, safeTake]
      ).catch(fallbackOnOptionalError([]));
    },
    10 * 60 * 1000,
    60 * 60 * 1000
  );
}

export async function getCachedTenantEmergencyContacts(tenantId: string, take: number = 8) {
  return getOrSetTenantCache(
    tenantId,
    `contacts:${take}`,
    async () => {
      const safeTake = Math.max(1, Math.min(50, Math.floor(take)));
      return query(
        `SELECT id::text, COALESCE(full_name, CONCAT_WS(' ', first_name, last_name)) AS name,
                designation AS role, phone, email
         FROM institutional_staff
         WHERE institution_id::text = $1 AND phone IS NOT NULL AND status = 'active'
         ORDER BY created_at ASC
         LIMIT $2;`,
        [tenantId, safeTake]
      ).catch(fallbackOnOptionalError([]));
    },
    10 * 60 * 1000,
    60 * 60 * 1000
  );
}
