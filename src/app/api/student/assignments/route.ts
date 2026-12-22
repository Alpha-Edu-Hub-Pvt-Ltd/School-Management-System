import { NextResponse } from 'next/server';
import { requireStudentAccess } from '@/lib/auth/guards';
import { getHttpErrorStatus, query } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

function sanitizeQuestions(rawQuestions: unknown, revealAnswers: boolean): unknown[] {
  if (!Array.isArray(rawQuestions)) return [];
  return rawQuestions.map((q) => {
    if (!q || typeof q !== 'object') return q;
    const item = q as Record<string, unknown>;
    if (revealAnswers) {
      return item;
    }
    const { correctOptionIndex: _correct, explanation: _exp, ...sanitized } = item;
    return sanitized;
  });
}

/**
 * GET /api/student/assignments
 * Returns tenant-scoped assignments for the authenticated student while stripping
 * `correctOptionIndex` and `explanation` until the student submits or the test closes.
 */
export async function GET(request: Request) {
  try {
    const auth = await requireStudentAccess(request);
    if (!auth.ok) return auth.response;

    const studentId = auth.effectiveStudentId;
    const tenantId = auth.actor.tenantId;
    if (!studentId || !tenantId || !isValidUUID(studentId) || !isValidUUID(tenantId)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const classTarget = new URL(request.url).searchParams.get('class_target')?.trim() || null;

    const [assignments, submissions] = await Promise.all([
      query<any>(
        `SELECT id, institution_id, teacher_id, title, description, class_target, class_grade,
                section, subject, subject_id, assignment_type, due_date, max_marks,
                time_limit_minutes, total_students, total_submissions, evaluated_count,
                status, teacher_name, questions, created_at, updated_at
         FROM institutional_assignments
         WHERE institution_id = $1
           AND ($2::text IS NULL OR class_target = $2)
         ORDER BY created_at DESC
         LIMIT 100;`,
        [tenantId, classTarget && classTarget !== 'All Classes' ? classTarget : null]
      ),
      query<any>(
        `SELECT id, assignment_id, student_id, student_name, student_code, roll_number,
                class_grade, section, submitted_at, status, submission_type, written_answer,
                attached_file_name, attached_file_size, attached_file_url, selected_answers,
                obtained_marks, max_marks, feedback, graded_by, graded_at
         FROM institutional_assignment_submissions
         WHERE institution_id = $1 AND student_id = $2
         ORDER BY submitted_at DESC
         LIMIT 200;`,
        [tenantId, studentId]
      ),
    ]);

    const submissionByAssignment = new Map<string, any>();
    for (const sub of submissions) {
      submissionByAssignment.set(sub.assignment_id, sub);
    }

    const sanitizedAssignments = assignments.map((asg: any) => {
      const sub = submissionByAssignment.get(asg.id);
      const isReleased =
        Boolean(sub && (sub.status === 'SUBMITTED' || sub.status === 'EVALUATED')) ||
        asg.status === 'EVALUATED' ||
        asg.status === 'CLOSED';
      return {
        ...asg,
        questions: sanitizeQuestions(asg.questions, isReleased),
      };
    });

    return NextResponse.json(
      {
        success: true,
        assignments: sanitizedAssignments,
        submissions,
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Unable to load student assignments.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
