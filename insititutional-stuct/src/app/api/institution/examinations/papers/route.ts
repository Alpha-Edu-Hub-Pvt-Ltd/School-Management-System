import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';
import { ensureCanonicalSubject } from '@/lib/subjects';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Active institution required' }, { status: 400 });
    }

    const body = await request.json();

    // Populate missing exam papers per target class using each class's mapped institutional_class_subjects
    if (body.action === 'populate_from_curricula') {
      const { exam_id } = body;
      if (!exam_id) {
        return NextResponse.json({ success: false, error: 'exam_id is required' }, { status: 400 });
      }
      const examRows = await query(
        `SELECT id, target_grades, sections, start_date, status FROM institutional_examinations WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [exam_id, instId]
      );
      if (examRows.length === 0) {
        return NextResponse.json({ success: false, error: 'Examination not found' }, { status: 404 });
      }
      const exam = examRows[0];
      const grades: string[] = Array.isArray(exam.target_grades) ? exam.target_grades : [];
      const sections: string[] = Array.isArray(exam.sections) ? exam.sections : ['A'];

      const [classes, classSubs, existingPapers] = await Promise.all([
        query(`SELECT id, class_grade, section, room_number, subjects FROM institutional_classes WHERE institution_id = $1 AND is_active = true;`, [instId]),
        query(
          `SELECT cs.class_id, cs.subject_id, cs.max_marks, cs.passing_marks, s.name as subject_name, s.code as subject_code
           FROM institutional_class_subjects cs
           JOIN institutional_subjects s ON s.id = cs.subject_id
           WHERE cs.institution_id = $1
           ORDER BY s.name ASC;`,
          [instId]
        ),
        query(`SELECT class_grade, section, LOWER(subject) as sub_lower FROM institutional_exam_papers WHERE exam_id = $1 AND institution_id = $2;`, [exam_id, instId]),
      ]);

      const existingSet = new Set(existingPapers.map((p: any) => `${p.class_grade}::${p.section}::${p.sub_lower}`));
      const byClassId = new Map<string, any[]>();
      classSubs.forEach((cs: any) => {
        if (!byClassId.has(cs.class_id)) byClassId.set(cs.class_id, []);
        byClassId.get(cs.class_id)!.push(cs);
      });

      const baseDate = exam.start_date ? new Date(exam.start_date) : new Date();
      let addedCount = 0;

      for (const cls of classes) {
        const gMatch = grades.length === 0 || grades.some((tg) => tg.toLowerCase() === String(cls.class_grade || '').toLowerCase());
        const sMatch = sections.length === 0 || sections.some((ts) => ts.toUpperCase() === String(cls.section || 'A').toUpperCase());
        if (!gMatch || !sMatch) continue;

        let subs = byClassId.get(cls.id) || [];
        if (subs.length === 0 && Array.isArray(cls.subjects) && cls.subjects.length > 0) {
          for (const subName of cls.subjects) {
            const c = await ensureCanonicalSubject(instId, { name: subName });
            if (c) subs.push({ subject_id: c.id, subject_name: c.name, subject_code: c.code, max_marks: c.default_max_marks, passing_marks: c.default_passing_marks });
          }
        }

        for (let i = 0; i < subs.length; i++) {
          const s = subs[i];
          const key = `${cls.class_grade}::${cls.section}::${s.subject_name.toLowerCase()}`;
          if (existingSet.has(key)) continue;

          const examDate = new Date(baseDate);
          examDate.setDate(baseDate.getDate() + i * 2);
          const dateStr = examDate.toISOString().slice(0, 10);

          await query(
            `INSERT INTO institutional_exam_papers (
               institution_id, exam_id, class_id, class_grade, section, subject, subject_id,
               paper_code, exam_date, start_time, end_time, duration_minutes,
               max_marks, passing_marks, exam_mode, room_number, status
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, '09:00 AM', '12:00 PM', 180, $10, $11, 'Written', $12, $13);`,
            [
              instId,
              exam_id,
              cls.id,
              cls.class_grade,
              cls.section,
              s.subject_name,
              s.subject_id || null,
              `${s.subject_code}-${String(cls.class_grade).replace(/\D/g, '') || '01'}`,
              dateStr,
              Number(s.max_marks) || 100,
              s.passing_marks !== undefined ? Number(s.passing_marks) : 33,
              cls.room_number || null,
              exam.status === 'Published' ? 'Published' : 'Scheduled',
            ]
          );
          existingSet.add(key);
          addedCount++;
        }
      }

      invalidateCache('api_institution_exams_');
      return NextResponse.json({
        success: true,
        addedCount,
        message: addedCount > 0 ? `Added ${addedCount} class-specific subject paper(s).` : 'All class curriculum subjects already have papers scheduled.',
      });
    }

    const {
      exam_id,
      class_grade,
      section = 'A',
      subject,
      subject_id = null,
      paper_code,
      exam_date,
      start_time = '09:00 AM',
      end_time = '12:00 PM',
      duration_minutes = 180,
      max_marks = 100,
      passing_marks = 33,
      exam_mode = 'Written',
      room_id = null,
      room_number = null,
    } = body;

    if (!exam_id || !class_grade || (!subject && !subject_id) || !exam_date) {
      return NextResponse.json(
        { success: false, error: 'exam_id, class_grade, subject, and exam_date are required.' },
        { status: 400 }
      );
    }

    const resolvedSub = await ensureCanonicalSubject(instId, { subject_id, name: subject, max_marks, passing_marks });
    const canonicalSubject = resolvedSub?.name || String(subject || '').trim();
    const resolvedSubId = resolvedSub?.id || null;

    // Prevent duplicate subject paper for the same exam + class + section
    const dupCheck = await query(
      `SELECT id FROM institutional_exam_papers
       WHERE institution_id = $1 AND exam_id = $2 AND class_grade = $3 AND section = $4 AND LOWER(subject) = LOWER($5)
       LIMIT 1;`,
      [instId, exam_id, class_grade, section, canonicalSubject]
    );

    if (dupCheck.length > 0) {
      return NextResponse.json(
        { success: false, error: `${canonicalSubject} is already scheduled for ${class_grade}-${section} in this exam.` },
        { status: 409 }
      );
    }

    let resolvedRoomId = room_id;
    if (!resolvedRoomId && room_number) {
      const rRow = await query(
        `SELECT id FROM institutional_exam_rooms WHERE institution_id = $1 AND room_number = $2 LIMIT 1;`,
        [instId, room_number]
      ).catch(fallbackOnOptionalError([]));
      if (rRow.length > 0) resolvedRoomId = rRow[0].id;
    }

    let resolvedClassId = body.class_id || null;
    if (!resolvedClassId) {
      const ng = String(class_grade || '').replace(/^Class\s*/i, '').trim();
      const clsRow = await query(
        `SELECT id FROM institutional_classes
         WHERE institution_id = $1
           AND (LOWER(TRIM(class_grade)) = LOWER($2) OR LOWER(TRIM(class_grade)) = LOWER($3))
           AND UPPER(TRIM(section)) = UPPER(TRIM($4))
         LIMIT 1;`,
        [instId, ng, `Class ${ng}`, section]
      ).catch(fallbackOnOptionalError([]));
      if (clsRow.length > 0) resolvedClassId = clsRow[0].id;
    }

    const res = await query(
      `INSERT INTO institutional_exam_papers (
        institution_id, exam_id, class_id, class_grade, section, subject, subject_id, paper_code,
        exam_date, start_time, end_time, duration_minutes, max_marks, passing_marks,
        exam_mode, room_id, room_number, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'Scheduled')
      RETURNING *;`,
      [
        instId,
        exam_id,
        resolvedClassId,
        class_grade,
        section,
        canonicalSubject,
        resolvedSubId,
        paper_code || `${canonicalSubject.slice(0, 3).toUpperCase()}-${class_grade.replace(/\D/g, '') || '01'}`,
        exam_date,
        start_time,
        end_time,
        Number(duration_minutes) || 180,
        Number(max_marks) || 100,
        Number(passing_marks) || 33,
        exam_mode,
        resolvedRoomId || null,
        room_number || null,
      ]
    );

    invalidateCache('api_institution_exams_');
    return NextResponse.json({ success: true, paper: res[0], message: 'Paper added to datesheet.' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Failed to add paper' }, { status: getHttpErrorStatus(error) });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const body = await request.json();
    const {
      id,
      class_grade,
      section,
      subject,
      subject_id,
      paper_code,
      exam_date,
      start_time,
      end_time,
      duration_minutes,
      max_marks,
      passing_marks,
      exam_mode,
      room_id,
      room_number,
      status,
    } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Paper ID is required' }, { status: 400 });
    }

    let resolvedSubName: string | null = subject ? subject.trim() : null;
    let resolvedSubId: string | null = subject_id || null;
    if (resolvedSubName || resolvedSubId) {
      const subRow = await ensureCanonicalSubject(instId, { subject_id: resolvedSubId, name: resolvedSubName });
      if (subRow) {
        resolvedSubName = subRow.name;
        resolvedSubId = subRow.id;
      }
    }

    let resolvedRoomId = room_id;
    if (resolvedRoomId === undefined && room_number) {
      const rRow = await query(
        `SELECT id FROM institutional_exam_rooms WHERE institution_id = $1 AND room_number = $2 LIMIT 1;`,
        [instId, room_number]
      ).catch(fallbackOnOptionalError([]));
      if (rRow.length > 0) resolvedRoomId = rRow[0].id;
    }

    const updated = await query(
      `UPDATE institutional_exam_papers
       SET class_grade = COALESCE($1, class_grade),
           section = COALESCE($2, section),
           subject = COALESCE($3, subject),
           subject_id = COALESCE($4, subject_id),
           paper_code = COALESCE($5, paper_code),
           exam_date = COALESCE($6, exam_date),
           start_time = COALESCE($7, start_time),
           end_time = COALESCE($8, end_time),
           duration_minutes = COALESCE($9, duration_minutes),
           max_marks = COALESCE($10, max_marks),
           passing_marks = COALESCE($11, passing_marks),
           exam_mode = COALESCE($12, exam_mode),
           room_id = CASE WHEN $13::text = '' THEN NULL ELSE COALESCE($14, room_id) END,
           room_number = CASE WHEN $13::text = '' THEN NULL ELSE COALESCE($13, room_number) END,
           status = COALESCE($15, status),
           updated_at = NOW()
       WHERE id = $16 AND institution_id = $17
       RETURNING *;`,
      [
        class_grade || null,
        section || null,
        resolvedSubName,
        resolvedSubId,
        paper_code !== undefined ? paper_code : null,
        exam_date || null,
        start_time || null,
        end_time || null,
        duration_minutes ? Number(duration_minutes) : null,
        max_marks ? Number(max_marks) : null,
        passing_marks !== undefined && passing_marks !== '' ? Number(passing_marks) : null,
        exam_mode || null,
        room_number !== undefined ? room_number : null,
        resolvedRoomId || null,
        status || null,
        id,
        instId,
      ]
    );

    if (updated.length === 0) {
      return NextResponse.json({ success: false, error: 'Paper not found' }, { status: 404 });
    }

    invalidateCache('api_institution_exams_');
    return NextResponse.json({ success: true, paper: updated[0], message: 'Paper updated.' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Paper ID is required' }, { status: 400 });
    }

    await query(`DELETE FROM institutional_exam_duties WHERE paper_id = $1 AND institution_id = $2;`, [id, instId]).catch(() => {});
    await query(`DELETE FROM institutional_exam_papers WHERE id = $1 AND institution_id = $2;`, [id, instId]);

    invalidateCache('api_institution_exams_');
    return NextResponse.json({ success: true, message: 'Paper removed from datesheet.' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}
