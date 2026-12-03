import { query, fallbackOnOptionalError } from '@/lib/db';
import type { AITool, ToolExecutionResult } from '../types';
import type { AIUserContext } from '../../core/types';

async function getAuthenticatedStudentProfile(context: AIUserContext) {
  if (context.role !== 'STUDENT' || !context.tenantId) {
    throw new Error('Unauthorized: Student tools can only be invoked by an authenticated student.');
  }

  const rows = await query<{
    id: string;
    institution_id: string;
    student_code: string | null;
    full_name: string;
    email: string | null;
    class_grade: string | null;
    section: string | null;
    roll_number: string | null;
    blood_group: string | null;
    parent_phone: string | null;
    attendance_percentage: number | string | null;
  }>(
    `SELECT id, institution_id, student_code, full_name, email, class_grade, section,
            roll_number, blood_group, parent_phone, attendance_percentage
     FROM institutional_students
     WHERE institution_id::text = $1
       AND (id::text = $2 OR LOWER(COALESCE(email, '')) = LOWER($3))
     LIMIT 1;`,
    [context.tenantId, context.userId, context.email || '']
  );

  const profile = rows[0];
  if (!profile) {
    throw new Error('Student profile record not found for authenticated user.');
  }
  return profile;
}

function getTodayWeekdayName(): string {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[new Date().getDay()] || 'Monday';
}

export const studentTools: AITool[] = [
  {
    name: 'getMyProfile',
    description: 'Retrieves the authenticated student personal and academic enrollment profile.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['STUDENT'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        const student = await getAuthenticatedStudentProfile(context);
        return {
          success: true,
          data: {
            studentId: student.id,
            name: student.full_name,
            admissionNumber: student.student_code,
            rollNumber: student.roll_number,
            classGrade: student.class_grade,
            section: student.section,
            emergencyContact: student.parent_phone || 'Not recorded',
            bloodGroup: student.blood_group || 'Not recorded',
          },
          uiCard: {
            type: 'generic',
            title: `${student.full_name} — Profile`,
            metrics: [
              { label: 'Class', value: `${student.class_grade || ''}-${student.section || ''}` },
              { label: 'Admission No.', value: student.student_code || 'N/A' },
              { label: 'Roll No.', value: student.roll_number || 'N/A' },
            ],
          },
          uiActions: [{ label: 'Alpha Mobile App Info', path: '/login?studentApp=1' }],
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getMyAttendance',
    description: 'Retrieves attendance logs for the authenticated student across a date range.',
    parameters: {
      type: 'object',
      properties: {
        days: { type: 'number', description: 'Number of past days to retrieve (default 30)' },
      },
    },
    allowedRoles: ['STUDENT'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        const student = await getAuthenticatedStudentProfile(context);
        const days = typeof args.days === 'number' && args.days > 0 ? Math.min(args.days, 180) : 30;

        const records = await query<{ date: Date; status: string }>(
          `SELECT date, status
           FROM institutional_attendance_records
           WHERE institution_id::text = $1
             AND student_id::text = $2
             AND date >= (CURRENT_DATE - ($3::int * INTERVAL '1 day'))
           ORDER BY date DESC;`,
          [context.tenantId!, student.id, days]
        ).catch(fallbackOnOptionalError([]));

        const total = records.length;
        const present = records.filter((r) => ['present', 'half_day', 'late'].includes(String(r.status).toLowerCase())).length;
        const absent = records.filter((r) => String(r.status).toLowerCase() === 'absent').length;
        const pct = total > 0 ? Math.round((present / total) * 100) : Math.round(Number(student.attendance_percentage ?? 100));

        return {
          success: true,
          data: {
            periodDays: days,
            totalRecordedDays: total,
            presentDays: present,
            absentDays: absent,
            attendancePercentage: `${pct}%`,
          },
          uiCard: {
            type: 'attendance',
            title: `Attendance (${days} Days)`,
            badge: `${pct}%`,
            metrics: [
              { label: 'Present', value: present },
              { label: 'Absent', value: absent, highlight: absent > 0 },
            ],
          },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getMyAttendanceSummary',
    description: 'Retrieves overall student attendance percentage and threshold alert status.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['STUDENT'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        const student = await getAuthenticatedStudentProfile(context);
        const pct = Math.round(Number(student.attendance_percentage ?? 100));
        return {
          success: true,
          data: {
            attendancePercentage: `${pct}%`,
            status: pct < 75 ? 'Below 75% minimum policy threshold' : 'Good standing',
          },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getMyMarks',
    description: 'Retrieves subject-wise exam marks and grades for the authenticated student.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['STUDENT'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        const student = await getAuthenticatedStudentProfile(context);
        const marks = await query<{ subject: string; marks_obtained: number; max_marks: number; grade: string | null }>(
          `SELECT subject, marks_obtained, max_marks, grade
           FROM institutional_exam_marks
           WHERE institution_id::text = $1 AND student_id::text = $2
           ORDER BY created_at DESC
           LIMIT 25;`,
          [context.tenantId!, student.id]
        ).catch(fallbackOnOptionalError([]));

        return {
          success: true,
          data: marks.map((m) => ({
            subject: m.subject,
            marksObtained: Number(m.marks_obtained || 0),
            maxMarks: Number(m.max_marks || 100),
            grade: m.grade || 'N/A',
          })),
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getMyRecentPerformance',
    description: 'Summarizes recent academic score averages for the student.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['STUDENT'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        const student = await getAuthenticatedStudentProfile(context);
        const rows = await query<{ marks_obtained: number; max_marks: number }>(
          `SELECT marks_obtained, max_marks
           FROM institutional_exam_marks
           WHERE institution_id::text = $1 AND student_id::text = $2
           ORDER BY created_at DESC
           LIMIT 15;`,
          [context.tenantId!, student.id]
        ).catch(fallbackOnOptionalError([]));

        if (rows.length === 0) {
          return { success: true, data: { message: 'No recent examination scores recorded yet.' } };
        }
        const sumPct = rows.reduce(
          (acc, r) => acc + (Number(r.max_marks) > 0 ? (Number(r.marks_obtained || 0) / Number(r.max_marks)) * 100 : 0),
          0
        );
        const avgPct = Math.round(sumPct / rows.length);

        return {
          success: true,
          data: { evaluationsCount: rows.length, averagePercentage: `${avgPct}%` },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getMyAssignments',
    description: 'Retrieves coursework assignments targeted to the student class.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['STUDENT'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        const student = await getAuthenticatedStudentProfile(context);
        const rows = await query<{ id: string; title: string; subject: string; due_date: Date | null; status: string }>(
          `SELECT id, title, subject, due_date, status
           FROM institutional_assignments
           WHERE institution_id::text = $1
             AND (class_grade = $2 OR class_target ILIKE $3)
           ORDER BY due_date ASC NULLS LAST
           LIMIT 15;`,
          [context.tenantId!, student.class_grade || '', `%${student.class_grade || ''}%`]
        ).catch(fallbackOnOptionalError([]));

        return { success: true, data: { assignments: rows } };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getMyPendingAssignments',
    description: 'Lists active upcoming homework assignments for the student.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['STUDENT'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        const student = await getAuthenticatedStudentProfile(context);
        const rows = await query<{ id: string; title: string; subject: string; due_date: Date | null }>(
          `SELECT id, title, subject, due_date
           FROM institutional_assignments
           WHERE institution_id::text = $1
             AND LOWER(status) = 'active'
             AND COALESCE(due_date, CURRENT_DATE) >= CURRENT_DATE
             AND (class_grade = $2 OR class_target ILIKE $3)
           ORDER BY due_date ASC NULLS LAST
           LIMIT 10;`,
          [context.tenantId!, student.class_grade || '', `%${student.class_grade || ''}%`]
        ).catch(fallbackOnOptionalError([]));

        return { success: true, data: { pendingCount: rows.length, pending: rows } };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getMyUpcomingExams',
    description: 'Retrieves scheduled upcoming examinations for the student.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['STUDENT'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        await getAuthenticatedStudentProfile(context);
        const exams = await query<{ id: string; title: string; start_date: Date | null; status: string }>(
          `SELECT id, title, start_date, status
           FROM institutional_examinations
           WHERE institution_id::text = $1
             AND COALESCE(end_date, CURRENT_DATE) >= CURRENT_DATE
           ORDER BY start_date ASC NULLS LAST
           LIMIT 6;`,
          [context.tenantId!]
        ).catch(fallbackOnOptionalError([]));

        return { success: true, data: { upcomingExams: exams } };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getMyTimetable',
    description: 'Retrieves the class timetable for the authenticated student.',
    parameters: {
      type: 'object',
      properties: {
        day: { type: 'string', description: 'Optional weekday filter (defaults to today)' },
      },
    },
    allowedRoles: ['STUDENT'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        const student = await getAuthenticatedStudentProfile(context);
        const dayName = typeof args.day === 'string' && args.day.trim() ? args.day.trim() : getTodayWeekdayName();

        const entries = await query<{
          period_number: number;
          time_slot: string;
          subject: string;
          teacher_name: string | null;
          room_number: string | null;
        }>(
          `SELECT period_number, time_slot, subject, teacher_name, room_number
           FROM institutional_timetable_master
           WHERE institution_id::text = $1
             AND LOWER(day_of_week) = LOWER($2)
             AND (grade = $3 OR class_name ILIKE $4)
           ORDER BY period_number ASC;`,
          [context.tenantId!, dayName, student.class_grade || '', `%${student.class_grade || ''}%`]
        ).catch(fallbackOnOptionalError([]));

        return { success: true, data: { day: dayName, periods: entries } };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getMyAnnouncements',
    description: 'Retrieves school announcements relevant to students.',
    parameters: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Maximum notices to return' },
      },
    },
    allowedRoles: ['STUDENT'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        await getAuthenticatedStudentProfile(context);
        const take = typeof args.limit === 'number' && args.limit > 0 ? Math.min(args.limit, 20) : 5;
        const notices = await query<{ title: string; content: string; priority: string; created_at: Date }>(
          `SELECT title, content, priority, created_at
           FROM institutional_notices
           WHERE institution_id::text = $1
             AND LOWER(COALESCE(target_audience, 'all')) IN ('all', 'students')
           ORDER BY created_at DESC
           LIMIT $2;`,
          [context.tenantId!, take]
        ).catch(fallbackOnOptionalError([]));

        return {
          success: true,
          data: notices.map((n) => ({
            title: n.title,
            content: n.content,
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
    name: 'getMyAcademicSummary',
    description: 'Retrieves a quick consolidated overview of attendance, marks, and exams.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['STUDENT'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        const student = await getAuthenticatedStudentProfile(context);
        const [marksRows, examRows] = await Promise.all([
          query<{ marks_obtained: number; max_marks: number }>(
            `SELECT marks_obtained, max_marks FROM institutional_exam_marks WHERE institution_id::text = $1 AND student_id::text = $2 LIMIT 15;`,
            [context.tenantId!, student.id]
          ).catch(fallbackOnOptionalError([])),
          query<{ cnt: number }>(
            `SELECT COUNT(*)::int AS cnt FROM institutional_examinations WHERE institution_id::text = $1 AND COALESCE(end_date, CURRENT_DATE) >= CURRENT_DATE;`,
            [context.tenantId!]
          ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
        ]);

        const avgPct = marksRows.length > 0
          ? Math.round(marksRows.reduce((s, r) => s + (Number(r.max_marks) > 0 ? (Number(r.marks_obtained || 0) / Number(r.max_marks)) * 100 : 0), 0) / marksRows.length)
          : null;

        return {
          success: true,
          data: {
            studentName: student.full_name,
            attendancePercentage: `${Math.round(Number(student.attendance_percentage ?? 0))}%`,
            averageScorePercentage: avgPct !== null ? `${avgPct}%` : 'N/A',
            upcomingExamsCount: Number(examRows[0]?.cnt || 0),
          },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },
];
