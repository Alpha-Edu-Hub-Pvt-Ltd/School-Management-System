import { query, fallbackOnOptionalError } from '@/lib/db';
import type {
  AIUserContext,
  AIDashboardContext,
  StudentDashboardContext,
  TeacherDashboardContext,
  ParentDashboardContext,
  AdminDashboardContext,
  SuperAdminDashboardContext,
} from './types';

function getTodayWeekdayName(): string {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[new Date().getDay()] || 'Monday';
}

/**
 * Builds lightweight, strictly tenant-isolated dashboard context for Alpha AI Copilot
 * backed by live institutional_* PostgreSQL tables.
 */
export async function buildAIDashboardContext(
  userContext: AIUserContext
): Promise<AIDashboardContext> {
  const { userId, tenantId, role, currentPath } = userContext;

  const baseContext: AIDashboardContext = {
    role,
    user: {
      id: userId,
      name: userContext.name || 'User',
      email: userContext.email || '',
      role,
    },
    tenant: null,
    academicYear: null,
    currentPath: currentPath || '/',
  };

  try {
    if (tenantId) {
      const instRows = await query<{
        id: string;
        name: string;
        slug: string;
        current_academic_year: string | null;
      }>(
        `SELECT id, name, slug, current_academic_year
         FROM institutions
         WHERE id::text = $1
         LIMIT 1;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([]));

      const inst = instRows[0];
      if (inst) {
        baseContext.tenant = {
          id: inst.id,
          name: inst.name,
          board: 'CBSE',
          slug: inst.slug,
        };
        baseContext.academicYear = inst.current_academic_year || '2026-2027';
      }
    }

    switch (role) {
      case 'STUDENT': {
        if (!tenantId) break;
        baseContext.student = await buildStudentContext(userId, tenantId, userContext.email);
        break;
      }
      case 'TEACHER': {
        if (!tenantId) break;
        baseContext.teacher = await buildTeacherContext(userId, tenantId, userContext.email);
        break;
      }
      case 'PARENT': {
        if (!tenantId) break;
        baseContext.parent = await buildParentContext(userContext.email || userId, tenantId);
        break;
      }
      case 'ADMIN':
      case 'ACCOUNTANT':
      case 'FINANCE':
      case 'ADMISSIONS':
      case 'EXAM_CONTROLLER': {
        if (!tenantId) break;
        baseContext.admin = await buildAdminContext(tenantId, baseContext.tenant?.name || 'School');
        break;
      }
      case 'SUPER_ADMIN': {
        const canSeeTenants =
          Boolean(userContext.isRootOwner) ||
          userContext.permissions.includes('institutions:manage') ||
          userContext.permissions.includes('onboarding:manage');
        if (canSeeTenants) {
          baseContext.superAdmin = await buildSuperAdminContext();
        }
        break;
      }
      default:
        break;
    }
  } catch (error) {
    console.error('[AI CONTEXT BUILDER ERROR]: Failed to assemble full dashboard context', error);
  }

  return baseContext;
}

async function buildStudentContext(
  userId: string,
  tenantId: string,
  email?: string
): Promise<StudentDashboardContext> {
  const [stuRows, examRows, noticeRows] = await Promise.all([
    query<{
      id: string;
      student_code: string | null;
      roll_number: string | null;
      class_grade: string | null;
      section: string | null;
      attendance_percentage: number | string | null;
    }>(
      `SELECT id, student_code, roll_number, class_grade, section, attendance_percentage
       FROM institutional_students
       WHERE institution_id::text = $1
         AND (id::text = $2 OR LOWER(COALESCE(email, '')) = LOWER($3))
       LIMIT 1;`,
      [tenantId, userId, email || '']
    ).catch(fallbackOnOptionalError([])),
    query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM institutional_examinations
       WHERE institution_id::text = $1
         AND COALESCE(end_date, CURRENT_DATE) >= CURRENT_DATE
         AND LOWER(status) IN ('published', 'scheduled', 'active');`,
      [tenantId]
    ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
    query<{ title: string; priority: string; created_at: Date }>(
      `SELECT title, priority, created_at
       FROM institutional_notices
       WHERE institution_id::text = $1
         AND LOWER(COALESCE(target_audience, 'all')) IN ('all', 'students')
       ORDER BY created_at DESC
       LIMIT 3;`,
      [tenantId]
    ).catch(fallbackOnOptionalError([])),
  ]);

  const student = stuRows[0];
  if (!student) {
    return {
      admissionNumber: 'N/A',
      classGrade: 'N/A',
      section: 'N/A',
      attendanceSummary: { totalWorkingDays: 0, presentDays: 0, attendancePercentage: 0 },
      pendingAssignmentsCount: 0,
      upcomingExamsCount: Number(examRows[0]?.cnt || 0),
      recentAnnouncements: noticeRows.map((n) => ({
        title: n.title,
        date: new Date(n.created_at).toISOString().split('T')[0],
        priority: n.priority || 'normal',
      })),
    };
  }

  const parsedRoll = student.roll_number ? parseInt(String(student.roll_number), 10) : NaN;
  const pct = Math.round(Number(student.attendance_percentage ?? 0));
  return {
    admissionNumber: student.student_code || 'N/A',
    rollNumber: Number.isNaN(parsedRoll) ? null : parsedRoll,
    classGrade: student.class_grade || 'N/A',
    section: student.section || 'N/A',
    attendanceSummary: {
      totalWorkingDays: 0,
      presentDays: 0,
      attendancePercentage: pct,
    },
    pendingAssignmentsCount: 0,
    upcomingExamsCount: Number(examRows[0]?.cnt || 0),
    recentAnnouncements: noticeRows.map((n) => ({
      title: n.title,
      date: new Date(n.created_at).toISOString().split('T')[0],
      priority: n.priority || 'normal',
    })),
  };
}

async function buildTeacherContext(
  userId: string,
  tenantId: string,
  email?: string
): Promise<TeacherDashboardContext> {
  const staffRows = await query<{
    id: string;
    staff_code: string | null;
    department: string | null;
    designation: string | null;
    academic_duties: any;
  }>(
    `SELECT id, staff_code, department, designation, academic_duties
     FROM institutional_staff
     WHERE institution_id::text = $1
       AND (id::text = $2 OR LOWER(COALESCE(email, '')) = LOWER($3))
     LIMIT 1;`,
    [tenantId, userId, email || '']
  ).catch(fallbackOnOptionalError([]));

  const staff = staffRows[0];
  const todayDay = getTodayWeekdayName();

  const [todayClasses, recentNotices] = await Promise.all([
    staff
      ? query<{ id: string }>(
          `SELECT id FROM institutional_timetable_master
           WHERE institution_id::text = $1
             AND teacher_id::text = $2
             AND LOWER(day_of_week) = LOWER($3);`,
          [tenantId, staff.id, todayDay]
        ).catch(fallbackOnOptionalError([]))
      : Promise.resolve([]),
    query<{ title: string; created_at: Date }>(
      `SELECT title, created_at
       FROM institutional_notices
       WHERE institution_id::text = $1
         AND LOWER(COALESCE(target_audience, 'all')) IN ('all', 'teachers', 'staff', 'faculty')
       ORDER BY created_at DESC
       LIMIT 3;`,
      [tenantId]
    ).catch(fallbackOnOptionalError([])),
  ]);

  if (!staff) {
    return {
      employeeId: 'N/A',
      department: 'General',
      designation: 'Teacher',
      assignedClasses: [],
      todaysClassesCount: 0,
      attendanceStatus: 'Active',
      pendingAssignmentsCount: 0,
      recentAnnouncements: recentNotices.map((n) => ({
        title: n.title,
        date: new Date(n.created_at).toISOString().split('T')[0],
      })),
    };
  }

  const duties = typeof staff.academic_duties === 'string'
    ? JSON.parse(staff.academic_duties || '{}')
    : (staff.academic_duties || {});
  const classesTaught: string[] = Array.isArray(duties.classes_taught) ? duties.classes_taught : [];
  const subjectsTaught: string[] = Array.isArray(duties.subjectsTaught || duties.subjects)
    ? (duties.subjectsTaught || duties.subjects)
    : [];

  return {
    employeeId: staff.staff_code || 'N/A',
    department: staff.department || 'General',
    designation: staff.designation || 'Teacher',
    assignedClasses: classesTaught.map((c) => ({
      className: c,
      sectionName: '',
      subject: subjectsTaught[0] || staff.department || 'Subject',
    })),
    todaysClassesCount: todayClasses.length,
    attendanceStatus: 'Active',
    pendingAssignmentsCount: 0,
    recentAnnouncements: recentNotices.map((n) => ({
      title: n.title,
      date: new Date(n.created_at).toISOString().split('T')[0],
    })),
  };
}

async function buildParentContext(
  parentIdentifier: string,
  tenantId: string
): Promise<ParentDashboardContext> {
  const [childrenRows, noticeRows] = await Promise.all([
    query<{
      id: string;
      full_name: string;
      class_grade: string | null;
      section: string | null;
      attendance_percentage: number | string | null;
      fee_amount_due: number | string | null;
    }>(
      `SELECT id, full_name, class_grade, section, attendance_percentage, fee_amount_due
       FROM institutional_students
       WHERE institution_id::text = $1
         AND (LOWER(COALESCE(parent_email, '')) = LOWER($2) OR id::text = $2)
       LIMIT 5;`,
      [tenantId, parentIdentifier]
    ).catch(fallbackOnOptionalError([])),
    query<{ title: string; created_at: Date }>(
      `SELECT title, created_at
       FROM institutional_notices
       WHERE institution_id::text = $1
         AND LOWER(COALESCE(target_audience, 'all')) IN ('all', 'parents')
       ORDER BY created_at DESC
       LIMIT 3;`,
      [tenantId]
    ).catch(fallbackOnOptionalError([])),
  ]);

  return {
    children: childrenRows.map((c) => ({
      id: c.id,
      name: c.full_name,
      className: c.class_grade || 'Class',
      sectionName: c.section || 'A',
      attendancePercentage: Math.round(Number(c.attendance_percentage ?? 0)),
      pendingFeeInvoicesCount: Number(c.fee_amount_due || 0) > 0 ? 1 : 0,
    })),
    recentNotices: noticeRows.map((n) => ({
      title: n.title,
      date: new Date(n.created_at).toISOString().split('T')[0],
    })),
  };
}

async function buildAdminContext(
  tenantId: string,
  schoolName: string
): Promise<AdminDashboardContext> {
  const [stuCountRows, staffCountRows, todayAttRows, overdueRows] = await Promise.all([
    query<{ cnt: number; avg_att: number }>(
      `SELECT COUNT(*)::int AS cnt, COALESCE(ROUND(AVG(attendance_percentage)), 0)::int AS avg_att
       FROM institutional_students
       WHERE institution_id::text = $1;`,
      [tenantId]
    ).catch(fallbackOnOptionalError([{ cnt: 0, avg_att: 0 }])),
    query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM institutional_staff
       WHERE institution_id::text = $1;`,
      [tenantId]
    ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
    query<{ total_marked: number; present_cnt: number }>(
      `SELECT
         COUNT(*)::int AS total_marked,
         COUNT(*) FILTER (WHERE LOWER(status) IN ('present', 'half_day', 'late'))::int AS present_cnt
       FROM institutional_attendance_records
       WHERE institution_id::text = $1 AND date = CURRENT_DATE;`,
      [tenantId]
    ).catch(fallbackOnOptionalError([{ total_marked: 0, present_cnt: 0 }])),
    query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM institutional_students
       WHERE institution_id::text = $1
         AND COALESCE(fee_amount_due, 0) > 0
         AND LOWER(COALESCE(fee_status, '')) IN ('pending', 'overdue');`,
      [tenantId]
    ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
  ]);

  const studentCount = Number(stuCountRows[0]?.cnt || 0);
  const teacherCount = Number(staffCountRows[0]?.cnt || 0);
  const todayMarked = Number(todayAttRows[0]?.total_marked || 0);
  const todayPresent = Number(todayAttRows[0]?.present_cnt || 0);
  const rate =
    todayMarked > 0
      ? Math.round((todayPresent / todayMarked) * 100)
      : Number(stuCountRows[0]?.avg_att || 0);
  const overdueInvoicesCount = Number(overdueRows[0]?.cnt || 0);

  const operationalAlerts: AdminDashboardContext['operationalAlerts'] = [];
  if (overdueInvoicesCount > 0) {
    operationalAlerts.push({
      message: `${overdueInvoicesCount} student fee accounts have pending dues.`,
      severity: 'warning',
    });
  }
  if (todayMarked === 0 && studentCount > 0) {
    operationalAlerts.push({
      message: "Today's student attendance has not been recorded yet.",
      severity: 'info',
    });
  }

  return {
    schoolName,
    studentCount,
    teacherCount,
    attendanceSummary: {
      todayTotalMarked: todayMarked,
      todayPresent,
      studentAttendanceRate: rate,
    },
    operationalAlerts,
  };
}

async function buildSuperAdminContext(): Promise<SuperAdminDashboardContext> {
  const rows = await query<{ total: number; active: number; pending: number }>(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE LOWER(status) = 'active')::int AS active,
       COUNT(*) FILTER (WHERE LOWER(status) = 'pending')::int AS pending
     FROM institutions;`
  ).catch(fallbackOnOptionalError([{ total: 0, active: 0, pending: 0 }]));

  return {
    totalTenants: Number(rows[0]?.total || 0),
    activeTenants: Number(rows[0]?.active || 0),
    pendingApplications: Number(rows[0]?.pending || 0),
  };
}
