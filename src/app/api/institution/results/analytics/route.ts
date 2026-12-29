import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getCachedAsync, setCached } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId, tenant } = auth;

    const url = new URL(request.url);
    const examId = url.searchParams.get('exam_id');
    const classGrade = url.searchParams.get('class_grade');

    const cacheKey = `api_institution_analytics_${instId}_${examId || 'all'}_${classGrade || 'all'}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    // 1. Fetch available exams
    const exams = await query(
      `
      SELECT id, title, academic_year, term, phase, target_grades, subjects, status, published_at
      FROM institutional_examinations
      WHERE institution_id = $1
      ORDER BY created_at DESC;
      `,
      [instId]
    );

    // 2. Query marks for analytics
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
        m.percentage,
        m.grade,
        m.grade_point,
        m.is_pass,
        e.title as exam_title,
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

    const marks = await query(sql, params);

    // 3. Compute Grade Distributions
    const gradeCounts: Record<string, number> = {
      'A1 (91-100%)': 0,
      'A2 (81-90%)': 0,
      'B1 (71-80%)': 0,
      'B2 (61-70%)': 0,
      'C1 (51-60%)': 0,
      'C2 (41-50%)': 0,
      'D (33-40%)': 0,
      'E1/E2 (<33%)': 0,
    };

    const scoreRanges = {
      '90% - 100%': 0,
      '75% - 89%': 0,
      '60% - 74%': 0,
      '45% - 59%': 0,
      '33% - 44%': 0,
      'Below 33%': 0,
    };

    // 4. Compute Subject-Wise Performance
    const subjectMap: Record<string, {
      subject: string;
      totalScore: number;
      totalMax: number;
      studentsCount: number;
      passCount: number;
      highest: number;
      lowest: number;
      absentCount: number;
    }> = {};

    // 5. Compute Class-Wise Performance
    const classMap: Record<string, {
      class_grade: string;
      totalScore: number;
      totalMax: number;
      count: number;
      passCount: number;
      students: Set<string>;
    }> = {};

    // 6. Aggregate Student Cumulative Rollups
    const studentMap: Record<string, any> = {};

    marks.forEach((m) => {
      const maxScore = Number(m.max_marks || 100);
      const rawScore = m.is_absent ? 0 : Number(m.marks_obtained || 0) + Number(m.grace_marks || 0) + Number(m.moderation_marks || 0);
      const score = Math.min(maxScore, Math.max(0, rawScore));
      const pct = maxScore > 0 ? Math.min(100, (score / maxScore) * 100) : 0;

      // Grade bucket
      if (!m.is_absent) {
        if (pct >= 91) gradeCounts['A1 (91-100%)']++;
        else if (pct >= 81) gradeCounts['A2 (81-90%)']++;
        else if (pct >= 71) gradeCounts['B1 (71-80%)']++;
        else if (pct >= 61) gradeCounts['B2 (61-70%)']++;
        else if (pct >= 51) gradeCounts['C1 (51-60%)']++;
        else if (pct >= 41) gradeCounts['C2 (41-50%)']++;
        else if (pct >= 33) gradeCounts['D (33-40%)']++;
        else gradeCounts['E1/E2 (<33%)']++;

        if (pct >= 90) scoreRanges['90% - 100%']++;
        else if (pct >= 75) scoreRanges['75% - 89%']++;
        else if (pct >= 60) scoreRanges['60% - 74%']++;
        else if (pct >= 45) scoreRanges['45% - 59%']++;
        else if (pct >= 33) scoreRanges['33% - 44%']++;
        else scoreRanges['Below 33%']++;
      }

      // Subject stats
      if (!subjectMap[m.subject]) {
        subjectMap[m.subject] = {
          subject: m.subject,
          totalScore: 0,
          totalMax: 0,
          studentsCount: 0,
          passCount: 0,
          highest: 0,
          lowest: Infinity,
          absentCount: 0,
        };
      }
      subjectMap[m.subject].totalScore += score;
      subjectMap[m.subject].totalMax += maxScore;
      subjectMap[m.subject].studentsCount++;
      if (m.is_absent) {
        subjectMap[m.subject].absentCount++;
      } else {
        if (m.is_pass) subjectMap[m.subject].passCount++;
        subjectMap[m.subject].highest = Math.max(subjectMap[m.subject].highest, score);
        subjectMap[m.subject].lowest = Math.min(subjectMap[m.subject].lowest, score);
      }

      // Class stats
      const clsKey = `${m.class_grade}-${m.section}`;
      if (!classMap[clsKey]) {
        classMap[clsKey] = {
          class_grade: clsKey,
          totalScore: 0,
          totalMax: 0,
          count: 0,
          passCount: 0,
          students: new Set(),
        };
      }
      classMap[clsKey].totalScore += score;
      classMap[clsKey].totalMax += maxScore;
      classMap[clsKey].count++;
      if (m.is_pass && !m.is_absent) classMap[clsKey].passCount++;
      classMap[clsKey].students.add(m.student_id);

      // Student rollup
      const sKey = `${m.student_id}_${m.exam_id}`;
      if (!studentMap[sKey]) {
        studentMap[sKey] = {
          student_id: m.student_id,
          student_code: m.student_code,
          student_name: m.student_name,
          class_grade: m.class_grade,
          section: m.section,
          roll_number: m.roll_number,
          exam_title: m.exam_title,
          totalScore: 0,
          totalMax: 0,
          subjectCount: 0,
          passedSubjects: 0,
          failedSubjects: 0,
        };
      }
      studentMap[sKey].totalScore += score;
      studentMap[sKey].totalMax += maxScore;
      studentMap[sKey].subjectCount++;
      if (m.is_pass && !m.is_absent) studentMap[sKey].passedSubjects++;
      else studentMap[sKey].failedSubjects++;
    });

    // Formatted Subject Analysis
    const subjectAnalysis = Object.values(subjectMap).map((sub) => {
      const avgPercentage = sub.totalMax > 0 ? Math.round((sub.totalScore / sub.totalMax) * 1000) / 10 : 0;
      const passRate = sub.studentsCount > 0 ? Math.round((sub.passCount / sub.studentsCount) * 1000) / 10 : 0;
      const isWeak = avgPercentage < 60 || passRate < 75;
      const isStrong = avgPercentage >= 75 && passRate >= 90;

      return {
        subject: sub.subject,
        averagePercentage: avgPercentage,
        passRate,
        highestMarks: sub.highest,
        lowestMarks: sub.lowest === Infinity ? 0 : sub.lowest,
        evaluatedCount: sub.studentsCount,
        absentCount: sub.absentCount,
        statusTag: isWeak ? 'Needs Intervention' : isStrong ? 'High Proficiency' : 'Satisfactory',
        statusColor: isWeak ? 'rose' : isStrong ? 'emerald' : 'blue',
      };
    });

    // Formatted Class Analysis
    const classAnalysis = Object.values(classMap).map((cls) => {
      const avgPercentage = cls.totalMax > 0 ? Math.round((cls.totalScore / cls.totalMax) * 1000) / 10 : 0;
      const passRate = cls.count > 0 ? Math.round((cls.passCount / cls.count) * 1000) / 10 : 0;

      return {
        classLabel: cls.class_grade,
        studentsCount: cls.students.size,
        averagePercentage: avgPercentage,
        passRate,
      };
    });

    // Student Rankings & Merit List
    const studentRankings = Object.values(studentMap).map((stu: any) => {
      const pct = stu.totalMax > 0 ? Math.min(100, Math.round((stu.totalScore / stu.totalMax) * 1000) / 10) : 0;
      return {
        student_id: stu.student_id,
        student_name: stu.student_name,
        student_code: stu.student_code,
        class_grade: stu.class_grade,
        section: stu.section,
        roll_number: stu.roll_number,
        exam_title: stu.exam_title,
        totalMarks: stu.totalScore,
        maxMarks: stu.totalMax,
        percentage: pct,
        isQualified: stu.failedSubjects === 0,
        failedSubjects: stu.failedSubjects,
        rank: 0,
      };
    });

    studentRankings.sort((a, b) => b.percentage - a.percentage);
    studentRankings.forEach((stu, idx) => {
      stu.rank = idx + 1;
    });

    const toppers = studentRankings.slice(0, 5);
    const underperforming = studentRankings.filter((s) => s.percentage < 45 || s.failedSubjects > 0);

    // High level summary metrics
    const totalEvaluations = marks.length;
    const overallAvgScore = marks.length > 0
      ? Math.round((marks.reduce((sum, m) => sum + Math.min(100, Math.max(0, Number(m.percentage || 0))), 0) / marks.length) * 10) / 10
      : 0;
    const overallPassRate = marks.length > 0
      ? Math.round((marks.filter((m) => m.is_pass && !m.is_absent).length / marks.length) * 1000) / 10
      : 0;

    const payload = {
      success: true,
      institution: tenant,
      exams,
      totalEvaluations,
      overallAvgScore,
      overallPassRate,
      gradeCounts,
      scoreRanges,
      subjectAnalysis,
      classAnalysis,
      toppers,
      underperforming,
      studentRankings,
    };

    setCached(cacheKey, payload, 30);

    return NextResponse.json(payload, {
      headers: {
        'X-Cache': 'MISS',
      },
    });
  } catch (error: any) {
    console.error('Error computing academic analytics:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to compute academic analytics' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
