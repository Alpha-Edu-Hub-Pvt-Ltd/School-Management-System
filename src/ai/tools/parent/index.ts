import { query, fallbackOnOptionalError } from '@/lib/db';
import type { AITool, ToolExecutionResult } from '../types';
import type { AIUserContext } from '../../core/types';

async function getVerifiedChildProfile(context: AIUserContext, requestedChildId?: string) {
  if (context.role !== 'PARENT' || !context.tenantId) {
    throw new Error('Unauthorized: Parent tools require an authenticated Parent session.');
  }

  const children = await query<{
    id: string;
    institution_id: string;
    student_code: string | null;
    full_name: string;
    class_grade: string | null;
    section: string | null;
    roll_number: string | null;
    attendance_percentage: number | string | null;
    fee_amount_due: number | string | null;
  }>(
    `SELECT id, institution_id, student_code, full_name, class_grade, section, roll_number,
            attendance_percentage, fee_amount_due
     FROM institutional_students
     WHERE institution_id::text = $1
       AND (LOWER(COALESCE(parent_email, '')) = LOWER($2) OR id::text = $2)
     ORDER BY created_at ASC
     LIMIT 10;`,
    [context.tenantId, context.email || context.userId]
  );

  if (children.length === 0) {
    throw new Error('No enrolled children found linked to your parent account.');
  }

  if (requestedChildId) {
    const match = children.find(
      (c) => c.id === requestedChildId || c.student_code === requestedChildId
    );
    if (!match) {
      throw new Error('Access Denied: You are not authorized to view academic information for the requested student.');
    }
    return match;
  }

  return children[0];
}

function getTodayWeekdayName(): string {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[new Date().getDay()] || 'Monday';
}

export const parentTools: AITool[] = [
  {
    name: 'getMyChildren',
    description: 'Retrieves all enrolled children linked to the authenticated parent account.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['PARENT'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        if (context.role !== 'PARENT' || !context.tenantId) {
          throw new Error('Unauthorized: Parent session required.');
        }

        const children = await query<{
          id: string;
          student_code: string | null;
          full_name: string;
          class_grade: string | null;
          section: string | null;
        }>(
          `SELECT id, student_code, full_name, class_grade, section
           FROM institutional_students
           WHERE institution_id::text = $1
             AND (LOWER(COALESCE(parent_email, '')) = LOWER($2) OR id::text = $2)
           LIMIT 10;`,
          [context.tenantId, context.email || context.userId]
        );

        return {
          success: true,
          data: children.map((c) => ({
            childId: c.id,
            name: c.full_name,
            admissionNumber: c.student_code,
            classGrade: `${c.class_grade || ''}-${c.section || ''}`,
          })),
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getChildAttendance',
    description: 'Retrieves attendance logs and summary for a linked child.',
    parameters: {
      type: 'object',
      properties: {
        childId: { type: 'string', description: 'Optional student ID or admission code' },
      },
    },
    allowedRoles: ['PARENT'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        const child = await getVerifiedChildProfile(context, args.childId as string | undefined);
        const records = await query<{ status: string; date: Date }>(
          `SELECT status, date
           FROM institutional_attendance_records
           WHERE institution_id::text = $1 AND student_id::text = $2
           ORDER BY date DESC
           LIMIT 30;`,
          [context.tenantId!, child.id]
        ).catch(fallbackOnOptionalError([]));

        const total = records.length;
        const present = records.filter((r) => ['present', 'half_day', 'late'].includes(String(r.status).toLowerCase())).length;
        const pct = total > 0 ? Math.round((present / total) * 100) : Math.round(Number(child.attendance_percentage ?? 100));

        return {
          success: true,
          data: {
            childName: child.full_name,
            totalRecordedDays: total,
            presentDays: present,
            attendancePercentage: `${pct}%`,
          },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getChildMarks',
    description: 'Retrieves examination marks for a linked child.',
    parameters: {
      type: 'object',
      properties: {
        childId: { type: 'string', description: 'Optional student ID or admission code' },
      },
    },
    allowedRoles: ['PARENT'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        const child = await getVerifiedChildProfile(context, args.childId as string | undefined);
        const marks = await query<{ subject: string; marks_obtained: number; max_marks: number; grade: string | null }>(
          `SELECT subject, marks_obtained, max_marks, grade
           FROM institutional_exam_marks
           WHERE institution_id::text = $1 AND student_id::text = $2
           ORDER BY created_at DESC
           LIMIT 25;`,
          [context.tenantId!, child.id]
        ).catch(fallbackOnOptionalError([]));

        return {
          success: true,
          data: {
            childName: child.full_name,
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
    name: 'getChildAssignments',
    description: 'Retrieves active classwork/homework assignments for a linked child.',
    parameters: {
      type: 'object',
      properties: {
        childId: { type: 'string', description: 'Optional student ID' },
      },
    },
    allowedRoles: ['PARENT'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        const child = await getVerifiedChildProfile(context, args.childId as string | undefined);
        const assignments = await query<{ id: string; title: string; subject: string; due_date: Date | null }>(
          `SELECT id, title, subject, due_date
           FROM institutional_assignments
           WHERE institution_id::text = $1
             AND (class_grade = $2 OR class_target ILIKE $3)
           ORDER BY due_date ASC NULLS LAST
           LIMIT 10;`,
          [context.tenantId!, child.class_grade || '', `%${child.class_grade || ''}%`]
        ).catch(fallbackOnOptionalError([]));

        return { success: true, data: { childName: child.full_name, assignments } };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getChildExams',
    description: 'Retrieves upcoming examinations for a linked child.',
    parameters: {
      type: 'object',
      properties: {
        childId: { type: 'string', description: 'Optional student ID' },
      },
    },
    allowedRoles: ['PARENT'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        const child = await getVerifiedChildProfile(context, args.childId as string | undefined);
        const exams = await query<{ id: string; title: string; start_date: Date | null; status: string }>(
          `SELECT id, title, start_date, status
           FROM institutional_examinations
           WHERE institution_id::text = $1
             AND COALESCE(end_date, CURRENT_DATE) >= CURRENT_DATE
           ORDER BY start_date ASC NULLS LAST
           LIMIT 6;`,
          [context.tenantId!]
        ).catch(fallbackOnOptionalError([]));

        return { success: true, data: { childName: child.full_name, exams } };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getChildTimetable',
    description: 'Retrieves daily timetable schedule for a linked child.',
    parameters: {
      type: 'object',
      properties: {
        childId: { type: 'string', description: 'Optional student ID' },
      },
    },
    allowedRoles: ['PARENT'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        const child = await getVerifiedChildProfile(context, args.childId as string | undefined);
        const dayName = getTodayWeekdayName();
        const entries = await query<{ period_number: number; time_slot: string; subject: string; teacher_name: string | null }>(
          `SELECT period_number, time_slot, subject, teacher_name
           FROM institutional_timetable_master
           WHERE institution_id::text = $1
             AND LOWER(day_of_week) = LOWER($2)
             AND (grade = $3 OR class_name ILIKE $4)
           ORDER BY period_number ASC;`,
          [context.tenantId!, dayName, child.class_grade || '', `%${child.class_grade || ''}%`]
        ).catch(fallbackOnOptionalError([]));

        return { success: true, data: { childName: child.full_name, day: dayName, periods: entries } };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getChildAnnouncements',
    description: 'Retrieves school notices relevant to parents.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['PARENT'],
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        if (context.role !== 'PARENT' || !context.tenantId) {
          throw new Error('Unauthorized');
        }
        const notices = await query<{ title: string; content: string; priority: string; created_at: Date }>(
          `SELECT title, content, priority, created_at
           FROM institutional_notices
           WHERE institution_id::text = $1
             AND LOWER(COALESCE(target_audience, 'all')) IN ('all', 'parents')
           ORDER BY created_at DESC
           LIMIT 5;`,
          [context.tenantId]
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
    name: 'getChildAcademicSummary',
    description: 'Retrieves consolidated attendance, pending fee balance, and upcoming exam summary for a linked child.',
    parameters: {
      type: 'object',
      properties: {
        childId: { type: 'string', description: 'Optional student ID' },
      },
    },
    allowedRoles: ['PARENT'],
    execute: async (args, context): Promise<ToolExecutionResult> => {
      try {
        const child = await getVerifiedChildProfile(context, args.childId as string | undefined);
        const examRows = await query<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt FROM institutional_examinations WHERE institution_id::text = $1 AND COALESCE(end_date, CURRENT_DATE) >= CURRENT_DATE;`,
          [context.tenantId!]
        ).catch(fallbackOnOptionalError([{ cnt: 0 }]));

        return {
          success: true,
          data: {
            childName: child.full_name,
            classGrade: `${child.class_grade || ''}-${child.section || ''}`,
            attendancePercentage: `${Math.round(Number(child.attendance_percentage ?? 0))}%`,
            pendingFeeAmount: Number(child.fee_amount_due || 0),
            upcomingExamsCount: Number(examRows[0]?.cnt || 0),
          },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },
];
