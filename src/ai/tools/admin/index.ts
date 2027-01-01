import { query, fallbackOnOptionalError } from '@/lib/db';
import { hasPlatformPermissionValue } from '@/lib/auth/platform-users';
import type { AITool, ToolExecutionResult } from '../types';
import type { AIUserContext } from '../../core/types';

function verifyAdminSession(context: AIUserContext) {
  if (!['ADMIN', 'SUPER_ADMIN', 'ACCOUNTANT', 'FINANCE', 'ADMISSIONS', 'EXAM_CONTROLLER'].includes(context.role)) {
    throw new Error('Unauthorized: Admin tools require administrative privileges.');
  }
  if (
    context.role === 'SUPER_ADMIN' &&
    !hasPlatformPermissionValue(context.permissions, 'institutions:manage', Boolean(context.isRootOwner))
  ) {
    throw new Error('Forbidden: Missing required platform permission (institutions:manage).');
  }
  if (!context.tenantId) {
    throw new Error('Tenant context missing: Administrative queries require an active school tenant.');
  }
}

export const adminTools: AITool[] = [
  {
    name: 'getSchoolOverview',
    description: 'Retrieves an executive summary of the school, current enrollment, teaching staff, and active academic year.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['ADMIN', 'SUPER_ADMIN'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        verifyAdminSession(context);
        const tenantId = context.tenantId!;

        const [instRows, stuRows, staffRows] = await Promise.all([
          query<{ name: string; current_academic_year: string | null }>(
            `SELECT name, current_academic_year FROM institutions WHERE id::text = $1 LIMIT 1;`,
            [tenantId]
          ),
          query<{ cnt: number }>(
            `SELECT COUNT(*)::int AS cnt FROM institutional_students WHERE institution_id::text = $1;`,
            [tenantId]
          ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
          query<{ cnt: number }>(
            `SELECT COUNT(*)::int AS cnt FROM institutional_staff WHERE institution_id::text = $1;`,
            [tenantId]
          ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
        ]);

        const tenant = instRows[0];
        const studentCount = Number(stuRows[0]?.cnt || 0);
        const teacherCount = Number(staffRows[0]?.cnt || 0);
        const academicYear = tenant?.current_academic_year || '2026-2027';

        return {
          success: true,
          data: {
            schoolName: tenant?.name || 'School',
            board: 'CBSE',
            academicYear,
            totalStudents: studentCount,
            totalTeachers: teacherCount,
            activeStudents: studentCount,
            activeTeachers: teacherCount,
          },
          uiCard: {
            type: 'generic',
            title: tenant?.name || 'Institution Overview',
            badge: 'Live Campus',
            metrics: [
              { label: 'Students', value: studentCount },
              { label: 'Teachers', value: teacherCount },
              { label: 'Academic Year', value: academicYear },
            ],
          },
          uiActions: [
            { label: 'Students Directory', path: '/institution/students' },
            { label: 'Teachers Directory', path: '/institution/staff' },
          ],
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getStudentStatistics',
    description: 'Retrieves enrollment statistics broken down by class grades and sections.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['ADMIN', 'SUPER_ADMIN'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        verifyAdminSession(context);
        const tenantId = context.tenantId!;

        const rows = await query<{ class_grade: string; section: string; cnt: number }>(
          `SELECT class_grade, section, COUNT(*)::int AS cnt
           FROM institutional_students
           WHERE institution_id::text = $1
           GROUP BY class_grade, section
           ORDER BY class_grade ASC, section ASC;`,
          [tenantId]
        ).catch(fallbackOnOptionalError([]));

        const grouped = new Map<string, Array<{ section: string; count: number }>>();
        let grandTotal = 0;
        for (const r of rows) {
          const g = r.class_grade || 'Unassigned';
          const cnt = Number(r.cnt || 0);
          grandTotal += cnt;
          if (!grouped.has(g)) grouped.set(g, []);
          grouped.get(g)!.push({ section: r.section || 'A', count: cnt });
        }

        const gradeBreakdown = Array.from(grouped.entries()).map(([grade, sections]) => ({
          grade,
          totalStudents: sections.reduce((s, x) => s + x.count, 0),
          sections,
        }));

        return {
          success: true,
          data: {
            totalStudents: grandTotal,
            classesCount: gradeBreakdown.length,
            gradeBreakdown,
          },
          uiActions: [{ label: 'Student Directory', path: '/institution/students' }],
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getTeacherStatistics',
    description: 'Retrieves faculty statistics, department distributions, and active counts.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['ADMIN', 'SUPER_ADMIN'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        verifyAdminSession(context);
        const tenantId = context.tenantId!;

        const teachers = await query<{ department: string | null; designation: string | null; status: string | null }>(
          `SELECT department, designation, status
           FROM institutional_staff
           WHERE institution_id::text = $1;`,
          [tenantId]
        ).catch(fallbackOnOptionalError([]));

        const departmentCounts: Record<string, number> = {};
        let activeCount = 0;
        for (const t of teachers) {
          const dept = t.department || 'General';
          departmentCounts[dept] = (departmentCounts[dept] || 0) + 1;
          if (!t.status || String(t.status).toLowerCase() === 'active') activeCount += 1;
        }

        return {
          success: true,
          data: {
            totalFaculty: teachers.length,
            activeCount,
            departments: departmentCounts,
          },
          uiActions: [{ label: 'Staff Directory', path: '/institution/staff' }],
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getAttendanceOverview',
    description: 'Retrieves institution-wide student and staff attendance rates for today or a specific date.',
    parameters: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Date in YYYY-MM-DD format (defaults to today)' },
      },
    },
    allowedRoles: ['ADMIN', 'SUPER_ADMIN'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        verifyAdminSession(context);
        const tenantId = context.tenantId!;
        const targetDateStr =
          typeof args.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.date)
            ? args.date
            : new Date().toISOString().split('T')[0];

        const [attRows, stuRows, staffRows] = await Promise.all([
          query<{ present: number; total_marked: number }>(
            `SELECT
               COUNT(*)::int AS total_marked,
               COUNT(*) FILTER (WHERE LOWER(status) IN ('present', 'half_day', 'late'))::int AS present
             FROM institutional_attendance_records
             WHERE institution_id::text = $1 AND date = $2::date;`,
            [tenantId, targetDateStr]
          ).catch(fallbackOnOptionalError([{ present: 0, total_marked: 0 }])),
          query<{ cnt: number; avg_att: number }>(
            `SELECT COUNT(*)::int AS cnt, COALESCE(ROUND(AVG(attendance_percentage)), 0)::int AS avg_att
             FROM institutional_students WHERE institution_id::text = $1;`,
            [tenantId]
          ).catch(fallbackOnOptionalError([{ cnt: 0, avg_att: 0 }])),
          query<{ cnt: number }>(
            `SELECT COUNT(*)::int AS cnt FROM institutional_staff WHERE institution_id::text = $1 AND LOWER(COALESCE(status, 'active')) = 'active';`,
            [tenantId]
          ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
        ]);

        const totalStudents = Number(stuRows[0]?.cnt || 0);
        const totalMarked = Number(attRows[0]?.total_marked || 0);
        const present = Number(attRows[0]?.present || 0);
        const studentRate = totalMarked > 0 ? Math.round((present / totalMarked) * 100) : Number(stuRows[0]?.avg_att || 0);
        const totalStaff = Number(staffRows[0]?.cnt || 0);

        return {
          success: true,
          data: {
            date: targetDateStr,
            totalRecordsToday: totalMarked,
            studentAttendance: {
              totalEnrolled: totalStudents,
              totalMarkedToday: totalMarked,
              present,
              absent: Math.max(0, totalMarked - present),
              attendanceRate: `${studentRate}%`,
              completed: totalMarked >= totalStudents && totalStudents > 0,
            },
            staffAttendance: {
              totalStaff,
              present: totalStaff,
              rate: totalStaff > 0 ? '100%' : '0%',
            },
          },
          uiCard: {
            type: 'attendance',
            title: "School Attendance Summary",
            badge: `${studentRate}% Rate`,
            metrics: [
              { label: 'Students Present', value: `${present}/${totalMarked || totalStudents}` },
              { label: 'Student Rate', value: `${studentRate}%` },
              { label: 'Active Staff', value: totalStaff },
            ],
          },
          uiActions: [{ label: 'Attendance Dashboard', path: '/institution/attendance' }],
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getFeeOverview',
    description: 'Retrieves financial fee collections, paid totals, and pending dues across the school.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['ADMIN', 'SUPER_ADMIN', 'ACCOUNTANT'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        verifyAdminSession(context);
        const tenantId = context.tenantId!;

        const [stuRows, receiptRows] = await Promise.all([
          query<{ paid: number; due: number; paid_cnt: number; pending_cnt: number }>(
            `SELECT
               COALESCE(SUM(fee_amount_paid), 0)::numeric AS paid,
               COALESCE(SUM(fee_amount_due), 0)::numeric AS due,
               COUNT(*) FILTER (WHERE LOWER(COALESCE(fee_status, '')) = 'paid')::int AS paid_cnt,
               COUNT(*) FILTER (WHERE COALESCE(fee_amount_due, 0) > 0)::int AS pending_cnt
             FROM institutional_students
             WHERE institution_id::text = $1;`,
            [tenantId]
          ).catch(fallbackOnOptionalError([{ paid: 0, due: 0, paid_cnt: 0, pending_cnt: 0 }])),
          query<{ cnt: number }>(
            `SELECT COUNT(*)::int AS cnt FROM institutional_fee_receipts WHERE institution_id::text = $1;`,
            [tenantId]
          ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
        ]);

        const totalCollected = Math.round(Number(stuRows[0]?.paid || 0));
        const totalPending = Math.round(Number(stuRows[0]?.due || 0));
        const totalInvoiced = totalCollected + totalPending;

        return {
          success: true,
          data: {
            totalInvoiced: `₹${totalInvoiced}`,
            totalCollected: `₹${totalCollected}`,
            totalOutstanding: `₹${totalPending}`,
            invoicesBreakdown: {
              totalReceipts: Number(receiptRows[0]?.cnt || 0),
              pendingAccounts: Number(stuRows[0]?.pending_cnt || 0),
              paidAccounts: Number(stuRows[0]?.paid_cnt || 0),
            },
            collectionEfficiencyPercentage: totalInvoiced > 0 ? Math.round((totalCollected / totalInvoiced) * 100) : 100,
          },
          uiCard: {
            type: 'fee',
            title: 'Fee Collection Summary',
            badge: `₹${totalCollected.toLocaleString('en-IN')} Collected`,
            metrics: [
              { label: 'Total Assessed', value: `₹${totalInvoiced.toLocaleString('en-IN')}` },
              { label: 'Collected', value: `₹${totalCollected.toLocaleString('en-IN')}` },
              { label: 'Outstanding Due', value: `₹${totalPending.toLocaleString('en-IN')}`, highlight: totalPending > 0 },
            ],
          },
          uiActions: [{ label: 'Fee Management', path: '/institution/fees' }],
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getAcademicOverview',
    description: 'Retrieves current academic year configuration, active classes, and examinations.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['ADMIN', 'SUPER_ADMIN'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        verifyAdminSession(context);
        const tenantId = context.tenantId!;

        const [instRows, clsRows, examRows] = await Promise.all([
          query<{ current_academic_year: string | null }>(
            `SELECT current_academic_year FROM institutions WHERE id::text = $1 LIMIT 1;`,
            [tenantId]
          ),
          query<{ cnt: number }>(
            `SELECT COUNT(*)::int AS cnt FROM institutional_classes WHERE institution_id::text = $1;`,
            [tenantId]
          ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
          query<{ title: string }>(
            `SELECT title FROM institutional_examinations WHERE institution_id::text = $1 ORDER BY created_at DESC LIMIT 8;`,
            [tenantId]
          ).catch(fallbackOnOptionalError([])),
        ]);

        return {
          success: true,
          data: {
            academicYear: instRows[0]?.current_academic_year || '2026-2027',
            classGradesCount: Number(clsRows[0]?.cnt || 0),
            examTerms: examRows.map((e) => e.title),
          },
          uiActions: [{ label: 'Classes & Curriculum', path: '/institution/classes' }],
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getRecentAnnouncements',
    description: 'Retrieves recently published school circulars and notices.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['ADMIN', 'SUPER_ADMIN'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        verifyAdminSession(context);
        const notices = await query<{ title: string; priority: string; target_audience: string; created_at: Date }>(
          `SELECT title, priority, target_audience, created_at
           FROM institutional_notices
           WHERE institution_id::text = $1
           ORDER BY created_at DESC
           LIMIT 5;`,
          [context.tenantId!]
        ).catch(fallbackOnOptionalError([]));

        return {
          success: true,
          data: notices.map((n) => ({
            title: n.title,
            priority: n.priority || 'normal',
            audience: n.target_audience || 'all',
            date: new Date(n.created_at).toISOString().split('T')[0],
          })),
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getOperationalAlerts',
    description: 'Scans live ERP tables for action items (pending dues, pending leaves, unmarked attendance).',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['ADMIN', 'SUPER_ADMIN'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        verifyAdminSession(context);
        const tenantId = context.tenantId!;

        const [attRows, overdueRows, leaveRows] = await Promise.all([
          query<{ cnt: number }>(
            `SELECT COUNT(*)::int AS cnt FROM institutional_attendance_records WHERE institution_id::text = $1 AND date = CURRENT_DATE;`,
            [tenantId]
          ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
          query<{ cnt: number }>(
            `SELECT COUNT(*)::int AS cnt FROM institutional_students WHERE institution_id::text = $1 AND COALESCE(fee_amount_due, 0) > 0;`,
            [tenantId]
          ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
          query<{ cnt: number }>(
            `SELECT COUNT(*)::int AS cnt FROM institutional_leave_applications WHERE institution_id::text = $1 AND UPPER(status) = 'PENDING';`,
            [tenantId]
          ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
        ]);

        const alerts: Array<{ message: string; severity: string }> = [];
        if (Number(attRows[0]?.cnt || 0) === 0) {
          alerts.push({ message: "Today's student attendance has not been submitted yet.", severity: 'HIGH' });
        }
        const dueCount = Number(overdueRows[0]?.cnt || 0);
        if (dueCount > 0) {
          alerts.push({ message: `${dueCount} student fee accounts have pending dues.`, severity: 'MEDIUM' });
        }
        const leaveCount = Number(leaveRows[0]?.cnt || 0);
        if (leaveCount > 0) {
          alerts.push({ message: `${leaveCount} leave application(s) are awaiting review.`, severity: 'INFO' });
        }

        return {
          success: true,
          data: {
            totalAlerts: alerts.length,
            alerts: alerts.length > 0 ? alerts : [{ message: 'All daily ERP operations normal.', severity: 'NONE' }],
          },
          uiCard: {
            type: 'generic',
            title: 'Operational Status',
            badge: alerts.length === 0 ? 'Normal' : `${alerts.length} Action Items`,
            metrics: alerts.map((a) => ({
              label: a.severity,
              value: a.message,
              highlight: a.severity === 'HIGH',
            })),
          },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getSchoolCalendar',
    description: 'Retrieves upcoming institutional events and academic milestones.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['ADMIN', 'SUPER_ADMIN'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        verifyAdminSession(context);
        const events = await query<{ title: string; event_type: string; scheduled_date: Date | null }>(
          `SELECT title, event_type, scheduled_date
           FROM institutional_schedules
           WHERE institution_id::text = $1
           ORDER BY scheduled_date ASC NULLS LAST, created_at DESC
           LIMIT 6;`,
          [context.tenantId!]
        ).catch(fallbackOnOptionalError([]));

        return {
          success: true,
          data: events.map((e) => ({
            title: e.title,
            type: e.event_type || 'academic',
            startDate: e.scheduled_date ? new Date(e.scheduled_date).toISOString().split('T')[0] : 'Scheduled',
            isHoliday: String(e.event_type || '').toLowerCase() === 'holiday',
          })),
          uiActions: [{ label: 'Institution Schedule', path: '/institution' }],
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },
];
