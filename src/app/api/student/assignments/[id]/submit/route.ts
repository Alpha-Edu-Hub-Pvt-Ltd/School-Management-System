import { NextResponse } from 'next/server';
import { requireStudentAccess } from '@/lib/auth/guards';
import { getHttpErrorStatus, query } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

interface AuthoritativeQuestion {
  id: string;
  question?: string;
  options?: string[];
  correctOptionIndex?: number;
  marks?: number;
  explanation?: string;
}

/**
 * POST /api/student/assignments/[id]/submit
 * Performs authoritative server-side grading for ONLINE_TEST assignments and
 * records homework/project submissions scoped to the verified student and tenant.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudentAccess(request);
    if (!auth.ok) return auth.response;

    const studentId = auth.effectiveStudentId;
    const tenantId = auth.actor.tenantId;
    if (!studentId || !tenantId || !isValidUUID(studentId) || !isValidUUID(tenantId)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const { id: assignmentId } = await context.params;
    if (!assignmentId || !isValidUUID(assignmentId)) {
      return NextResponse.json({ success: false, error: 'Valid assignment ID is required.' }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid JSON request payload.' }, { status: 400 });
    }

    const [asgRows, stuRows] = await Promise.all([
      query<any>(
        `SELECT id, institution_id, assignment_type, max_marks, questions, teacher_name, total_submissions, evaluated_count
         FROM institutional_assignments
         WHERE id = $1 AND institution_id = $2
         LIMIT 1;`,
        [assignmentId, tenantId]
      ),
      query<any>(
        `SELECT id, full_name, student_code, roll_number, class_grade, section
         FROM institutional_students
         WHERE id = $1 AND institution_id = $2 AND deleted_at IS NULL
         LIMIT 1;`,
        [studentId, tenantId]
      ),
    ]);

    if (asgRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Assignment not found.' }, { status: 404 });
    }
    if (stuRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Student not found.' }, { status: 404 });
    }

    const asg = asgRows[0];
    const stu = stuRows[0];
    const submissionType = String(asg.assignment_type || 'HOMEWORK').toUpperCase();
    const maxMarks = Number(asg.max_marks ?? 20) || 20;

    let status: 'SUBMITTED' | 'EVALUATED' = 'SUBMITTED';
    let obtainedMarks: number | null = null;
    let feedback: string | null = null;
    let gradedBy: string | null = null;
    let gradedAt: string | null = null;
    let correctCount = 0;
    let totalCount = 0;
    let percentage = 0;

    const selectedAnswers =
      body.selectedAnswers && typeof body.selectedAnswers === 'object' && !Array.isArray(body.selectedAnswers)
        ? (body.selectedAnswers as Record<string, number>)
        : {};

    if (submissionType === 'ONLINE_TEST') {
      const questions = Array.isArray(asg.questions) ? (asg.questions as AuthoritativeQuestion[]) : [];
      totalCount = questions.length;
      let totalObtained = 0;

      for (const q of questions) {
        const chosen = selectedAnswers[q.id];
        if (typeof chosen === 'number' && chosen === q.correctOptionIndex) {
          totalObtained += Number(q.marks ?? 0);
          correctCount += 1;
        }
      }

      obtainedMarks = totalObtained;
      percentage = maxMarks > 0 ? Math.round((totalObtained / maxMarks) * 100) : 0;
      status = 'EVALUATED';
      feedback =
        percentage >= 80
          ? 'Excellent analytical accuracy and rapid question resolution!'
          : 'Good attempt. Review the step-by-step rationales below.';
      gradedBy = asg.teacher_name || 'Faculty';
      gradedAt = new Date().toISOString();
    }

    const writtenAnswer = typeof body.writtenAnswer === 'string' ? body.writtenAnswer.trim() : null;
    const attachedFileName = typeof body.attachedFileName === 'string' ? body.attachedFileName.trim() : null;
    const attachedFileSize = typeof body.attachedFileSize === 'string' ? body.attachedFileSize.trim() : null;
    const attachedFileUrl = typeof body.attachedFileUrl === 'string' ? body.attachedFileUrl.trim() : null;

    const savedRows = await query<any>(
      `INSERT INTO institutional_assignment_submissions (
         institution_id, assignment_id, student_id, student_name, student_code,
         roll_number, class_grade, section, status, submission_type,
         written_answer, attached_file_name, attached_file_size, attached_file_url,
         selected_answers, obtained_marks, max_marks, feedback, graded_by, graded_at,
         submitted_at, updated_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
         $11, $12, $13, $14, $15::jsonb, $16, $17, $18, $19, $20,
         NOW(), NOW()
       )
       ON CONFLICT (assignment_id, student_id)
       DO UPDATE SET
         status = EXCLUDED.status,
         written_answer = COALESCE(EXCLUDED.written_answer, institutional_assignment_submissions.written_answer),
         attached_file_name = COALESCE(EXCLUDED.attached_file_name, institutional_assignment_submissions.attached_file_name),
         attached_file_size = COALESCE(EXCLUDED.attached_file_size, institutional_assignment_submissions.attached_file_size),
         attached_file_url = COALESCE(EXCLUDED.attached_file_url, institutional_assignment_submissions.attached_file_url),
         selected_answers = EXCLUDED.selected_answers,
         obtained_marks = EXCLUDED.obtained_marks,
         max_marks = EXCLUDED.max_marks,
         feedback = EXCLUDED.feedback,
         graded_by = EXCLUDED.graded_by,
         graded_at = EXCLUDED.graded_at,
         submitted_at = NOW(),
         updated_at = NOW()
       RETURNING *;`,
      [
        tenantId,
        assignmentId,
        studentId,
        stu.full_name || 'Student',
        stu.student_code || '',
        stu.roll_number || '',
        stu.class_grade || '',
        stu.section || '',
        status,
        submissionType,
        writtenAnswer,
        attachedFileName,
        attachedFileSize,
        attachedFileUrl,
        JSON.stringify(selectedAnswers),
        obtainedMarks,
        maxMarks,
        feedback,
        gradedBy,
        gradedAt,
      ]
    );

    await query(
      `UPDATE institutional_assignments
       SET total_submissions = (
             SELECT COUNT(*)::int FROM institutional_assignment_submissions
             WHERE institution_id = $1 AND assignment_id = $2
           ),
           evaluated_count = (
             SELECT COUNT(*)::int FROM institutional_assignment_submissions
             WHERE institution_id = $1 AND assignment_id = $2 AND status = 'EVALUATED'
           ),
           updated_at = NOW()
       WHERE id = $2 AND institution_id = $1;`,
      [tenantId, assignmentId]
    );

    return NextResponse.json({
      success: true,
      submission: savedRows[0] ?? null,
      gradedResult:
        submissionType === 'ONLINE_TEST'
          ? {
              obtainedMarks: obtainedMarks ?? 0,
              maxMarks,
              percentage,
              correctCount,
              totalCount,
              questions: Array.isArray(asg.questions) ? asg.questions : [],
            }
          : null,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Unable to submit assignment.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
