import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant, isValidUUID } from '@/lib/tenant';
import { invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Active institution required' }, { status: 400 });
    }

    const body = await request.json();
    const {
      exam_id,
      class_grade,
      section = 'A',
      subject,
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

    if (!exam_id || !class_grade || !subject || !exam_date) {
      return NextResponse.json(
        { success: false, error: 'exam_id, class_grade, subject, and exam_date are required.' },
        { status: 400 }
      );
    }

    // Prevent duplicate subject paper for the same exam + class + section
    const dupCheck = await query(
      `SELECT id FROM institutional_exam_papers
       WHERE institution_id = $1 AND exam_id = $2 AND class_grade = $3 AND section = $4 AND LOWER(subject) = LOWER($5)
       LIMIT 1;`,
      [instId, exam_id, class_grade, section, subject.trim()]
    );

    if (dupCheck.length > 0) {
      return NextResponse.json(
        { success: false, error: `${subject} is already scheduled for ${class_grade}-${section} in this exam.` },
        { status: 409 }
      );
    }

    let resolvedRoomId = room_id;
    if (!resolvedRoomId && room_number) {
      const rRow = await query(
        `SELECT id FROM institutional_exam_rooms WHERE institution_id = $1 AND room_number = $2 LIMIT 1;`,
        [instId, room_number]
      ).catch(() => []);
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
      ).catch(() => []);
      if (clsRow.length > 0) resolvedClassId = clsRow[0].id;
    }

    const res = await query(
      `INSERT INTO institutional_exam_papers (
        institution_id, exam_id, class_id, class_grade, section, subject, paper_code,
        exam_date, start_time, end_time, duration_minutes, max_marks, passing_marks,
        exam_mode, room_id, room_number, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, 'Scheduled')
      RETURNING *;`,
      [
        instId,
        exam_id,
        resolvedClassId,
        class_grade,
        section,
        subject.trim(),
        paper_code || `${subject.trim().slice(0, 3).toUpperCase()}-${class_grade.replace(/\D/g, '') || '01'}`,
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
    return NextResponse.json({ success: false, error: error.message || 'Failed to add paper' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;
    const body = await request.json();
    const {
      id,
      class_grade,
      section,
      subject,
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

    let resolvedRoomId = room_id;
    if (resolvedRoomId === undefined && room_number) {
      const rRow = await query(
        `SELECT id FROM institutional_exam_rooms WHERE institution_id = $1 AND room_number = $2 LIMIT 1;`,
        [instId, room_number]
      ).catch(() => []);
      if (rRow.length > 0) resolvedRoomId = rRow[0].id;
    }

    const updated = await query(
      `UPDATE institutional_exam_papers
       SET class_grade = COALESCE($1, class_grade),
           section = COALESCE($2, section),
           subject = COALESCE($3, subject),
           paper_code = COALESCE($4, paper_code),
           exam_date = COALESCE($5, exam_date),
           start_time = COALESCE($6, start_time),
           end_time = COALESCE($7, end_time),
           duration_minutes = COALESCE($8, duration_minutes),
           max_marks = COALESCE($9, max_marks),
           passing_marks = COALESCE($10, passing_marks),
           exam_mode = COALESCE($11, exam_mode),
           room_id = CASE WHEN $12::text = '' THEN NULL ELSE COALESCE($13, room_id) END,
           room_number = CASE WHEN $12::text = '' THEN NULL ELSE COALESCE($12, room_number) END,
           status = COALESCE($14, status),
           updated_at = NOW()
       WHERE id = $15 AND institution_id = $16
       RETURNING *;`,
      [
        class_grade || null,
        section || null,
        subject ? subject.trim() : null,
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
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;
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
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
