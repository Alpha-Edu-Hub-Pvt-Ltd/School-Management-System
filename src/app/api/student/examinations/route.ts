import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireStudentAccess } from '@/lib/auth/guards';
import { withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedStudentId = searchParams.get('student_id');
    const classGradeParam = searchParams.get('class_grade') || searchParams.get('grade');
    const sectionParam = searchParams.get('section');

    const auth = await requireStudentAccess(request, requestedStudentId);
    if (!auth.ok) return auth.response;

    const instId = auth.tenant.id;
    const studentId = auth.effectiveStudentId;
    const cacheKey = `api_student_examinations_${instId}_${studentId || 'default'}_${classGradeParam || ''}_${sectionParam || ''}`;

    const { data: payload, hit } = await withCachedQuery(cacheKey, 30, async () => {
    // 1. Fetch student info
    let student: any = null;
    if (studentId) {
      const studentRes = await query(
        `SELECT id, full_name, student_code, roll_number, class_grade, section
         FROM institutional_students
         WHERE institution_id = $1 AND id = $2 LIMIT 1;`,
        [instId, studentId]
      );
      student = studentRes[0] || null;
    }

    if (!student && classGradeParam && !['student', 'parent'].includes(auth.actor.role)) {
      student = {
        class_grade: classGradeParam,
        section: sectionParam || 'A',
        full_name: 'Student',
        roll_number: '01',
      };
    } else if (!student && !['student', 'parent'].includes(auth.actor.role)) {
      const defaultStudent = await query(
        `SELECT id, full_name, student_code, roll_number, class_grade, section
         FROM institutional_students
         WHERE institution_id = $1 AND status = 'active'
         ORDER BY class_grade ASC, section ASC, roll_number ASC LIMIT 1;`,
        [instId]
      );
      student = defaultStudent[0] || null;
    }

    if (!student) {
      return {
        success: true,
        student: null,
        examinations: [],
        totalCount: 0,
      };
    }

    const currentGrade = student.class_grade;
    const currentSection = student.section || 'A';

    // 2. Fetch published examinations for this student's class
    const normalizedGradeNum = String(currentGrade || '').replace(/^Class\s*/i, '').trim();
    const examsRes = await query(
      `SELECT e.*
       FROM institutional_examinations e
       WHERE e.institution_id = $1 
         AND e.status IN ('Published', 'Ongoing', 'Completed', 'Results Published')
         AND e.target_grades ?| ARRAY[$2::text, $3::text, 'All', 'All Grades']
       ORDER BY e.start_date ASC;`,
      [instId, currentGrade, normalizedGradeNum]
    );

    const examIds = examsRes.map((e: any) => e.id);

    // 3. Fetch papers, seating, and results concurrently
    let papersByExam: Record<string, any[]> = {};
    let seatingByExam: Record<string, any> = {};
    let resultsByExam: Record<string, any[]> = {};

    if (examIds.length > 0) {
      const [papersRes, seatingRes, marksRes] = await Promise.all([
        query(
          `SELECT * FROM institutional_exam_papers
           WHERE exam_id = ANY($1::uuid[])
             AND (class_grade = $2 OR class_grade ILIKE $3)
             AND (section = $4 OR section = 'All' OR section = '')
           ORDER BY exam_date ASC, start_time ASC;`,
          [examIds, currentGrade, `%${currentGrade.replace(/\D/g, '')}%`, currentSection]
        ),
        query(
          `SELECT * FROM institutional_exam_seating
           WHERE exam_id = ANY($1::uuid[])
             AND (student_id = $2 OR (class_grade = $3 AND roll_number = $4));`,
          [examIds, student.id || '00000000-0000-0000-0000-000000000000', currentGrade, student.roll_number || '']
        ),
        query(
          `SELECT m.* 
           FROM institutional_exam_marks m
           JOIN institutional_examinations e ON e.id = m.exam_id
           WHERE m.exam_id = ANY($1::uuid[])
             AND (m.student_id = $2 OR (m.class_grade = $3 AND m.section = $4 AND m.student_name ILIKE $5))
             AND (e.status = 'Results Published' OR m.status = 'published');`,
          [examIds, student.id || '00000000-0000-0000-0000-000000000000', currentGrade, currentSection, `%${student.full_name || ''}%`]
        ),
      ]);

      papersRes.forEach((p: any) => {
        if (!papersByExam[p.exam_id]) papersByExam[p.exam_id] = [];
        papersByExam[p.exam_id].push(p);
      });

      seatingRes.forEach((s: any) => {
        seatingByExam[s.exam_id] = s;
      });

      marksRes.forEach((m: any) => {
        if (!resultsByExam[m.exam_id]) resultsByExam[m.exam_id] = [];
        resultsByExam[m.exam_id].push(m);
      });
    }

    const studentExaminations = examsRes.map((ex: any) => ({
      id: ex.id,
      title: ex.title,
      phase: ex.phase,
      academic_year: ex.academic_year,
      start_date: ex.start_date,
      end_date: ex.end_date,
      instructions: ex.instructions || 'Arrive at the examination hall 15 minutes before the commencement of the exam. Keep your admit card and roll number visible on your desk. Electronic devices are strictly prohibited.',
      status: ex.status,
      papers: papersByExam[ex.id] || [],
      seating: seatingByExam[ex.id] || null,
      results: resultsByExam[ex.id] || [],
      isResultsPublished: ex.status === 'Results Published',
    }));

    return {
      success: true,
      student,
      examinations: studentExaminations,
      totalCount: studentExaminations.length,
    };
    });

    return NextResponse.json(payload, {
      headers: { 'X-Cache': hit ? 'HIT' : 'MISS' },
    });
  } catch (error: any) {
    console.error('Error fetching student examinations:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: getHttpErrorStatus(error) }
    );
  }
}
