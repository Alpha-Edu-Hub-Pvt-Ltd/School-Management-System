import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';
import { ensureCanonicalSubject, syncClassSubjectsJsonb } from '@/lib/subjects';

export const dynamic = 'force-dynamic';

const DEFAULT_SCHOOL_SUBJECTS = [
  { name: 'English', code: 'ENG', category: 'Language', default_max_marks: 100, default_passing_marks: 33 },
  { name: 'Mathematics', code: 'MATH', category: 'Core', default_max_marks: 100, default_passing_marks: 33 },
  { name: 'Science', code: 'SCI', category: 'Core', default_max_marks: 100, default_passing_marks: 33 },
  { name: 'Social Science', code: 'SST', category: 'Core', default_max_marks: 100, default_passing_marks: 33 },
  { name: 'Hindi', code: 'HIN', category: 'Language', default_max_marks: 100, default_passing_marks: 33 },
  { name: 'Computer Science', code: 'CS', category: 'Elective', default_max_marks: 100, default_passing_marks: 33 },
  { name: 'Physics', code: 'PHY', category: 'Core', default_max_marks: 100, default_passing_marks: 33 },
  { name: 'Chemistry', code: 'CHEM', category: 'Core', default_max_marks: 100, default_passing_marks: 33 },
  { name: 'Biology', code: 'BIO', category: 'Core', default_max_marks: 100, default_passing_marks: 33 },
  { name: 'Accountancy', code: 'ACC', category: 'Core', default_max_marks: 100, default_passing_marks: 33 },
  { name: 'Economics', code: 'ECO', category: 'Core', default_max_marks: 100, default_passing_marks: 33 },
  { name: 'Business Studies', code: 'BST', category: 'Core', default_max_marks: 100, default_passing_marks: 33 },
];

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: true, subjects: [], classSubjects: [] });
    }

    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('class_id');

    const [subjects, classSubjects] = await Promise.all([
      query(
        `SELECT s.*,
                (SELECT COUNT(*)::int FROM institutional_class_subjects cs WHERE cs.subject_id = s.id) as assigned_classes_count
         FROM institutional_subjects s
         WHERE s.institution_id = $1 AND s.is_active = true
         ORDER BY s.name ASC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT cs.*, s.name as subject_name, s.code as subject_code, s.category,
                c.class_grade, c.section, c.class_label,
                st.full_name as resolved_teacher_name
         FROM institutional_class_subjects cs
         JOIN institutional_subjects s ON s.id = cs.subject_id
         JOIN institutional_classes c ON c.id = cs.class_id
         LEFT JOIN institutional_staff st ON st.id = cs.teacher_id
         WHERE cs.institution_id = $1
           AND s.is_active = true
           AND COALESCE(c.is_active, true) = true
           ${classId && isValidUUID(classId) ? 'AND cs.class_id = $2' : ''}
         ORDER BY c.class_grade ASC, c.section ASC, s.name ASC;`,
        classId && isValidUUID(classId) ? [instId, classId] : [instId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    return NextResponse.json({
      success: true,
      subjects,
      classSubjects,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Failed to load subjects' }, { status: getHttpErrorStatus(error) });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Active institution required' }, { status: 400 });
    }

    const body = await request.json();
    const action = body.action || 'create_subject';

    if (action === 'seed_defaults') {
      let insertedCount = 0;
      for (const s of DEFAULT_SCHOOL_SUBJECTS) {
        const res = await ensureCanonicalSubject(instId, {
          name: s.name,
          code: s.code,
          category: s.category,
          max_marks: s.default_max_marks,
          passing_marks: s.default_passing_marks,
        });
        if (res) insertedCount++;
      }
      invalidateCache('api_institution_');
      return NextResponse.json({ success: true, count: insertedCount, message: `Loaded ${insertedCount} standard subjects` });
    }

    if (action === 'assign_class_subject') {
      const {
        class_id,
        subject_id,
        subject_name,
        code,
        category = 'Core',
        teacher_id = null,
        max_marks = 100,
        passing_marks = 33,
        periods_per_week = 5,
        is_elective = false,
      } = body;

      if (!class_id || !isValidUUID(class_id)) {
        return NextResponse.json({ success: false, error: 'Class ID required' }, { status: 400 });
      }

      const sub = await ensureCanonicalSubject(instId, {
        subject_id,
        name: subject_name,
        code,
        category,
        max_marks: Number(max_marks) || 100,
        passing_marks: Number(passing_marks) ?? 33,
      });

      if (!sub) {
        return NextResponse.json({ success: false, error: 'Subject ID or name required' }, { status: 400 });
      }

      let validTeacherId: string | null = null;
      let teacherName: string | null = null;
      if (teacher_id && isValidUUID(teacher_id)) {
        const tRows = await query(
          `SELECT id, full_name FROM institutional_staff WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
          [teacher_id, instId]
        ).catch(fallbackOnOptionalError([]));
        if (tRows.length > 0) {
          validTeacherId = tRows[0].id;
          teacherName = tRows[0].full_name;
        }
      }

      const row = await query(
        `INSERT INTO institutional_class_subjects (
           institution_id, class_id, subject_id, teacher_id, teacher_name,
           max_marks, passing_marks, periods_per_week, is_elective
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (institution_id, class_id, subject_id)
         DO UPDATE SET
           teacher_id = EXCLUDED.teacher_id,
           teacher_name = EXCLUDED.teacher_name,
           max_marks = EXCLUDED.max_marks,
           passing_marks = EXCLUDED.passing_marks,
           periods_per_week = EXCLUDED.periods_per_week,
           is_elective = EXCLUDED.is_elective,
           updated_at = NOW()
         RETURNING *;`,
        [
          instId,
          class_id,
          sub.id,
          validTeacherId,
          teacherName,
          Number(max_marks) || sub.default_max_marks || 100,
          passing_marks !== undefined && passing_marks !== '' ? Number(passing_marks) : sub.default_passing_marks || 33,
          Number(periods_per_week) || 5,
          Boolean(is_elective),
        ]
      );

      await syncClassSubjectsJsonb(instId, class_id);
      invalidateCache('api_institution_');
      return NextResponse.json({
        success: true,
        classSubject: { ...row[0], subject_name: sub.name, subject_code: sub.code, category: sub.category },
        message: `${sub.name} mapped to class`,
      });
    }

    if (action === 'sync_staff_subjects') {
      const { staff_id, subject_ids = [], max_periods_per_week = 30 } = body;
      if (!staff_id || !isValidUUID(staff_id)) {
        return NextResponse.json({ success: false, error: 'Valid staff_id required' }, { status: 400 });
      }
      const validIds: string[] = Array.isArray(subject_ids)
        ? subject_ids.filter((sid: unknown) => typeof sid === 'string' && isValidUUID(sid))
        : [];

      if (validIds.length === 0) {
        await query(
          `DELETE FROM institutional_staff_subjects WHERE institution_id = $1 AND staff_id = $2;`,
          [instId, staff_id]
        );
      } else {
        await query(
          `DELETE FROM institutional_staff_subjects
           WHERE institution_id = $1 AND staff_id = $2 AND NOT (subject_id = ANY($3::uuid[]));`,
          [instId, staff_id, validIds]
        );
        for (const sid of validIds) {
          await query(
            `INSERT INTO institutional_staff_subjects (institution_id, staff_id, subject_id, max_periods_per_week)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (institution_id, staff_id, subject_id)
             DO UPDATE SET max_periods_per_week = EXCLUDED.max_periods_per_week, updated_at = NOW();`,
            [instId, staff_id, sid, Number(max_periods_per_week) || 30]
          );
        }
      }
      invalidateCache('api_institution_');
      return NextResponse.json({ success: true, count: validIds.length, message: 'Teacher subjects updated' });
    }

    if (action === 'assign_student_elective') {
      const { class_id, student_id, subject_id, academic_year = '2026-2027' } = body;
      if (!isValidUUID(class_id) || !isValidUUID(student_id) || !isValidUUID(subject_id)) {
        return NextResponse.json({ success: false, error: 'class_id, student_id, and subject_id required' }, { status: 400 });
      }
      const inserted = await query(
        `INSERT INTO student_subject_enrollments (institution_id, class_id, student_id, subject_id, academic_year, status)
         VALUES ($1, $2, $3, $4, $5, 'ACTIVE')
         ON CONFLICT (institution_id, class_id, student_id, subject_id, academic_year)
         DO UPDATE SET status = 'ACTIVE'
         RETURNING *;`,
        [instId, class_id, student_id, subject_id, String(academic_year)]
      );
      invalidateCache('api_institution_');
      return NextResponse.json({ success: true, enrollment: inserted[0] });
    }

    // Default: create canonical subject
    const name = String(body.name || '').trim();
    const code = String(body.code || name.replace(/[^A-Za-z0-9]/g, '').slice(0, 4)).trim().toUpperCase();
    if (!name) {
      return NextResponse.json({ success: false, error: 'Subject name required' }, { status: 400 });
    }

    const dup = await query(
      `SELECT id FROM institutional_subjects
       WHERE institution_id = $1 AND (LOWER(TRIM(name)) = LOWER($2) OR UPPER(TRIM(code)) = UPPER($3))
       LIMIT 1;`,
      [instId, name, code]
    );
    if (dup.length > 0) {
      return NextResponse.json({ success: false, error: `Subject "${name}" or code "${code}" already exists.` }, { status: 409 });
    }

    const inserted = await query(
      `INSERT INTO institutional_subjects (
         institution_id, name, code, category, default_max_marks, default_passing_marks, is_elective
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *;`,
      [
        instId,
        name,
        code,
        String(body.category || 'Core').trim(),
        Number(body.default_max_marks) || 100,
        body.default_passing_marks !== undefined ? Number(body.default_passing_marks) : 33,
        Boolean(body.is_elective),
      ]
    );

    invalidateCache('api_institution_');
    return NextResponse.json({ success: true, subject: inserted[0], message: `Created subject ${name}` });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Operation failed' }, { status: getHttpErrorStatus(error) });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const body = await request.json();
    const { id, name, code, category, default_max_marks, default_passing_marks, is_elective } = body;

    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Subject ID required' }, { status: 400 });
    }

    const updated = await query(
      `UPDATE institutional_subjects
       SET name = COALESCE($1, name),
           code = COALESCE($2, code),
           category = COALESCE($3, category),
           default_max_marks = COALESCE($4, default_max_marks),
           default_passing_marks = COALESCE($5, default_passing_marks),
           is_elective = COALESCE($6, is_elective),
           updated_at = NOW()
       WHERE id = $7 AND institution_id = $8
       RETURNING *;`,
      [
        name ? String(name).trim() : null,
        code ? String(code).trim().toUpperCase() : null,
        category || null,
        default_max_marks ? Number(default_max_marks) : null,
        default_passing_marks !== undefined ? Number(default_passing_marks) : null,
        typeof is_elective === 'boolean' ? is_elective : null,
        id,
        instId,
      ]
    );

    if (updated.length === 0) {
      return NextResponse.json({ success: false, error: 'Subject not found' }, { status: 404 });
    }

    const canonicalName = updated[0].name;

    // Propagate canonical name to timetable, exam papers, marks, and class JSONB arrays
    await Promise.all([
      query(
        `UPDATE institutional_timetable_master SET subject = $1, updated_at = NOW() WHERE institution_id = $2 AND subject_id = $3;`,
        [canonicalName, instId, id]
      ).catch(() => {}),
      query(
        `UPDATE institutional_exam_papers SET subject = $1, updated_at = NOW() WHERE institution_id = $2 AND subject_id = $3;`,
        [canonicalName, instId, id]
      ).catch(() => {}),
      query(
        `UPDATE institutional_exam_marks SET subject = $1, updated_at = NOW() WHERE institution_id = $2 AND subject_id = $3;`,
        [canonicalName, instId, id]
      ).catch(() => {}),
    ]);

    const mappedClasses = await query(
      `SELECT DISTINCT class_id FROM institutional_class_subjects WHERE institution_id = $1 AND subject_id = $2;`,
      [instId, id]
    ).catch(fallbackOnOptionalError([]));
    for (const c of mappedClasses) {
      await syncClassSubjectsJsonb(instId, c.class_id);
    }

    invalidateCache('api_institution_');
    invalidateCache('api_teacher_');
    return NextResponse.json({ success: true, subject: updated[0], message: `Updated subject ${canonicalName}` });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Update failed' }, { status: getHttpErrorStatus(error) });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const { searchParams } = new URL(request.url);
    const classSubjectId = searchParams.get('class_subject_id');
    const studentElectiveId = searchParams.get('student_elective_id');
    const id = searchParams.get('id');

    if (studentElectiveId && isValidUUID(studentElectiveId)) {
      await query(
        `DELETE FROM student_subject_enrollments WHERE id = $1 AND institution_id = $2;`,
        [studentElectiveId, instId]
      );
      invalidateCache('api_institution_');
      return NextResponse.json({ success: true, message: 'Elective removed' });
    }

    if (classSubjectId && isValidUUID(classSubjectId)) {
      const removed = await query(
        `DELETE FROM institutional_class_subjects WHERE id = $1 AND institution_id = $2 RETURNING class_id;`,
        [classSubjectId, instId]
      );
      if (removed.length > 0) {
        await syncClassSubjectsJsonb(instId, removed[0].class_id);
      }
      invalidateCache('api_institution_');
      return NextResponse.json({ success: true, message: 'Subject unmapped from class' });
    }

    if (id && isValidUUID(id)) {
      await query(
        `UPDATE institutional_subjects
         SET is_active = FALSE, updated_at = NOW()
         WHERE id = $1 AND institution_id = $2;`,
        [id, instId]
      );
      invalidateCache('api_institution_');
      return NextResponse.json({ success: true, archived: true, message: 'Subject deactivated (archived)' });
    }

    return NextResponse.json({ success: false, error: 'Missing id parameter' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Delete failed' }, { status: getHttpErrorStatus(error) });
  }
}
