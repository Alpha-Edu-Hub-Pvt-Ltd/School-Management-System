import { NextResponse } from 'next/server';
import { query, getDbPool, getHttpErrorStatus } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

function computeGradeFromScale(pct: number, bands: any[]): { grade: string; gp: number } {
  if (Array.isArray(bands) && bands.length > 0) {
    const sorted = [...bands]
      .map((b) => ({
        grade: String(b.grade || b.label || '').trim(),
        min: Number(b.min_percentage ?? b.min ?? 0),
        max: b.max_percentage ?? b.max,
        gp: Number(b.grade_point ?? b.gradePoint ?? 0),
      }))
      .filter((b) => Boolean(b.grade))
      .sort((a, b) => b.min - a.min);
    for (const band of sorted) {
      if (pct >= band.min && (band.max === undefined || band.max === null || pct <= Number(band.max))) {
        return { grade: band.grade, gp: band.gp };
      }
    }
  }
  if (pct >= 91) return { grade: 'A+', gp: 10 };
  if (pct >= 81) return { grade: 'A', gp: 9 };
  if (pct >= 71) return { grade: 'B+', gp: 8 };
  if (pct >= 61) return { grade: 'B', gp: 7 };
  if (pct >= 51) return { grade: 'C+', gp: 6 };
  if (pct >= 41) return { grade: 'C', gp: 5 };
  if (pct >= 33) return { grade: 'D', gp: 4 };
  return { grade: 'F', gp: 0 };
}

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const { searchParams } = new URL(request.url);
    const examIdFilter = searchParams.get('examId');

    const [exams, papers, rooms, seating, duties, marksSummary, students] = await Promise.all([
      query(
        `SELECT id, title, academic_year, term, phase, target_grades, sections, subjects,
                grading_scale_name, status, TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
                TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date, published_at,
                COALESCE(is_locked, false) AS is_locked, moderation_notes, results_published_by
         FROM institutional_examinations
         WHERE institution_id = $1
         ORDER BY start_date DESC NULLS LAST, created_at DESC;`,
        [instId]
      ),
      query(
        `SELECT id, exam_id, class_grade, section, subject, paper_code,
                TO_CHAR(exam_date, 'YYYY-MM-DD') AS exam_date, start_time, end_time,
                max_marks, passing_marks, room_number, status
         FROM institutional_exam_papers
         WHERE institution_id = $1
         ORDER BY exam_date ASC NULLS LAST, start_time ASC NULLS LAST;`,
        [instId]
      ),
      query(
        `SELECT id, room_number, building, capacity
         FROM institutional_exam_rooms
         WHERE institution_id = $1
         ORDER BY room_number ASC;`,
        [instId]
      ),
      query(
        `SELECT id, exam_id, student_id, student_name, roll_number, class_grade, section,
                room_number, desk_number, seat_label
         FROM institutional_exam_seating
         WHERE institution_id = $1
         ORDER BY room_number ASC, desk_number ASC;`,
        [instId]
      ),
      query(
        `SELECT id, exam_id, staff_name, role, room_number, TO_CHAR(exam_date, 'YYYY-MM-DD') AS exam_date,
                start_time, end_time, status
         FROM institutional_exam_duties
         WHERE institution_id = $1
         ORDER BY exam_date ASC NULLS LAST;`,
        [instId]
      ),
      query(
        `SELECT exam_id,
                COUNT(*)::int AS total_entries,
                COUNT(CASE WHEN status = 'published' THEN 1 END)::int AS published_entries,
                COUNT(CASE WHEN status = 'draft' THEN 1 END)::int AS draft_entries,
                COUNT(CASE WHEN is_pass = true THEN 1 END)::int AS pass_count
         FROM institutional_exam_marks
         WHERE institution_id = $1
         GROUP BY exam_id;`,
        [instId]
      ),
      query(
        `SELECT id, student_code, full_name, class_grade, section, roll_number, fee_status
         FROM institutional_students
         WHERE institution_id = $1 AND deleted_at IS NULL
         ORDER BY class_grade ASC, section ASC, roll_number ASC NULLS LAST, full_name ASC
         LIMIT 500;`,
        [instId]
      ),
    ]);

    let moderationMarks: any[] = [];
    if (examIdFilter && isValidUUID(examIdFilter)) {
      moderationMarks = await query(
        `SELECT id, exam_id, student_id, student_code, student_name, class_grade, section,
                roll_number, subject, marks_obtained, COALESCE(grace_marks, 0) AS grace_marks,
                max_marks, passing_marks, is_absent, percentage, grade, is_pass, status, remarks
         FROM institutional_exam_marks
         WHERE institution_id = $1 AND exam_id = $2
         ORDER BY class_grade ASC, section ASC, subject ASC, roll_number ASC NULLS LAST, student_name ASC
         LIMIT 600;`,
        [instId, examIdFilter]
      );
    }

    return NextResponse.json({
      success: true,
      exams,
      papers,
      rooms,
      seating,
      duties,
      marksSummary,
      students,
      moderationMarks: moderationMarks.map((m: any) => ({
        ...m,
        marks_obtained: m.marks_obtained !== null ? Number(m.marks_obtained) : null,
        grace_marks: Number(m.grace_marks || 0),
        max_marks: Number(m.max_marks || 100),
        passing_marks: Number(m.passing_marks || 33),
        percentage: m.percentage !== null ? Number(m.percentage) : null,
      })),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load examination controller data' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId, actor } = auth;

    const body = await request.json();

    if (body.action === 'grace_marks') {
      const markId = String(body.mark_id || '').trim();
      const graceMarks = Number(body.grace_marks ?? 0);
      const remarks = String(body.remarks || '').trim() || null;

      if (!isValidUUID(markId) || !Number.isFinite(graceMarks) || graceMarks < 0 || graceMarks > 25) {
        return NextResponse.json(
          { success: false, error: 'Valid mark ID and grace marks (0–25) are required.' },
          { status: 400 }
        );
      }

      const markRows = await query(
        `SELECT m.*, e.grading_scale_name
         FROM institutional_exam_marks m
         JOIN institutional_examinations e ON e.id = m.exam_id
         WHERE m.id = $1 AND m.institution_id = $2
         LIMIT 1;`,
        [markId, instId]
      );
      if (!markRows[0]) {
        return NextResponse.json({ success: false, error: 'Mark record not found.' }, { status: 404 });
      }
      const m = markRows[0];
      const baseMarks = Number(m.marks_obtained ?? 0);
      const maxMarks = Math.max(1, Number(m.max_marks ?? 100));
      const passingMarks = Number(m.passing_marks ?? 33);
      const totalMarks = Math.min(maxMarks, baseMarks + graceMarks);
      const pct = Math.round((totalMarks / maxMarks) * 10000) / 100;

      const scaleRows = await query(
        `SELECT grades FROM institutional_grading_scales
         WHERE institution_id = $1 AND (scale_name = $2 OR is_default = true)
         ORDER BY CASE WHEN scale_name = $2 THEN 0 ELSE 1 END ASC
         LIMIT 1;`,
        [instId, m.grading_scale_name || '']
      );
      const bands = Array.isArray(scaleRows[0]?.grades) ? scaleRows[0].grades : [];
      const { grade, gp } = computeGradeFromScale(pct, bands);
      const isPass = !m.is_absent && totalMarks >= passingMarks;

      const updated = await query(
        `UPDATE institutional_exam_marks
         SET grace_marks = $1, percentage = $2, grade = $3, grade_point = $4,
             is_pass = $5, remarks = COALESCE($6, remarks), updated_at = NOW()
         WHERE id = $7 AND institution_id = $8
         RETURNING *;`,
        [graceMarks, pct, grade, gp, isPass, remarks, markId, instId]
      );

      invalidateCache('api_institution_results_');
      return NextResponse.json({ success: true, mark: updated[0] });
    }

    if (body.action === 'publish_toggle') {
      const examId = String(body.exam_id || '').trim();
      const publish = Boolean(body.publish);
      const moderationNotes = String(body.moderation_notes || '').trim() || null;

      if (!isValidUUID(examId)) {
        return NextResponse.json({ success: false, error: 'Valid examination ID is required.' }, { status: 400 });
      }

      const client = await getDbPool().connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `UPDATE institutional_exam_marks
           SET status = $1, updated_at = NOW()
           WHERE institution_id = $2 AND exam_id = $3;`,
          [publish ? 'published' : 'draft', instId, examId]
        );
        await client.query(
          `UPDATE institutional_examinations
           SET status = $1,
               is_locked = $2,
               published_at = CASE WHEN $2 THEN NOW() ELSE NULL END,
               results_published_by = CASE WHEN $2 THEN $4 ELSE results_published_by END,
               moderation_notes = COALESCE($5, moderation_notes),
               updated_at = NOW()
           WHERE id = $3 AND institution_id = $6;`,
          [
            publish ? 'RESULTS_PUBLISHED' : 'EVALUATION',
            publish,
            examId,
            actor.name || actor.email,
            moderationNotes,
            instId,
          ]
        );
        await client.query('COMMIT');
      } catch (txErr) {
        await client.query('ROLLBACK').catch(() => {});
        throw txErr;
      } finally {
        client.release();
      }

      invalidateCache('api_institution_examinations_');
      invalidateCache('api_institution_results_');
      invalidateCache('api_mobile_bundle_student_');

      return NextResponse.json({ success: true, published: publish });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Exam controller action failed' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
