import { isValidUUID } from '@/lib/tenant';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';
import { ensureCanonicalSubject } from '@/lib/subjects';

export const dynamic = 'force-dynamic';

function calculateGrade(percentage: number, passingMarksPercentage = 33, customBands?: any[]) {
  if (Array.isArray(customBands) && customBands.length > 0) {
    const sorted = [...customBands].sort((a, b) => Number(b.min_pct ?? b.minPct ?? 0) - Number(a.min_pct ?? a.minPct ?? 0));
    const matched = sorted.find((b) => percentage >= Number(b.min_pct ?? b.minPct ?? 0));
    if (matched) {
      return {
        grade: matched.grade,
        gradePoint: Number(matched.point ?? 0),
        isPass: percentage >= passingMarksPercentage,
      };
    }
  }
  if (percentage < passingMarksPercentage) {
    return { grade: percentage >= 21 ? 'E1' : 'E2', gradePoint: 0, isPass: false };
  }
  if (percentage >= 91) return { grade: 'A1', gradePoint: 10, isPass: true };
  if (percentage >= 81) return { grade: 'A2', gradePoint: 9, isPass: true };
  if (percentage >= 71) return { grade: 'B1', gradePoint: 8, isPass: true };
  if (percentage >= 61) return { grade: 'B2', gradePoint: 7, isPass: true };
  if (percentage >= 51) return { grade: 'C1', gradePoint: 6, isPass: true };
  if (percentage >= 41) return { grade: 'C2', gradePoint: 5, isPass: true };
  return { grade: 'D', gradePoint: 4, isPass: true };
}

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const url = new URL(request.url);
    const examId = url.searchParams.get('exam_id');
    const classGrade = url.searchParams.get('class_grade');
    const section = url.searchParams.get('section');
    const subject = url.searchParams.get('subject');

    if (!examId) {
      return NextResponse.json({ success: false, error: 'Exam ID is required' }, { status: 400 });
    }

    // 1. Fetch exam configuration to verify subjects & marks
    const examResult = await query(
      `SELECT id, title, target_grades, sections, subjects, status, COALESCE(is_locked, false) as is_locked FROM institutional_examinations WHERE id = $1 AND institution_id = $2;`,
      [examId, instId]
    );

    if (examResult.length === 0) {
      return NextResponse.json({ success: false, error: 'Examination not found' }, { status: 404 });
    }

    const exam = examResult[0];

    // 2. Fetch enrolled students for this cohort
    let studentSql = `
      SELECT id, student_code, full_name, class_grade, section, roll_number
      FROM institutional_students
      WHERE institution_id = $1
    `;
    const studentParams: any[] = [instId];

    if (classGrade && classGrade !== 'All') {
      studentParams.push(classGrade);
      studentSql += ` AND class_grade = $${studentParams.length}`;
    }
    if (section && section !== 'All') {
      studentParams.push(section);
      studentSql += ` AND section = $${studentParams.length}`;
    }

    studentSql += ` ORDER BY class_grade ASC, section ASC, roll_number ASC, full_name ASC;`;
    const students = await query(studentSql, studentParams);

    // 3. Fetch existing marks for this exam and subject
    let marksSql = `
      SELECT * FROM institutional_exam_marks
      WHERE institution_id = $1 AND exam_id = $2
    `;
    const marksParams: any[] = [instId, examId];

    if (subject && subject !== 'All') {
      marksParams.push(subject);
      marksSql += ` AND LOWER(TRIM(subject)) = LOWER(TRIM($${marksParams.length}))`;
    }

    const existingMarks = await query(marksSql, marksParams);
    const marksMap: Record<string, any> = {};
    existingMarks.forEach((m) => {
      marksMap[`${m.student_id}_${String(m.subject || '').trim().toLowerCase()}`] = m;
    });

    // 4. Construct entry roster using class-specific papers & curricula before generic exam subjects
    const [examPapers, classSubRows] = await Promise.all([
      query(
        `SELECT subject, subject_id, max_marks, passing_marks, class_grade, section
         FROM institutional_exam_papers
         WHERE institution_id = $1 AND exam_id = $2
         ORDER BY exam_date ASC, subject ASC;`,
        [instId, examId]
      ),
      classGrade && classGrade !== 'All'
        ? query(
            `SELECT cs.subject_id, s.name as subject_name, cs.max_marks, cs.passing_marks
             FROM institutional_class_subjects cs
             JOIN institutional_subjects s ON s.id = cs.subject_id
             JOIN institutional_classes c ON c.id = cs.class_id
             WHERE cs.institution_id = $1
               AND LOWER(TRIM(c.class_grade)) = LOWER(TRIM($2))
               AND ($3 = 'All' OR UPPER(TRIM(c.section)) = UPPER(TRIM($3)))
             ORDER BY s.name ASC;`,
            [instId, classGrade, section || 'All']
          )
        : Promise.resolve([]),
    ]);

    const scopedPapers = examPapers.filter((p: any) => {
      const gOk = !classGrade || classGrade === 'All' || String(p.class_grade || '').toLowerCase() === classGrade.toLowerCase();
      const sOk = !section || section === 'All' || String(p.section || '').toUpperCase() === section.toUpperCase();
      return gOk && sOk;
    });

    const configuredSubjects = Array.isArray(exam.subjects) ? exam.subjects : [];
    const availableSubjectsForClass: { name: string; subject_id?: string | null; max_marks: number | null; passing_marks: number | null }[] = [];
    const seenSubLower = new Set<string>();
    const addAvailable = (name: string, subject_id: string | null | undefined, max_marks: number | null, passing_marks: number | null) => {
      const clean = String(name || '').trim();
      if (!clean || seenSubLower.has(clean.toLowerCase())) return;
      seenSubLower.add(clean.toLowerCase());
      availableSubjectsForClass.push({ name: clean, subject_id: subject_id || null, max_marks: max_marks == null ? null : Number(max_marks), passing_marks: passing_marks == null ? null : Number(passing_marks) });
    };

    scopedPapers.forEach((p: any) => addAvailable(p.subject, p.subject_id, p.max_marks, p.passing_marks));
    (classSubRows as any[]).forEach((cs: any) => addAvailable(cs.subject_name, cs.subject_id, cs.max_marks, cs.passing_marks));
    if (availableSubjectsForClass.length === 0) {
      configuredSubjects.forEach((s: any) =>
        addAvailable(typeof s === 'string' ? s : s?.name, s?.subject_id, s?.max_marks ?? null, s?.passing_marks ?? null)
      );
    }

    const firstSub = availableSubjectsForClass[0]?.name ?? null;
    const activeSubject = subject && subject !== 'All' ? subject : firstSub;
    const matchedSubConfig = activeSubject ? availableSubjectsForClass.find(
      (s) => s.name.toLowerCase() === activeSubject.toLowerCase()
    ) : undefined;
    const defaultMaxMarks = matchedSubConfig?.max_marks ?? null;
    const defaultPassingMarks = matchedSubConfig?.passing_marks ?? null;

    const roster = students.map((stu) => {
      const key = `${stu.id}_${String(activeSubject || '').trim().toLowerCase()}`;
      const existing = marksMap[key];

      return {
        student_id: stu.id,
        student_code: stu.student_code,
        student_name: stu.full_name,
        class_grade: stu.class_grade,
        section: stu.section,
        roll_number: stu.roll_number || '01',
        subject: activeSubject,
        subject_id: existing?.subject_id || matchedSubConfig?.subject_id || null,
        marks_obtained: existing ? existing.marks_obtained : null,
        max_marks: existing ? existing.max_marks : defaultMaxMarks,
        passing_marks: existing ? existing.passing_marks : defaultPassingMarks,
        is_absent: existing ? existing.is_absent : false,
        is_exempt: existing ? existing.is_exempt : false,
        grace_marks: existing ? existing.grace_marks : 0,
        moderation_marks: existing ? existing.moderation_marks : 0,
        retest_requested: existing ? existing.retest_requested : false,
        retest_marks: existing ? existing.retest_marks : null,
        percentage: existing ? existing.percentage : null,
        grade: existing ? existing.grade : null,
        is_pass: existing ? existing.is_pass : true,
        evaluator_name: existing ? existing.evaluator_name : '',
        remarks: existing ? existing.remarks : '',
        status: existing ? existing.status : 'draft',
      };
    });

    return NextResponse.json({
      success: true,
      exam,
      roster,
      availableSubjects: availableSubjectsForClass,
      subjects: availableSubjectsForClass.length > 0 ? availableSubjectsForClass : (Array.isArray(exam.subjects) ? exam.subjects : []),
    });
  } catch (error: any) {
    console.error('Error fetching marks entry roster:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch marks roster' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const body = await request.json();

    const {
      exam_id,
      marks = [],
      evaluator_name = 'Institutional Admin',
      status = 'submitted',
    } = body;

    if (!isValidUUID(exam_id) || !Array.isArray(marks) || marks.length === 0 ||
        marks.some((item) => !item || !isValidUUID(item.student_id) ||
          typeof item.subject !== 'string' || !item.subject.trim() || item.subject.length > 100) ||
        !['draft', 'submitted'].includes(status)) {
      return NextResponse.json({ success: false, error: 'Invalid marks entry payload' }, { status: 400 });
    }

    // Enforce is_locked freeze & load exam grading scale
    const examCheck = await query(
      `SELECT id, title, is_locked, grading_scale_name FROM institutional_examinations WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
      [exam_id, instId]
    );
    if (examCheck.length === 0) {
      return NextResponse.json({ success: false, error: 'Examination not found' }, { status: 404 });
    }
    if (examCheck[0].is_locked) {
      return NextResponse.json(
        { success: false, error: `Examination "${examCheck[0].title}" is locked. Unlock it before modifying marks.` },
        { status: 403 }
      );
    }

    const studentIds = Array.from(new Set(marks.map((item) => item.student_id)));
    const students = await query(
      `SELECT id, student_code, full_name, class_grade, section, roll_number
       FROM institutional_students WHERE institution_id = $1 AND id = ANY($2::uuid[]);`,
      [instId, studentIds]
    );
    if (students.length !== studentIds.length) {
      return NextResponse.json({ success: false, error: 'One or more students were not found in this institution.' }, { status: 404 });
    }
    const studentsById = new Map(students.map((student) => [student.id, student]));
    const invalidScore = marks.some((item) => {
      const score = item.marks_obtained == null ? null : Number(item.marks_obtained);
      const max = Number(item.max_marks);
      const passing = Number(item.passing_marks);
      return !Number.isFinite(max) || max <= 0 || !Number.isFinite(passing) || passing < 0 || passing > max ||
        (score !== null && (!Number.isFinite(score) || score < 0 || score > max)) ||
        [item.grace_marks, item.moderation_marks, item.retest_marks].some((value) =>
          value != null && !Number.isFinite(Number(value)));
    });
    if (invalidScore) {
      return NextResponse.json({ success: false, error: 'Scores must be numeric and within their mark limits.' }, { status: 400 });
    }

    const scaleRows = await query(
      `SELECT scale_name, pass_percentage, grades FROM institutional_grading_scales
       WHERE institution_id = $1 AND (scale_name = $2 OR is_default = true)
       ORDER BY (scale_name = $2) DESC, is_default DESC LIMIT 1;`,
      [instId, examCheck[0].grading_scale_name || '']
    );

    const activeScale = scaleRows[0] || null;
    const activeBands = Array.isArray(activeScale?.grades) ? activeScale.grades : undefined;

    let savedCount = 0;

    for (const item of marks) {
      const student = studentsById.get(item.student_id);
      const marksObt = item.is_absent ? null : (item.marks_obtained !== null && item.marks_obtained !== undefined ? Number(item.marks_obtained) : null);
      const maxMarks = Number(item.max_marks);
      const passMarks = Number(item.passing_marks);
      const grace = Number(item.grace_marks || 0);
      const moderation = Number(item.moderation_marks || 0);

      let effectiveMarks = marksObt !== null ? marksObt + grace + moderation : 0;
      effectiveMarks = Math.min(maxMarks, Math.max(0, effectiveMarks));

      const percentage = marksObt !== null ? Math.round((effectiveMarks / maxMarks) * 1000) / 10 : null;
      const passPct = activeScale?.pass_percentage ? Number(activeScale.pass_percentage) : (passMarks / maxMarks) * 100;
      const { grade, gradePoint, isPass } = percentage !== null
        ? calculateGrade(percentage, passPct, activeBands)
        : { grade: item.is_absent ? 'AB' : (item.is_exempt ? 'EX' : null), gradePoint: 0, isPass: false };

      const resolvedSub = await ensureCanonicalSubject(instId, { subject_id: item.subject_id, name: item.subject, max_marks: maxMarks, passing_marks: passMarks });
      const canonicalSubName = resolvedSub?.name || item.subject;
      const canonicalSubId = resolvedSub?.id || item.subject_id || null;

      await query(
        `
        INSERT INTO institutional_exam_marks (
          institution_id, exam_id, student_id, student_code, student_name,
          class_grade, section, roll_number, subject, subject_id, marks_obtained, max_marks,
          passing_marks, is_absent, is_exempt, grace_marks, moderation_marks,
          retest_requested, retest_marks, percentage, grade, grade_point,
          is_pass, evaluator_name, remarks, status, updated_at
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
          $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, NOW()
        )
        ON CONFLICT (institution_id, exam_id, student_id, subject)
        DO UPDATE SET
          subject_id = COALESCE(EXCLUDED.subject_id, institutional_exam_marks.subject_id),
          marks_obtained = EXCLUDED.marks_obtained,
          max_marks = EXCLUDED.max_marks,
          passing_marks = EXCLUDED.passing_marks,
          is_absent = EXCLUDED.is_absent,
          is_exempt = EXCLUDED.is_exempt,
          grace_marks = EXCLUDED.grace_marks,
          moderation_marks = EXCLUDED.moderation_marks,
          retest_requested = EXCLUDED.retest_requested,
          retest_marks = EXCLUDED.retest_marks,
          percentage = EXCLUDED.percentage,
          grade = EXCLUDED.grade,
          grade_point = EXCLUDED.grade_point,
          is_pass = EXCLUDED.is_pass,
          evaluator_name = EXCLUDED.evaluator_name,
          remarks = EXCLUDED.remarks,
          status = EXCLUDED.status,
          updated_at = NOW();
        `,
        [
          instId,
          exam_id,
          student.id,
          student.student_code,
          student.full_name,
          student.class_grade,
          student.section,
          student.roll_number || '01',
          canonicalSubName,
          canonicalSubId,
          marksObt,
          maxMarks,
          passMarks,
          Boolean(item.is_absent),
          Boolean(item.is_exempt),
          grace,
          moderation,
          Boolean(item.retest_requested),
          item.retest_marks !== null && item.retest_marks !== undefined ? Number(item.retest_marks) : null,
          percentage,
          grade,
          gradePoint,
          isPass,
          evaluator_name,
          item.remarks || null,
          status,
        ]
      );

      savedCount++;
    }

    // Auto update examination status to 'Marks Entry' if it was 'Scheduled' or 'Draft'
    await query(
      `
      UPDATE institutional_examinations
      SET status = CASE WHEN status IN ('Draft', 'Scheduled', 'Ongoing') THEN 'Marks Entry' ELSE status END,
          updated_at = NOW()
      WHERE id = $1 AND institution_id = $2;
      `,
      [exam_id, instId]
    );

    // Audit trail
    await query(
      `
      INSERT INTO institutional_result_audits (
        institution_id, exam_id, action, actor_name, actor_role, details
      )
      VALUES ($1, $2, 'MARKS_SAVED', $3, 'Academic Evaluator', $4);
      `,
      [
        instId,
        exam_id,
        evaluator_name,
        `Saved marks for ${savedCount} student evaluations (Status: ${status})`,
      ]
    );

    invalidateCache('api_institution_results_');
    invalidateCache('api_institution_analytics_');
    invalidateCache('api_institution_exams_');

    return NextResponse.json({
      success: true,
      savedCount,
      message: `Successfully evaluated and saved ${savedCount} student marks records.`,
    });
  } catch (error: any) {
    console.error('Error saving marks:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to save student marks' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
