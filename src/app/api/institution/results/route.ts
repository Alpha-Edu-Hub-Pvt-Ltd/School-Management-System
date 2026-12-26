import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getCachedAsync, setCached } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId, tenant } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        exams: [],
        marks: [],
        count: 0,
      }, {
        headers: {
          'X-Cache': 'EMPTY-TENANT',
        },
      });
    }

    const url = new URL(request.url);
    const examId = url.searchParams.get('exam_id');
    const classGrade = url.searchParams.get('class_grade');
    const section = url.searchParams.get('section');
    const subject = url.searchParams.get('subject');
    const statusParam = url.searchParams.get('status');

    const cacheKey = `api_institution_results_${instId}_${examId || 'all'}_${classGrade || 'all'}_${section || 'all'}_${subject || 'all'}_${statusParam || 'all'}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    // 1. Fetch available exams for the filter dropdown along with mark status counts & lock state
    const [exams, classConfigs] = await Promise.all([
      query(
        `
        SELECT e.id, e.title, e.academic_year, e.term, e.phase, e.target_grades, e.sections, e.subjects,
               e.status, e.start_date, e.end_date, e.published_at, COALESCE(e.is_locked, false) as is_locked,
               e.instructions,
               COALESCE((SELECT COUNT(*)::int FROM institutional_exam_marks m WHERE m.exam_id = e.id AND m.status = 'draft'), 0) as draft_marks_count,
               COALESCE((SELECT COUNT(*)::int FROM institutional_exam_marks m WHERE m.exam_id = e.id AND m.status IN ('submitted', 'approved', 'reviewed')), 0) as submitted_marks_count,
               COALESCE((SELECT COUNT(*)::int FROM institutional_exam_marks m WHERE m.exam_id = e.id AND m.status = 'published'), 0) as published_marks_count
        FROM institutional_examinations e
        WHERE e.institution_id = $1
        ORDER BY e.created_at DESC;
        `,
        [instId]
      ),
      query(
        `SELECT DISTINCT class_grade, section FROM institutional_classes WHERE institution_id = $1 AND is_active = true ORDER BY class_grade ASC, section ASC;`,
        [instId]
      ),
    ]);

    const availableClasses = Array.from(new Set((classConfigs as any[]).map((c) => c.class_grade).filter(Boolean)));
    const availableSections = Array.from(new Set((classConfigs as any[]).map((c) => c.section).filter(Boolean)));

    // 2. Fetch marks records with student & exam details
    let sql = `
      SELECT 
        m.id,
        m.exam_id,
        m.student_id,
        m.student_code,
        m.student_name,
        m.class_grade,
        m.section,
        m.roll_number,
        m.subject,
        m.marks_obtained,
        m.max_marks,
        m.passing_marks,
        m.is_absent,
        m.is_exempt,
        m.grace_marks,
        m.moderation_marks,
        m.retest_requested,
        m.retest_marks,
        m.percentage,
        m.grade,
        m.grade_point,
        m.is_pass,
        m.evaluator_name,
        m.remarks,
        m.status,
        m.updated_at,
        e.title as exam_title,
        e.academic_year,
        e.term,
        e.phase as exam_phase
      FROM institutional_exam_marks m
      JOIN institutional_examinations e ON e.id = m.exam_id
      WHERE m.institution_id = $1
    `;
    const params: any[] = [instId];

    if (examId && examId !== 'All' && examId !== 'all') {
      params.push(examId);
      sql += ` AND m.exam_id = $${params.length}`;
    }
    if (classGrade && classGrade !== 'All' && classGrade !== 'all') {
      params.push(classGrade);
      sql += ` AND m.class_grade = $${params.length}`;
    }
    if (section && section !== 'All' && section !== 'all') {
      params.push(section);
      sql += ` AND m.section = $${params.length}`;
    }
    if (subject && subject !== 'All' && subject !== 'all') {
      params.push(subject);
      sql += ` AND m.subject = $${params.length}`;
    }
    if (statusParam && statusParam !== 'All' && statusParam !== 'all') {
      params.push(statusParam);
      sql += ` AND m.status = $${params.length}`;
    }

    sql += ` ORDER BY m.class_grade ASC, m.section ASC, m.roll_number ASC, m.student_name ASC, m.subject ASC;`;

    const marksRecords = await query(sql, params);

    // 3. Total enrolled students count for eligibility baseline
    const totalStudentsResult = await query(
      `SELECT COUNT(*)::int as count FROM institutional_students WHERE deleted_at IS NULL AND institution_id = $1;`,
      [instId]
    );
    const totalEnrolled = totalStudentsResult[0]?.count || 0;

    // 4. Compute Student-Level Cumulative Rollups (aggregate across subjects)
    const studentMap: Record<string, any> = {};

    marksRecords.forEach((rec) => {
      const key = `${rec.student_id}_${rec.exam_id}`;
      if (!studentMap[key]) {
        studentMap[key] = {
          student_id: rec.student_id,
          student_code: rec.student_code,
          student_name: rec.student_name,
          class_grade: rec.class_grade,
          section: rec.section,
          roll_number: rec.roll_number ?? null,
          exam_id: rec.exam_id,
          exam_title: rec.exam_title,
          academic_year: rec.academic_year,
          term: rec.term,
          exam_phase: rec.exam_phase,
          total_obtained: 0,
          total_max: 0,
          subjects_count: 0,
          passed_subjects: 0,
          failed_subjects: 0,
          absent_subjects: 0,
          is_all_passed: true,
          status: rec.status,
          subjects: [],
        };
      }

      const score = rec.is_absent ? 0 : Number(rec.marks_obtained || 0) + Number(rec.grace_marks || 0) + Number(rec.moderation_marks || 0);
      const maxScore = Number(rec.max_marks);
      if (!Number.isFinite(maxScore) || maxScore <= 0) {
        throw new Error('Maximum marks are not configured for one or more result records.');
      }

      studentMap[key].total_obtained += score;
      studentMap[key].total_max += maxScore;
      studentMap[key].subjects_count += 1;

      if (rec.is_absent) {
        studentMap[key].absent_subjects += 1;
        studentMap[key].is_all_passed = false;
      } else if (rec.is_pass) {
        studentMap[key].passed_subjects += 1;
      } else {
        studentMap[key].failed_subjects += 1;
        studentMap[key].is_all_passed = false;
      }

      studentMap[key].subjects.push({
        subject: rec.subject,
        marks_obtained: rec.marks_obtained,
        max_marks: rec.max_marks,
        percentage: rec.percentage,
        grade: rec.grade,
        grade_point: rec.grade_point,
        is_pass: rec.is_pass,
        is_absent: rec.is_absent,
        is_exempt: rec.is_exempt,
        grace_marks: rec.grace_marks,
        moderation_marks: rec.moderation_marks,
        evaluator_name: rec.evaluator_name,
      });
    });

    const studentSummaries = Object.values(studentMap).map((stu: any) => {
      const percentage = stu.total_max > 0 ? (stu.total_obtained / stu.total_max) * 100 : 0;
      let grade = 'E';
      let gradePoint = 0;

      if (percentage >= 91) { grade = 'A1'; gradePoint = 10; }
      else if (percentage >= 81) { grade = 'A2'; gradePoint = 9; }
      else if (percentage >= 71) { grade = 'B1'; gradePoint = 8; }
      else if (percentage >= 61) { grade = 'B2'; gradePoint = 7; }
      else if (percentage >= 51) { grade = 'C1'; gradePoint = 6; }
      else if (percentage >= 41) { grade = 'C2'; gradePoint = 5; }
      else if (percentage >= 33) { grade = 'D'; gradePoint = 4; }
      else if (percentage >= 21) { grade = 'E1'; gradePoint = 0; }
      else { grade = 'E2'; gradePoint = 0; }

      return {
        ...stu,
        total_obtained: Math.round(stu.total_obtained * 10) / 10,
        percentage: Math.round(percentage * 10) / 10,
        grade,
        grade_point: gradePoint,
        result_status: stu.is_all_passed ? 'Passed' : (stu.failed_subjects > 2 ? 'Essential Repeat' : 'Compartment'),
      };
    });

    // Sort students by total percentage descending to assign class rank
    studentSummaries.sort((a, b) => b.percentage - a.percentage);
    studentSummaries.forEach((stu, idx) => {
      stu.class_rank = idx + 1;
    });

    // 5. Compute Genuine KPIs from Actual Database Records (No hardcoded metrics)
    const evaluatedCount = studentSummaries.length;
    const passedCount = studentSummaries.filter((s) => s.is_all_passed).length;
    const failedCount = evaluatedCount - passedCount;
    const passPercentage = evaluatedCount > 0 ? Math.round((passedCount / evaluatedCount) * 1000) / 10 : 0;
    const failPercentage = evaluatedCount > 0 ? Math.round((failedCount / evaluatedCount) * 1000) / 10 : 0;
    const classAverage = evaluatedCount > 0 
      ? Math.round((studentSummaries.reduce((sum, s) => sum + s.percentage, 0) / evaluatedCount) * 10) / 10 
      : 0;
    const highestMarks = evaluatedCount > 0 ? Math.max(...studentSummaries.map((s) => s.percentage)) : 0;
    const lowestMarks = evaluatedCount > 0 ? Math.min(...studentSummaries.map((s) => s.percentage)) : 0;
    const publishedCount = studentSummaries.filter((s) => s.status === 'published').length;
    const pendingEvaluations = Math.max(0, totalEnrolled - evaluatedCount);

    const payload = {
      success: true,
      institution: tenant,
      exams,
      availableClasses,
      availableSections,
      records: marksRecords,
      students: studentSummaries,
      kpis: {
        evaluatedCount,
        pendingEvaluations,
        passPercentage,
        failPercentage,
        classAverage,
        highestMarks,
        lowestMarks,
        publishedCount,
        totalEnrolled,
      },
    };

    setCached(cacheKey, payload, 30);

    return NextResponse.json(payload, {
      headers: {
        'X-Cache': 'MISS',
      },
    });
  } catch (error: any) {
    console.error('Error fetching academic results:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch academic results' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
