import { query, fallbackOnOptionalError } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import type { AIUserContext } from '../core/types';
import type { ActionExecutionResult, ActionType } from './types';

/**
 * Action Registry
 * Independent authorization & execution layer for AI proposed actions.
 */
export async function executeAIAction(
  context: AIUserContext,
  actionType: ActionType,
  payload: Record<string, any>
): Promise<ActionExecutionResult> {
  switch (actionType) {
    case 'createAnnouncement':
      return await executeCreateAnnouncement(context, payload);
    case 'createStudyPlan':
      return await executeCreateStudyPlan(context, payload);
    case 'generateAttendanceReport':
      return await executeGenerateAttendanceReport(context, payload);
    default:
      return {
        success: false,
        message: `Unknown action type: ${actionType}`,
        error: 'INVALID_ACTION_TYPE',
      };
  }
}

async function executeCreateAnnouncement(
  context: AIUserContext,
  payload: Record<string, any>
): Promise<ActionExecutionResult> {
  const allowedRoles = ['TEACHER', 'ADMIN', 'SUPERADMIN', 'SUPER_ADMIN'];
  if (!allowedRoles.includes(context.role.toUpperCase())) {
    return {
      success: false,
      message: 'Unauthorized: Only teachers and administrators can publish announcements.',
      error: 'ROLE_UNAUTHORIZED',
    };
  }

  if (!context.tenantId) {
    return {
      success: false,
      message: 'Tenant context is missing.',
      error: 'TENANT_REQUIRED',
    };
  }

  const title = String(payload.title || '').trim();
  const content = String(payload.content || '').trim();

  if (!title || !content) {
    return {
      success: false,
      message: 'Announcement title and content cannot be empty.',
      error: 'VALIDATION_FAILED',
    };
  }

  try {
    const priority = payload.priority === 'URGENT' ? 'urgent' : payload.priority === 'IMPORTANT' ? 'important' : 'normal';
    const targetAudience = payload.targetAudience === 'STUDENTS' ? 'students' : 'all';

    const rows = await query<{ id: string; title: string; created_at: Date }>(
      `INSERT INTO institutional_notices (id, institution_id, title, content, target_audience, priority, created_at)
       VALUES (gen_random_uuid(), $1::uuid, $2, $3, $4, $5, NOW())
       RETURNING id, title, created_at;`,
      [context.tenantId, title, content, targetAudience, priority]
    );

    invalidateCache(`api_institution_data_${context.tenantId}`);
    invalidateCache('api_institution_notices_');

    const notice = rows[0];
    return {
      success: true,
      message: `Announcement "${notice.title}" has been successfully created and published.`,
      data: {
        noticeId: notice.id,
        title: notice.title,
        publishedAt: notice.created_at,
      },
    };
  } catch (error: any) {
    return {
      success: false,
      message: `Failed to create announcement: ${error?.message || 'Database error'}`,
      error: 'EXECUTION_FAILED',
    };
  }
}

async function executeCreateStudyPlan(
  context: AIUserContext,
  _payload: Record<string, any>
): Promise<ActionExecutionResult> {
  if (context.role.toUpperCase() !== 'STUDENT') {
    return {
      success: false,
      message: 'Unauthorized: Study plan generation is specifically tailored for enrolled students.',
      error: 'ROLE_UNAUTHORIZED',
    };
  }

  if (!context.tenantId) {
    return {
      success: false,
      message: 'Tenant context missing.',
      error: 'TENANT_REQUIRED',
    };
  }

  try {
    const stuRows = await query<{
      id: string;
      full_name: string;
      class_grade: string | null;
      section: string | null;
    }>(
      `SELECT id, full_name, class_grade, section
       FROM institutional_students
       WHERE institution_id::text = $1
         AND (id::text = $2 OR LOWER(COALESCE(email, '')) = LOWER($3))
       LIMIT 1;`,
      [context.tenantId, context.userId, context.email || '']
    );

    const student = stuRows[0];
    if (!student) {
      return {
        success: false,
        message: 'Student profile not found for this user.',
        error: 'STUDENT_NOT_FOUND',
      };
    }

    const [marksRows, upcomingExamRows] = await Promise.all([
      query<{ subject: string; marks_obtained: number; max_marks: number }>(
        `SELECT subject, marks_obtained, max_marks
         FROM institutional_exam_marks
         WHERE institution_id::text = $1 AND student_id::text = $2
         ORDER BY created_at DESC
         LIMIT 15;`,
        [context.tenantId, student.id]
      ).catch(fallbackOnOptionalError([])),
      query<{ title: string; start_date: Date | null }>(
        `SELECT title, start_date
         FROM institutional_examinations
         WHERE institution_id::text = $1
           AND COALESCE(end_date, CURRENT_DATE) >= CURRENT_DATE
         ORDER BY start_date ASC NULLS LAST
         LIMIT 3;`,
        [context.tenantId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const subjectStats: Record<string, { totalScore: number; count: number; name: string }> = {};
    for (const r of marksRows) {
      const subName = r.subject || 'Subject';
      if (!subjectStats[subName]) subjectStats[subName] = { totalScore: 0, count: 0, name: subName };
      const maxScore = Number(r.max_marks) || 100;
      const pct = maxScore > 0 ? (Number(r.marks_obtained || 0) / maxScore) * 100 : 0;
      subjectStats[subName].totalScore += pct;
      subjectStats[subName].count += 1;
    }

    const prioritySubjects: string[] = [];
    const regularSubjects: string[] = [];
    for (const sub of Object.values(subjectStats)) {
      const avg = sub.totalScore / sub.count;
      if (avg < 60) prioritySubjects.push(`${sub.name} (Avg: ${Math.round(avg)}% - Needs Attention)`);
      else regularSubjects.push(`${sub.name} (Avg: ${Math.round(avg)}%)`);
    }

    const upcomingList = upcomingExamRows.map(
      (e) => `${e.title}${e.start_date ? ` (${new Date(e.start_date).toLocaleDateString()})` : ''}`
    );

    return {
      success: true,
      message: 'Personalized study recommendation generated based on current academic performance.',
      data: {
        disclaimer: 'AI RECOMMENDATION: This is a personalized study guide suggestion based on your recent examination records, not an official school timetable.',
        studentName: student.full_name,
        class: student.class_grade || 'Class',
        section: student.section || 'A',
        focusAreas: prioritySubjects.length > 0 ? prioritySubjects : ['Maintain steady revision across core subjects.'],
        schedule: [
          {
            slot: 'Slot 1 (45 mins) - Focus Area',
            subject: prioritySubjects[0] || regularSubjects[0] || 'Mathematics',
            goal: 'Concept revision, notes review, and practice problems',
            type: 'High Priority',
          },
          {
            slot: 'Slot 2 (30 mins) - Exam Prep',
            subject: upcomingList[0] || regularSubjects[1] || 'Science',
            goal: 'Previous question papers and active recall',
            type: 'Active Recall',
          },
          {
            slot: 'Slot 3 (20 mins) - Consolidation',
            subject: prioritySubjects[1] || regularSubjects[0] || 'General Revision',
            goal: 'Formula sheets and summary review',
            type: 'Review',
          },
        ],
        upcomingAssessments: upcomingList,
      },
    };
  } catch (error: any) {
    return {
      success: false,
      message: `Failed to generate study plan: ${error?.message || 'Unexpected error'}`,
      error: 'EXECUTION_FAILED',
    };
  }
}

async function executeGenerateAttendanceReport(
  context: AIUserContext,
  _payload: Record<string, any>
): Promise<ActionExecutionResult> {
  const allowedRoles = ['ADMIN', 'SUPERADMIN', 'SUPER_ADMIN', 'TEACHER'];
  if (!allowedRoles.includes(context.role.toUpperCase())) {
    return {
      success: false,
      message: 'Unauthorized: Only faculty and administration can generate attendance audit reports.',
      error: 'ROLE_UNAUTHORIZED',
    };
  }

  if (!context.tenantId) {
    return {
      success: false,
      message: 'Tenant context missing.',
      error: 'TENANT_REQUIRED',
    };
  }

  try {
    const [stuRows, attRows] = await Promise.all([
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM institutional_students WHERE institution_id::text = $1;`,
        [context.tenantId]
      ),
      query<{ total_records: number; present_cnt: number; absent_cnt: number }>(
        `SELECT
           COUNT(*)::int AS total_records,
           COUNT(*) FILTER (WHERE LOWER(status) IN ('present', 'half_day', 'late'))::int AS present_cnt,
           COUNT(*) FILTER (WHERE LOWER(status) = 'absent')::int AS absent_cnt
         FROM institutional_attendance_records
         WHERE institution_id::text = $1
           AND date >= (CURRENT_DATE - INTERVAL '30 days');`,
        [context.tenantId]
      ).catch(fallbackOnOptionalError([{ total_records: 0, present_cnt: 0, absent_cnt: 0 }])),
    ]);

    const totalStudents = Number(stuRows[0]?.cnt || 0);
    const totalRecords = Number(attRows[0]?.total_records || 0);
    const presentCount = Number(attRows[0]?.present_cnt || 0);
    const absentCount = Number(attRows[0]?.absent_cnt || 0);
    const overallRate = totalRecords > 0 ? Math.round((presentCount / totalRecords) * 100) : 100;

    return {
      success: true,
      message: 'School attendance report generated successfully for the past 30 days.',
      data: {
        generatedAt: new Date().toISOString(),
        tenantId: context.tenantId,
        period: 'Last 30 Days',
        totalEnrolledStudents: totalStudents,
        totalSessionsLogged: totalRecords,
        overallAttendanceRate: `${overallRate}%`,
        metrics: {
          presentSessions: presentCount,
          absentSessions: absentCount,
        },
        auditStatus: overallRate >= 85 ? 'Healthy (>85%)' : 'Attention Required (<85%)',
      },
    };
  } catch (error: any) {
    return {
      success: false,
      message: `Failed to compile attendance report: ${error?.message || 'Database error'}`,
      error: 'EXECUTION_FAILED',
    };
  }
}
