import { query, fallbackOnOptionalError } from '@/lib/db';
import { hasPlatformPermissionValue } from '@/lib/auth/platform-users';
import type { AITool, ToolExecutionResult } from '../types';
import type { AIUserContext } from '../../core/types';

async function getAuthenticatedTeacherProfile(context: AIUserContext) {
  if (context.role !== 'TEACHER' && context.role !== 'ADMIN' && context.role !== 'SUPER_ADMIN') {
    throw new Error('Unauthorized: Teacher tools require an authenticated faculty session.');
  }
  if (
    context.role === 'SUPER_ADMIN' &&
    !hasPlatformPermissionValue(context.permissions, 'institutions:manage', Boolean(context.isRootOwner))
  ) {
    throw new Error('Forbidden: Missing required platform permission (institutions:manage).');
  }

  const rows = await query<{
    id: string;
    institution_id: string;
    staff_code: string | null;
    full_name: string;
    email: string | null;
    department: string | null;
    designation: string | null;
    academic_duties: any;
  }>(
    `SELECT id, institution_id, staff_code, full_name, email, department, designation, academic_duties
     FROM institutional_staff
     WHERE institution_id::text = $1
       AND (id::text = $2 OR LOWER(COALESCE(email, '')) = LOWER($3))
     LIMIT 1;`,
    [context.tenantId!, context.userId, context.email || '']
  );

  const profile = rows[0];
  if (!profile) {
    throw new Error('Teacher faculty record not found in this institution.');
  }
  return profile;
}

function getTodayWeekdayName(): string {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[new Date().getDay()] || 'Monday';
}

export const teacherTools: AITool[] = [
  {
    name: 'getMyClasses',
    description: 'Retrieves classes, sections, and subjects assigned to the authenticated teacher.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['TEACHER'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        const teacher = await getAuthenticatedTeacherProfile(context);
        const timetableRows = await query<{
          class_id: string | null;
          class_name: string;
          grade: string | null;
          section: string | null;
          subject: string;
        }>(
          `SELECT DISTINCT class_id, class_name, grade, section, subject
           FROM institutional_timetable_master
           WHERE institution_id::text = $1 AND teacher_id::text = $2
           LIMIT 12;`,
          [context.tenantId!, teacher.id]
        ).catch(fallbackOnOptionalError([]));

        const duties = typeof teacher.academic_duties === 'string'
          ? JSON.parse(teacher.academic_duties || '{}')
          : (teacher.academic_duties || {});
        const classesTaught: string[] = Array.isArray(duties.classes_taught) ? duties.classes_taught : [];

        const assigned = timetableRows.length > 0
          ? timetableRows.map((cs) => ({
              sectionId: cs.class_id || cs.class_name,
              className: cs.grade || cs.class_name,
              sectionName: cs.section || '',
              subject: cs.subject,
              isClassTeacher: duties.homeroomClass === cs.class_name,
            }))
          : classesTaught.map((c) => ({
              sectionId: c,
              className: c,
              sectionName: '',
              subject: teacher.department || 'General',
              isClassTeacher: duties.homeroomClass === c,
            }));

        return {
          success: true,
          data: {
            employeeId: teacher.staff_code || 'N/A',
            department: teacher.department || 'General',
            totalAssignedClasses: assigned.length,
            classes: assigned,
          },
          uiCard: {
            type: 'generic',
            title: 'My Assigned Classes',
            badge: `${assigned.length} Classes`,
            metrics: assigned.slice(0, 4).map((c) => ({
              label: c.sectionName ? `${c.className}-${c.sectionName}` : c.className,
              value: c.subject,
            })),
          },
          uiActions: [{ label: 'View Teacher Portal', path: '/teacher' }],
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getClassStudents',
    description: 'Lists enrolled students in the school or filtered by class grade.',
    parameters: {
      type: 'object',
      properties: {
        sectionId: { type: 'string', description: 'Optional class grade or section label to filter' },
      },
    },
    allowedRoles: ['TEACHER'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        await getAuthenticatedTeacherProfile(context);
        const filterStr = String(args.sectionId || '').trim();
        const students = await query<{
          id: string;
          full_name: string;
          student_code: string | null;
          roll_number: string | null;
          class_grade: string | null;
          section: string | null;
        }>(
          filterStr
            ? `SELECT id, full_name, student_code, roll_number, class_grade, section
               FROM institutional_students
               WHERE institution_id::text = $1
                 AND (CONCAT(class_grade, '-', section) ILIKE $2 OR class_grade ILIKE $2)
               ORDER BY roll_number ASC NULLS LAST, full_name ASC
               LIMIT 40;`
            : `SELECT id, full_name, student_code, roll_number, class_grade, section
               FROM institutional_students
               WHERE institution_id::text = $1
               ORDER BY class_grade ASC, roll_number ASC NULLS LAST
               LIMIT 40;`,
          filterStr ? [context.tenantId!, `%${filterStr}%`] : [context.tenantId!]
        );

        return {
          success: true,
          data: {
            totalEnrolled: students.length,
            students: students.map((s) => ({
              id: s.id,
              name: s.full_name,
              admissionNumber: s.student_code,
              rollNumber: s.roll_number,
              className: `${s.class_grade || ''}-${s.section || ''}`,
            })),
          },
          uiActions: [{ label: 'Class List', path: '/teacher' }],
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getClassAttendance',
    description: 'Retrieves attendance logs for today or a specific date.',
    parameters: {
      type: 'object',
      properties: {
        sectionId: { type: 'string', description: 'Optional class/section filter' },
        date: { type: 'string', description: 'Date in YYYY-MM-DD format (defaults to today)' },
      },
    },
    allowedRoles: ['TEACHER'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        await getAuthenticatedTeacherProfile(context);
        const dateStr =
          typeof args.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.date)
            ? args.date
            : new Date().toISOString().split('T')[0];

        const logs = await query<{ status: string; full_name: string }>(
          `SELECT a.status, s.full_name
           FROM institutional_attendance_records a
           JOIN institutional_students s ON s.id = a.student_id
           WHERE a.institution_id::text = $1 AND a.date = $2::date;`,
          [context.tenantId!, dateStr]
        ).catch(fallbackOnOptionalError([]));

        const total = logs.length;
        const present = logs.filter((l) => ['present', 'half_day', 'late'].includes(String(l.status).toLowerCase())).length;
        const absent = logs.filter((l) => String(l.status).toLowerCase() === 'absent').length;
        const rate = total > 0 ? Math.round((present / total) * 100) : 0;

        return {
          success: true,
          data: {
            date: dateStr,
            totalMarked: total,
            presentCount: present,
            absentCount: absent,
            attendanceRate: `${rate}%`,
            absentStudents: logs
              .filter((l) => String(l.status).toLowerCase() === 'absent')
              .map((l) => l.full_name),
          },
          uiCard: {
            type: 'attendance',
            title: 'Class Attendance',
            badge: `${rate}% Present`,
            metrics: [
              { label: 'Present', value: present },
              { label: 'Absent', value: absent, highlight: absent > 0 },
              { label: 'Total Recorded', value: total },
            ],
          },
          uiActions: [{ label: 'Mark Attendance', path: '/teacher' }],
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getStudentPerformance',
    description: 'Retrieves exam marks and grades for a specific student by ID or admission code.',
    parameters: {
      type: 'object',
      properties: {
        studentId: { type: 'string', description: 'ID or student code of the student' },
      },
      required: ['studentId'],
    },
    allowedRoles: ['TEACHER'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        await getAuthenticatedTeacherProfile(context);
        const stuRows = await query<{ id: string; full_name: string; class_grade: string | null; section: string | null }>(
          `SELECT id, full_name, class_grade, section
           FROM institutional_students
           WHERE institution_id::text = $1
             AND (id::text = $2 OR student_code = $2)
           LIMIT 1;`,
          [context.tenantId!, String(args.studentId)]
        );
        const student = stuRows[0];
        if (!student) throw new Error('Student not found.');

        const marks = await query<{ subject: string; marks_obtained: number; max_marks: number; grade: string | null }>(
          `SELECT subject, marks_obtained, max_marks, grade
           FROM institutional_exam_marks
           WHERE institution_id::text = $1 AND student_id::text = $2
           ORDER BY created_at DESC
           LIMIT 20;`,
          [context.tenantId!, student.id]
        ).catch(fallbackOnOptionalError([]));

        return {
          success: true,
          data: {
            studentName: student.full_name,
            classGrade: `${student.class_grade || ''}-${student.section || ''}`,
            marks: marks.map((m) => ({
              subject: m.subject,
              marksObtained: Number(m.marks_obtained || 0),
              maxMarks: Number(m.max_marks || 100),
              grade: m.grade || 'N/A',
            })),
          },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getClassPerformance',
    description: 'Calculates aggregate exam average scores across students in the school/class.',
    parameters: {
      type: 'object',
      properties: {
        sectionId: { type: 'string', description: 'Optional class grade filter' },
      },
    },
    allowedRoles: ['TEACHER'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        await getAuthenticatedTeacherProfile(context);
        const rows = await query<{ marks_obtained: number; max_marks: number }>(
          `SELECT marks_obtained, max_marks
           FROM institutional_exam_marks
           WHERE institution_id::text = $1
             ${args.sectionId ? 'AND class_grade ILIKE $2' : ''}
           LIMIT 200;`,
          args.sectionId ? [context.tenantId!, `%${String(args.sectionId)}%`] : [context.tenantId!]
        ).catch(fallbackOnOptionalError([]));

        if (rows.length === 0) {
          return { success: true, data: { message: 'No graded exam entries found yet.' } };
        }
        const sum = rows.reduce(
          (acc, c) => acc + (Number(c.max_marks) > 0 ? (Number(c.marks_obtained || 0) / Number(c.max_marks)) * 100 : 0),
          0
        );
        const avg = Math.round(sum / rows.length);

        return {
          success: true,
          data: {
            totalEvaluations: rows.length,
            classAverageScore: `${avg}%`,
            status: avg >= 75 ? 'Strong class performance' : 'Moderate class performance',
          },
          uiCard: {
            type: 'marks',
            title: 'Class Performance',
            badge: `${avg}% Avg`,
            metrics: [
              { label: 'Class Average', value: `${avg}%` },
              { label: 'Evaluations', value: rows.length },
            ],
          },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getPendingAssignments',
    description: 'Retrieves active homework assignments awaiting evaluation.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['TEACHER'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        const teacher = await getAuthenticatedTeacherProfile(context);
        const rows = await query<{
          id: string;
          title: string;
          total_students: number;
          total_submissions: number;
          evaluated_count: number;
        }>(
          `SELECT id, title, total_students, total_submissions, evaluated_count
           FROM institutional_assignments
           WHERE institution_id::text = $1 AND teacher_id::text = $2 AND LOWER(status) = 'active'
           ORDER BY due_date ASC
           LIMIT 10;`,
          [context.tenantId!, teacher.id]
        ).catch(fallbackOnOptionalError([]));

        const pendingReviews = rows.reduce(
          (sum, r) => sum + Math.max(0, Number(r.total_submissions || 0) - Number(r.evaluated_count || 0)),
          0
        );
        return {
          success: true,
          data: {
            activeAssignments: rows.length,
            pendingReviews,
            assignments: rows,
          },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getTodaySchedule',
    description: 'Retrieves today timetable periods for the teacher.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['TEACHER'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        const teacher = await getAuthenticatedTeacherProfile(context);
        const todayDay = getTodayWeekdayName();

        const periods = await query<{
          period_number: number;
          time_slot: string;
          class_name: string;
          subject: string;
          room_number: string | null;
        }>(
          `SELECT period_number, time_slot, class_name, subject, room_number
           FROM institutional_timetable_master
           WHERE institution_id::text = $1 AND teacher_id::text = $2 AND LOWER(day_of_week) = LOWER($3)
           ORDER BY period_number ASC;`,
          [context.tenantId!, teacher.id, todayDay]
        ).catch(fallbackOnOptionalError([]));

        const list = periods.map((p) => ({
          period: p.period_number,
          time: p.time_slot,
          className: p.class_name,
          subject: p.subject,
          room: p.room_number || 'Assigned Room',
        }));

        return {
          success: true,
          data: {
            day: todayDay,
            totalClassesToday: list.length,
            classes: list,
            schedule: list,
          },
          uiCard: {
            type: 'schedule',
            title: `Today's Schedule (${todayDay})`,
            badge: `${list.length} Classes`,
            metrics: list.slice(0, 4).map((c) => ({
              label: `P${c.period}: ${c.className}`,
              value: `${c.subject} (${c.time})`,
            })),
          },
          uiActions: [{ label: 'Timetable', path: '/teacher' }],
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getUpcomingClasses',
    description: 'Retrieves weekly scheduled timetable periods for the teacher.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['TEACHER'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        const teacher = await getAuthenticatedTeacherProfile(context);
        const entries = await query<{
          day_of_week: string;
          period_number: number;
          class_name: string;
          subject: string;
        }>(
          `SELECT day_of_week, period_number, class_name, subject
           FROM institutional_timetable_master
           WHERE institution_id::text = $1 AND teacher_id::text = $2
           LIMIT 6;`,
          [context.tenantId!, teacher.id]
        ).catch(fallbackOnOptionalError([]));

        return {
          success: true,
          data: entries.map((e) => ({
            day: e.day_of_week,
            period: e.period_number,
            className: e.class_name,
            subject: e.subject,
          })),
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getClassAnnouncements',
    description: 'Retrieves recent school announcements relevant to teachers.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['TEACHER'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        const notices = await query<{ title: string; priority: string; created_at: Date }>(
          `SELECT title, priority, created_at
           FROM institutional_notices
           WHERE institution_id::text = $1
             AND LOWER(COALESCE(target_audience, 'all')) IN ('all', 'teachers', 'staff', 'faculty')
           ORDER BY created_at DESC
           LIMIT 5;`,
          [context.tenantId!]
        ).catch(fallbackOnOptionalError([]));

        return {
          success: true,
          data: notices.map((n) => ({
            title: n.title,
            priority: n.priority || 'normal',
            date: new Date(n.created_at).toISOString().split('T')[0],
          })),
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getStudentsWithLowAttendance',
    description: 'Identifies students with attendance below a threshold (default 75%).',
    parameters: {
      type: 'object',
      properties: {
        thresholdPercentage: { type: 'number', description: 'Attendance threshold % (default 75)' },
      },
    },
    allowedRoles: ['TEACHER'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        await getAuthenticatedTeacherProfile(context);
        const threshold = typeof args.thresholdPercentage === 'number' ? args.thresholdPercentage : 75;

        const students = await query<{
          id: string;
          full_name: string;
          class_grade: string | null;
          section: string | null;
          attendance_percentage: number;
        }>(
          `SELECT id, full_name, class_grade, section, COALESCE(attendance_percentage, 100)::numeric AS attendance_percentage
           FROM institutional_students
           WHERE institution_id::text = $1
             AND COALESCE(attendance_percentage, 100) < $2
           ORDER BY attendance_percentage ASC
           LIMIT 25;`,
          [context.tenantId!, threshold]
        ).catch(fallbackOnOptionalError([]));

        const list = students.map((s) => ({
          id: s.id,
          name: s.full_name,
          className: `${s.class_grade || ''}-${s.section || ''}`,
          attendancePercentage: Math.round(Number(s.attendance_percentage)),
        }));

        return {
          success: true,
          data: {
            threshold: `${threshold}%`,
            count: list.length,
            students: list,
          },
          uiCard: {
            type: 'attendance',
            title: 'Low Attendance Alert',
            badge: `${list.length} Students`,
            metrics: list.slice(0, 4).map((s) => ({
              label: s.name,
              value: `${s.attendancePercentage}% (${s.className})`,
              highlight: true,
            })),
          },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getStudentsWithMissingAssignments',
    description: 'Lists active assignments with unsubmitted work.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['TEACHER'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        const teacher = await getAuthenticatedTeacherProfile(context);
        const rows = await query<{ title: string; total_students: number; total_submissions: number }>(
          `SELECT title, total_students, total_submissions
           FROM institutional_assignments
           WHERE institution_id::text = $1 AND teacher_id::text = $2
             AND COALESCE(total_students, 0) > COALESCE(total_submissions, 0)
           LIMIT 10;`,
          [context.tenantId!, teacher.id]
        ).catch(fallbackOnOptionalError([]));

        return {
          success: true,
          data: {
            missingCount: rows.length,
            assignments: rows,
            message:
              rows.length === 0
                ? 'All students are currently marked up to date on required coursework.'
                : `${rows.length} assignment(s) still have pending student submissions.`,
          },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },
];
