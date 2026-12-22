import { NextResponse } from 'next/server';
import { requireStudentAccess } from '@/lib/auth/guards';
import { getHttpErrorStatus, query } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

/**
 * GET /api/student/examinations/rank?exam_id=...
 * Computes the authenticated student's in-class rank server-side without
 * exposing peer student IDs or individual examination marks to the client.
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

    const examId = new URL(request.url).searchParams.get('exam_id')?.trim() || '';
    if (!examId || !isValidUUID(examId)) {
      return NextResponse.json({ success: false, error: 'Valid exam_id UUID is required.' }, { status: 400 });
    }

    const stuRows = await query<{ class_grade: string | null; section: string | null }>(
      `SELECT class_grade, section
       FROM institutional_students
       WHERE id = $1 AND institution_id = $2 AND deleted_at IS NULL
       LIMIT 1;`,
      [studentId, tenantId]
    );

    if (stuRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Student not found.' }, { status: 404 });
    }

    const classGrade = stuRows[0].class_grade || '';
    const section = stuRows[0].section || '';
    if (!classGrade) {
      return NextResponse.json({ success: true, examId, rank: null, totalStudents: 0 });
    }

    const marksRows = await query<{
      student_id: string;
      marks_obtained: number | string | null;
      max_marks: number | string | null;
      is_absent: boolean | null;
    }>(
      `SELECT student_id, marks_obtained, max_marks, is_absent
       FROM institutional_exam_marks
       WHERE institution_id = $1
         AND exam_id = $2
         AND class_grade = $3
         AND section = $4
         AND status = 'published';`,
      [tenantId, examId, classGrade, section]
    );

    const totalsByStudent = new Map<string, { obtained: number; max: number }>();
    for (const row of marksRows) {
      const acc = totalsByStudent.get(row.student_id) ?? { obtained: 0, max: 0 };
      acc.obtained += row.is_absent ? 0 : Number(row.marks_obtained ?? 0);
      acc.max += Number(row.max_marks ?? 0);
      totalsByStudent.set(row.student_id, acc);
    }

    const leaderboard = Array.from(totalsByStudent.entries())
      .map(([sid, vals]) => ({
        sid,
        pct: vals.max > 0 ? (vals.obtained / vals.max) * 100 : 0,
      }))
      .sort((a, b) => b.pct - a.pct);

    const idx = leaderboard.findIndex((entry) => entry.sid === studentId);

    return NextResponse.json(
      {
        success: true,
        examId,
        rank: idx >= 0 ? idx + 1 : null,
        totalStudents: leaderboard.length,
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Unable to compute examination rank.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
