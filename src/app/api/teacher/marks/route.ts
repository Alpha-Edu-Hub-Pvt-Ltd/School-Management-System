import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { resolveAuthorizedTeacher } from '@/lib/auth/guards';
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

async function getTeacherAssignedGradeSections(
  institutionId: string,
  teacherId: string,
  academicDuties: any
): Promise<Set<string>> {
  const [classes, classSubjects, slots] = await Promise.all([
    query<{
      id: string;
      class_grade: string;
      section: string | null;
      homeroom_teacher_id: string | null;
    }>(
      `SELECT id::text, REGEXP_REPLACE(class_grade, '^Class\\s*', '', 'i') AS class_grade,
              section, homeroom_teacher_id::text
       FROM institutional_classes
       WHERE institution_id = $1::uuid AND is_active = true;`,
      [institutionId]
    ),
    query<{ class_id: string }>(
      `SELECT class_id::text FROM institutional_class_subjects
       WHERE institution_id = $1::uuid AND teacher_id = $2::uuid;`,
      [institutionId, teacherId]
    ).catch(fallbackOnOptionalError([])),
    query<{ grade: string | null; section: string | null }>(
      `SELECT grade, section FROM institutional_timetable_master
       WHERE teacher_id = $1::uuid AND status = 'published';`,
      [teacherId]
    ).catch(fallbackOnOptionalError([])),
  ]);

  const classIdSet = new Set(classSubjects.map((r) => String(r.class_id)));
  const allowed = new Set<string>();
  const addKey = (grade: string | null | undefined, section: string | null | undefined) => {
    const g = String(grade || '').replace(/\D/g, '');
    const s = String(section || '').trim().toUpperCase();
    if (g) allowed.add(`${g}|${s}`);
  };

  for (const c of classes) {
    if (c.homeroom_teacher_id === teacherId || classIdSet.has(c.id)) {
      addKey(c.class_grade, c.section);
    }
  }
  for (const slot of slots) {
    addKey(slot.grade, slot.section);
  }
  const duties = typeof academicDuties === 'string'
    ? (() => { try { return JSON.parse(academicDuties); } catch { return {}; } })()
    : (academicDuties || {});
  if (Array.isArray(duties.classes_taught)) {
    for (const raw of duties.classes_taught) {
      const m = String(raw || '').match(/(?:Class\s*)?(\d+)\s*[-\s]*([A-Za-z])?/i);
      if (m?.[1]) addKey(m[1], m[2] || '');
    }
  }
  return allowed;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const staffId = url.searchParams.get('staff_id') || url.searchParams.get('teacher_id');
    const examId = url.searchParams.get('exam_id');
    const classGrade = url.searchParams.get('class_grade');
    const section = url.searchParams.get('section');
    const subject = url.searchParams.get('subject');

    const auth = await resolveAuthorizedTeacher<any>(
      request,
      staffId,
      'id, institution_id, full_name, academic_duties'
    );
    if (!auth.ok) return auth.response;

    const teacher = auth.teacher;
    if (!teacher || !teacher.institution_id || !isValidUUID(teacher.institution_id)) {
      return NextResponse.json({ success: false, error: 'Teacher record not found.' }, { status: 404 });
    }
    const instId = teacher.institution_id;

    if (!examId || !isValidUUID(examId)) {
      return NextResponse.json({ success: false, error: 'A valid exam ID is required.' }, { status: 400 });
    }

    const examResult = await query(
      `SELECT id, title, target_grades, sections, subjects, status, COALESCE(is_locked, false) as is_locked
       FROM institutional_examinations
       WHERE id = $1::uuid AND institution_id = $2::uuid LIMIT 1;`,
      [examId, instId]
    );
    if (examResult.length === 0) {
      return NextResponse.json({ success: false, error: 'Examination not found.' }, { status: 404 });
    }
    const exam = examResult[0];

    const gradeDigits = classGrade ? classGrade.replace(/\D/g, '') : '';
    const normSection = section ? section.trim().toUpperCase() : '';

    if (auth.actor.role === 'faculty' && gradeDigits) {
      const allowed = await getTeacherAssignedGradeSections(instId, teacher.id, teacher.academic_duties);
      if (!allowed.has(`${gradeDigits}|${normSection}`) && !allowed.has(`${gradeDigits}|`)) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Class is not assigned to this faculty member.' },
          { status: 403 }
        );
      }
    }

    let studentSql = `
      SELECT id, student_code, full_name, class_grade, section, roll_number
      FROM institutional_students
      WHERE deleted_at IS NULL AND institution_id = $1::uuid
    `;
    const studentParams: any[] = [instId];
    if (gradeDigits) {
      studentParams.push(gradeDigits);
      studentSql += ` AND REGEXP_REPLACE(class_grade, '\\D', '', 'g') = $${studentParams.length}`;
    }
    if (normSection) {
      studentParams.push(normSection);
      studentSql += ` AND UPPER(TRIM(section)) = $${studentParams.length}`;
    }
    studentSql += ` ORDER BY class_grade ASC, section ASC, roll_number ASC, full_name ASC;`;

    const [students, existingMarks, examPapers, classSubRows] = await Promise.all([
      query(studentSql, studentParams),
      query(
        `SELECT * FROM institutional_exam_marks
         WHERE institution_id = $1::uuid AND exam_id = $2::uuid${subject ? ' AND LOWER(TRIM(subject)) = LOWER(TRIM($3))' : ''};`,
        subject ? [instId, examId, subject] : [instId, examId]
      ),
      query(
        `SELECT subject, subject_id, max_marks, passing_marks, class_grade, section
         FROM institutional_exam_papers
         WHERE institution_id = $1::uuid AND exam_id = $2::uuid
         ORDER BY exam_date ASC, subject ASC;`,
        [instId, examId]
      ),
      gradeDigits
        ? query(
            `SELECT cs.subject_id, s.name as subject_name, cs.max_marks, cs.passing_marks
             FROM institutional_class_subjects cs
             JOIN institutional_subjects s ON s.id = cs.subject_id
             JOIN institutional_classes c ON c.id = cs.class_id
             WHERE cs.institution_id = $1::uuid
               AND REGEXP_REPLACE(c.class_grade, '\\D', '', 'g') = $2
               AND ($3 = '' OR UPPER(TRIM(c.section)) = $3)
             ORDER BY s.name ASC;`,
            [instId, gradeDigits, normSection]
          )
        : Promise.resolve([]),
    ]);

    const marksMap: Record<string, any> = {};
    existingMarks.forEach((m: any) => {
      marksMap[`${m.student_id}_${String(m.subject || '').trim().toLowerCase()}`] = m;
    });

    const availableSubjects: { name: string; subject_id?: string | null; max_marks: number | null; passing_marks: number | null }[] = [];
    const seenSubLower = new Set<string>();
    const addAvailable = (name: string, subject_id: string | null | undefined, max_marks: number | null, passing_marks: number | null) => {
      const clean = String(name || '').trim();
      if (!clean || seenSubLower.has(clean.toLowerCase())) return;
      seenSubLower.add(clean.toLowerCase());
      availableSubjects.push({
        name: clean,
        subject_id: subject_id || null,
        max_marks: max_marks == null ? null : Number(max_marks),
        passing_marks: passing_marks == null ? null : Number(passing_marks),
      });
    };

    examPapers
      .filter((p: any) => {
        const pg = String(p.class_grade || '').replace(/\D/g, '');
        const ps = String(p.section || '').trim().toUpperCase();
        return (!gradeDigits || !pg || pg === gradeDigits) && (!normSection || !ps || ps === normSection);
      })
      .forEach((p: any) => addAvailable(p.subject, p.subject_id, p.max_marks, p.passing_marks));
    (classSubRows as any[]).forEach((cs: any) => addAvailable(cs.subject_name, cs.subject_id, cs.max_marks, cs.passing_marks));
    if (availableSubjects.length === 0 && Array.isArray(exam.subjects)) {
      exam.subjects.forEach((s: any) =>
        addAvailable(typeof s === 'string' ? s : s?.name, s?.subject_id, s?.max_marks ?? null, s?.passing_marks ?? null)
      );
    }

    const activeSubject = subject || availableSubjects[0]?.name || null;
    const matchedSubConfig = activeSubject
      ? availableSubjects.find((s) => s.name.toLowerCase() === activeSubject.toLowerCase())
      : undefined;

    const roster = students.map((stu: any) => {
      const existing = activeSubject ? marksMap[`${stu.id}_${activeSubject.trim().toLowerCase()}`] : null;
      return {
        student_id: stu.id,
        student_code: stu.student_code,
        student_name: stu.full_name,
        class_grade: stu.class_grade,
        section: stu.section,
        roll_number: stu.roll_number || '—',
        subject: activeSubject,
        subject_id: existing?.subject_id || matchedSubConfig?.subject_id || null,
        marks_obtained: existing ? existing.marks_obtained : null,
        max_marks: existing ? existing.max_marks : (matchedSubConfig?.max_marks ?? 100),
        passing_marks: existing ? existing.passing_marks : (matchedSubConfig?.passing_marks ?? 33),
        is_absent: existing ? existing.is_absent : false,
        percentage: existing ? existing.percentage : null,
        grade: existing ? existing.grade : null,
        remarks: existing ? existing.remarks : '',
        status: existing ? existing.status : 'draft',
      };
    });

    return NextResponse.json({
      success: true,
      exam,
      roster,
      availableSubjects,
      activeSubject,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch marks roster.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const staffId = typeof body?.staff_id === 'string' ? body.staff_id.trim() : null;
    const { exam_id, marks = [], status = 'submitted' } = body || {};

    const auth = await resolveAuthorizedTeacher<any>(
      request,
      staffId,
      'id, institution_id, full_name, academic_duties'
    );
    if (!auth.ok) return auth.response;

    const teacher = auth.teacher;
    if (!teacher || !teacher.institution_id || !isValidUUID(teacher.institution_id)) {
      return NextResponse.json({ success: false, error: 'Teacher record not found.' }, { status: 404 });
    }
    const instId = teacher.institution_id;

    if (
      !isValidUUID(exam_id) ||
      !Array.isArray(marks) ||
      marks.length === 0 ||
      marks.some((item: any) => !item || !isValidUUID(item.student_id) || typeof item.subject !== 'string' || !item.subject.trim() || item.subject.length > 100) ||
      !['draft', 'submitted'].includes(status)
    ) {
      return NextResponse.json({ success: false, error: 'Invalid marks entry payload.' }, { status: 400 });
    }

    const examCheck = await query(
      `SELECT id, title, is_locked, grading_scale_name FROM institutional_examinations WHERE id = $1::uuid AND institution_id = $2::uuid LIMIT 1;`,
      [exam_id, instId]
    );
    if (examCheck.length === 0) {
      return NextResponse.json({ success: false, error: 'Examination not found.' }, { status: 404 });
    }
    if (examCheck[0].is_locked) {
      return NextResponse.json(
        { success: false, error: `Examination "${examCheck[0].title}" is locked.` },
        { status: 403 }
      );
    }

    const studentIds = Array.from(new Set(marks.map((item: any) => item.student_id)));
    const students = await query(
      `SELECT id, student_code, full_name, class_grade, section, roll_number
       FROM institutional_students
       WHERE deleted_at IS NULL AND institution_id = $1::uuid AND id = ANY($2::uuid[]);`,
      [instId, studentIds]
    );
    if (students.length !== studentIds.length) {
      return NextResponse.json({ success: false, error: 'One or more students were not found in this institution.' }, { status: 404 });
    }

    if (auth.actor.role === 'faculty') {
      const allowed = await getTeacherAssignedGradeSections(instId, teacher.id, teacher.academic_duties);
      const unauthorized = students.some((s: any) => {
        const g = String(s.class_grade || '').replace(/\D/g, '');
        const sec = String(s.section || '').trim().toUpperCase();
        return !allowed.has(`${g}|${sec}`) && !allowed.has(`${g}|`);
      });
      if (unauthorized) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: You can only submit marks for your assigned classes.' },
          { status: 403 }
        );
      }
    }

    const invalidScore = marks.some((item: any) => {
      const score = item.marks_obtained == null ? null : Number(item.marks_obtained);
      const max = Number(item.max_marks);
      const passing = Number(item.passing_marks);
      return !Number.isFinite(max) || max <= 0 || !Number.isFinite(passing) || passing < 0 || passing > max ||
        (score !== null && (!Number.isFinite(score) || score < 0 || score > max));
    });
    if (invalidScore) {
      return NextResponse.json({ success: false, error: 'Scores must be numeric and within their mark limits.' }, { status: 400 });
    }

    const scaleRows = await query(
      `SELECT scale_name, pass_percentage, grades FROM institutional_grading_scales
       WHERE institution_id = $1::uuid AND (scale_name = $2 OR is_default = true)
       ORDER BY (scale_name = $2) DESC, is_default DESC LIMIT 1;`,
      [instId, examCheck[0].grading_scale_name || '']
    );
    const activeScale = scaleRows[0] || null;
    const activeBands = Array.isArray(activeScale?.grades) ? activeScale.grades : undefined;

    const studentsById = new Map(students.map((s: any) => [s.id, s]));
    let savedCount = 0;

    for (const item of marks) {
      const student: any = studentsById.get(item.student_id);
      const marksObt = item.is_absent ? null : (item.marks_obtained != null ? Number(item.marks_obtained) : null);
      const maxMarks = Number(item.max_marks);
      const passMarks = Number(item.passing_marks);
      const percentage = marksObt !== null ? Math.round((marksObt / maxMarks) * 1000) / 10 : null;
      const passPct = activeScale?.pass_percentage ? Number(activeScale.pass_percentage) : (passMarks / maxMarks) * 100;
      const { grade, gradePoint, isPass } = percentage !== null
        ? calculateGrade(percentage, passPct, activeBands)
        : { grade: item.is_absent ? 'AB' : null, gradePoint: 0, isPass: false };

      const resolvedSub = await ensureCanonicalSubject(instId, {
        subject_id: item.subject_id,
        name: item.subject,
        max_marks: maxMarks,
        passing_marks: passMarks,
      });

      await query(
        `INSERT INTO institutional_exam_marks (
           institution_id, exam_id, student_id, student_code, student_name,
           class_grade, section, roll_number, subject, subject_id, marks_obtained, max_marks,
           passing_marks, is_absent, is_exempt, grace_marks, moderation_marks,
           retest_requested, retest_marks, percentage, grade, grade_point,
           is_pass, evaluator_name, remarks, status, updated_at
         )
         VALUES (
           $1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, false, 0, 0,
           false, NULL, $15, $16, $17, $18, $19, $20, $21, NOW()
         )
         ON CONFLICT (institution_id, exam_id, student_id, subject)
         DO UPDATE SET
           subject_id = COALESCE(EXCLUDED.subject_id, institutional_exam_marks.subject_id),
           marks_obtained = EXCLUDED.marks_obtained,
           max_marks = EXCLUDED.max_marks,
           passing_marks = EXCLUDED.passing_marks,
           is_absent = EXCLUDED.is_absent,
           percentage = EXCLUDED.percentage,
           grade = EXCLUDED.grade,
           grade_point = EXCLUDED.grade_point,
           is_pass = EXCLUDED.is_pass,
           evaluator_name = EXCLUDED.evaluator_name,
           remarks = EXCLUDED.remarks,
           status = EXCLUDED.status,
           updated_at = NOW();`,
        [
          instId,
          exam_id,
          student.id,
          student.student_code,
          student.full_name,
          student.class_grade,
          student.section,
          student.roll_number || '—',
          resolvedSub?.name || item.subject,
          resolvedSub?.id || item.subject_id || null,
          marksObt,
          maxMarks,
          passMarks,
          Boolean(item.is_absent),
          percentage,
          grade,
          gradePoint,
          isPass,
          teacher.full_name || 'Faculty',
          item.remarks ? String(item.remarks).trim().slice(0, 250) : null,
          status,
        ]
      );
      savedCount++;
    }

    invalidateCache(`api_institution_`);
    invalidateCache(`api_teacher_`);

    return NextResponse.json({
      success: true,
      savedCount,
      message: `Saved marks for ${savedCount} student(s).`,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to save marks.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
