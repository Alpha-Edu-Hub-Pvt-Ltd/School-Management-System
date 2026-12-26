import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { getCachedAsync, setCached } from '@/lib/cache';
import { requireInstitutionTenant } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId, tenant } = auth;

    const url = new URL(request.url);
    const studentId = url.searchParams.get('student_id');
    const examId = url.searchParams.get('exam_id');

    if (!studentId || !examId) {
      return NextResponse.json(
        { success: false, error: 'student_id and exam_id parameters are required' },
        { status: 400 }
      );
    }

    const cacheKey = `api_report_card_${instId}_${studentId}_${examId}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, { headers: { 'X-Cache': 'HIT' } });
    }

    // Fetch Student, Exam, and Marks concurrently in 1 round-trip
    const [studentResult, examResult, marks] = await Promise.all([
      query(
        `SELECT 
          id, student_code, full_name, class_grade, section, roll_number,
          to_char(dob, 'YYYY-MM-DD') as dob, gender, blood_group,
          parent_name, parent_phone, parent_email, address,
          attendance_percentage
         FROM institutional_students
         WHERE id = $1 AND institution_id = $2;`,
        [studentId, instId]
      ),
      query(
        `SELECT id, title, academic_year, term, phase, grading_scale_name, status, published_at
         FROM institutional_examinations
         WHERE id = $1 AND institution_id = $2;`,
        [examId, instId]
      ),
      query(
        `SELECT 
          subject, marks_obtained, max_marks, passing_marks,
          is_absent, is_exempt, grace_marks, moderation_marks,
          retest_requested, retest_marks, percentage, grade,
          grade_point, is_pass, evaluator_name, remarks
         FROM institutional_exam_marks
         WHERE institution_id = $1 AND exam_id = $2 AND student_id = $3
         ORDER BY subject ASC;`,
        [instId, examId, studentId]
      ),
    ]);

    if (studentResult.length === 0) {
      return NextResponse.json({ success: false, error: 'Student not found' }, { status: 404 });
    }
    if (examResult.length === 0) {
      return NextResponse.json({ success: false, error: 'Examination not found' }, { status: 404 });
    }

    const student = studentResult[0];
    const exam = examResult[0];
    if (marks.length === 0) {
      return NextResponse.json({ success: false, error: 'No published marks are available for this student and examination.' }, { status: 409 });
    }
    if (marks.some((mark: any) => !Number.isFinite(Number(mark.max_marks)) || Number(mark.max_marks) <= 0)) {
      return NextResponse.json({ success: false, error: 'Maximum marks are not configured for one or more subjects.' }, { status: 409 });
    }

    // 4. Calculate cumulative scholastic totals
    let totalObtained = 0;
    let totalMax = 0;
    let totalGradePoints = 0;
    let allPassed = true;
    let failedCount = 0;

    marks.forEach((m) => {
      const score = m.is_absent ? 0 : Number(m.marks_obtained || 0) + Number(m.grace_marks || 0) + Number(m.moderation_marks || 0);
      totalObtained += score;
      totalMax += Number(m.max_marks);
      totalGradePoints += Number(m.grade_point || 0);

      if (!m.is_pass || m.is_absent) {
        allPassed = false;
        failedCount++;
      }
    });

    const aggregatePercentage = totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : null;
    const gradePointValues = marks.map((mark: any) => mark.grade_point).filter((value: any) => value != null && Number.isFinite(Number(value)));
    const cgpa = gradePointValues.length > 0 ? Math.round((gradePointValues.reduce((sum: number, value: any) => sum + Number(value), 0) / gradePointValues.length) * 10) / 10 : null;

    // Grade bands, promotion decisions and co-scholastic assessments are not invented here.
    // They must come from persisted grading and assessment records.

    // 6. Compute Class Rank for this student
    const classRanks = await query(
      `
      SELECT 
        student_id,
        SUM(COALESCE(marks_obtained, 0) + COALESCE(grace_marks, 0) + COALESCE(moderation_marks, 0)) as total_marks
      FROM institutional_exam_marks
      WHERE institution_id = $1 AND exam_id = $2 AND class_grade = $3
      GROUP BY student_id
      ORDER BY total_marks DESC;
      `,
      [instId, examId, student.class_grade]
    );

    let classRank: number | null = null;
    classRanks.forEach((row, idx) => {
      if (row.student_id === studentId) classRank = idx + 1;
    });

    const responsePayload = {
      success: true,
      institution: tenant,
      student,
      exam,
      scholastic: marks,
      summary: {
        totalObtained,
        totalMax,
        aggregatePercentage,
        cgpa,
        overallGrade: null,
        resultVerdict: null,
        classRank,
        totalClassStudents: classRanks.length,
        attendance: student.attendance_percentage == null ? null : `${student.attendance_percentage}%`,
      },
      coScholastic: null,
      remarks: null,
    };
    setCached(cacheKey, responsePayload, 30);

    return NextResponse.json(responsePayload, { headers: { 'X-Cache': 'MISS' } });
  } catch (error: any) {
    console.error('Error generating report card:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to generate report card' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
