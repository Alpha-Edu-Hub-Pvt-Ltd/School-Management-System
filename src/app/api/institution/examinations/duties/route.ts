import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';
import { timeRangesOverlap } from '@/lib/examUtils';
import { dispatchInstitutionalPush } from '@/lib/pushNotifications';

export const dynamic = 'force-dynamic';

const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: true, duties: [], placeholderCount: 0 });
    }

    const { searchParams } = new URL(request.url);
    const examId = searchParams.get('exam_id');

    let sql = `
      SELECT d.*, e.title as exam_title, e.phase as exam_phase,
             s.full_name as verified_staff_name, s.staff_code, s.designation
      FROM institutional_exam_duties d
      LEFT JOIN institutional_examinations e ON e.id = d.exam_id
      LEFT JOIN institutional_staff s ON s.id = d.staff_id
      WHERE d.institution_id = $1
    `;
    const params: any[] = [instId];

    if (examId && examId !== 'all') {
      params.push(examId);
      sql += ` AND d.exam_id = $${params.length}`;
    }

    sql += ` ORDER BY d.exam_date ASC, d.start_time ASC, d.room_number ASC;`;

    const duties = await query(sql, params).catch(fallbackOnOptionalError([]));
    const placeholderCount = duties.filter(
      (d: any) => !d.staff_id || d.staff_id === ZERO_UUID
    ).length;

    return NextResponse.json({
      success: true,
      duties,
      placeholderCount,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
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
    const {
      exam_id,
      paper_id = null,
      staff_id,
      role = 'Room Invigilator',
      room_id = null,
      room_number,
      exam_date,
      start_time = '09:00 AM',
      end_time = '12:00 PM',
    } = body;

    if (!exam_id || !staff_id || !isValidUUID(staff_id) || staff_id === ZERO_UUID) {
      return NextResponse.json(
        { success: false, error: 'A valid faculty member from institutional_staff must be selected.' },
        { status: 400 }
      );
    }

    if (!room_number || !exam_date) {
      return NextResponse.json(
        { success: false, error: 'Room number and exam date are required.' },
        { status: 400 }
      );
    }

    // Verify staff member belongs to this institution
    const staffRows = await query(
      `SELECT id, full_name, email FROM institutional_staff WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
      [staff_id, instId]
    );
    if (staffRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Selected faculty member not found in institution.' }, { status: 404 });
    }
    const staff = staffRows[0];

    // Check faculty double-booking on same date & overlapping time slot in a different room
    const existingStaffDuties = await query(
      `SELECT id, room_number, start_time, end_time FROM institutional_exam_duties
       WHERE institution_id = $1 AND staff_id = $2 AND exam_date = $3 AND room_number != $4;`,
      [instId, staff.id, exam_date, room_number]
    ).catch(fallbackOnOptionalError([]));
    const clash = existingStaffDuties.find((d: any) =>
      timeRangesOverlap(start_time, end_time, d.start_time, d.end_time)
    );
    if (clash) {
      return NextResponse.json(
        {
          success: false,
          error: `Invigilator clash: ${staff.full_name} is already assigned to Room ${clash.room_number} at ${clash.start_time} - ${clash.end_time} on ${exam_date}.`,
        },
        { status: 409 }
      );
    }

    let resolvedRoomId = room_id;
    if (!resolvedRoomId) {
      const rRow = await query(
        `SELECT id FROM institutional_exam_rooms WHERE institution_id = $1 AND room_number = $2 LIMIT 1;`,
        [instId, room_number]
      ).catch(fallbackOnOptionalError([]));
      if (rRow.length > 0) resolvedRoomId = rRow[0].id;
    }

    const inserted = await query(
      `INSERT INTO institutional_exam_duties (
        institution_id, exam_id, paper_id, staff_id, staff_name, staff_email,
        role, room_id, room_number, exam_date, start_time, end_time, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'Assigned')
      RETURNING *;`,
      [
        instId,
        exam_id,
        paper_id || null,
        staff.id,
        staff.full_name,
        staff.email || null,
        role,
        resolvedRoomId || null,
        room_number,
        exam_date,
        start_time,
        end_time,
      ]
    );

    if (paper_id) {
      await query(
        `UPDATE institutional_exam_papers
         SET invigilator_id = $1, invigilator_name = $2, room_id = COALESCE($3, room_id), room_number = COALESCE($4, room_number), updated_at = NOW()
         WHERE id = $5 AND institution_id = $6;`,
        [staff.id, staff.full_name, resolvedRoomId || null, room_number, paper_id, instId]
      ).catch(() => {});
    }

    invalidateCache('api_institution_exams_');
    invalidateCache('api_teacher_');

    void dispatchInstitutionalPush({
      institutionId: instId,
      title: `Exam Invigilation Duty: Room ${room_number}`,
      body: `${role} on ${exam_date} (${start_time} - ${end_time}).`,
      category: 'exam',
      targetRoles: ['TEACHER'],
      targetUserIds: [staff.id],
      route: '/(teacher)/notices',
      data: { examId: exam_id, dutyId: inserted[0]?.id },
    });

    return NextResponse.json({
      success: true,
      duty: inserted[0],
      message: `Assigned ${staff.full_name} to ${room_number} on ${exam_date}.`,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Failed to assign duty' }, { status: getHttpErrorStatus(error) });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const body = await request.json();
    const { id, staff_id, role } = body;

    if (!id || !staff_id || !isValidUUID(staff_id) || staff_id === ZERO_UUID) {
      return NextResponse.json({ success: false, error: 'Duty ID and valid staff_id are required.' }, { status: 400 });
    }

    const staffRows = await query(
      `SELECT id, full_name, email FROM institutional_staff WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
      [staff_id, instId]
    );
    if (staffRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Staff member not found' }, { status: 404 });
    }
    const staff = staffRows[0];

    const updated = await query(
      `UPDATE institutional_exam_duties
       SET staff_id = $1, staff_name = $2, staff_email = $3, role = COALESCE($4, role)
       WHERE id = $5 AND institution_id = $6
       RETURNING *;`,
      [staff.id, staff.full_name, staff.email || null, role || null, id, instId]
    );

    if (updated.length === 0) {
      return NextResponse.json({ success: false, error: 'Duty record not found' }, { status: 404 });
    }

    if (updated[0].paper_id) {
      await query(
        `UPDATE institutional_exam_papers
         SET invigilator_id = $1, invigilator_name = $2, updated_at = NOW()
         WHERE id = $3 AND institution_id = $4;`,
        [staff.id, staff.full_name, updated[0].paper_id, instId]
      ).catch(() => {});
    }

    invalidateCache('api_institution_exams_');
    invalidateCache('api_teacher_');

    void dispatchInstitutionalPush({
      institutionId: instId,
      title: `Exam Invigilation Duty: Room ${updated[0].room_number || 'TBD'}`,
      body: `${updated[0].role || 'Room Invigilator'} on ${updated[0].exam_date || 'TBD'} (${updated[0].start_time || ''} - ${updated[0].end_time || ''}).`,
      category: 'exam',
      targetRoles: ['TEACHER'],
      targetUserIds: [staff.id],
      route: '/(teacher)/notices',
      data: { examId: updated[0].exam_id, dutyId: updated[0].id },
    });

    return NextResponse.json({
      success: true,
      duty: updated[0],
      message: `Reassigned duty to ${staff.full_name}.`,
    });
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
    const cleanupPlaceholders = searchParams.get('cleanup_placeholders') === 'true';

    if (cleanupPlaceholders) {
      const del = await query(
        `DELETE FROM institutional_exam_duties WHERE institution_id = $1 AND staff_id = $2 RETURNING id;`,
        [instId, ZERO_UUID]
      );
      invalidateCache('api_institution_exams_');
      return NextResponse.json({
        success: true,
        removedCount: del.length,
        message: `Removed ${del.length} unassigned placeholder duty rows.`,
      });
    }

    if (!id) {
      return NextResponse.json({ success: false, error: 'Duty ID is required' }, { status: 400 });
    }

    const dutyRows = await query(
      `SELECT paper_id FROM institutional_exam_duties WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
      [id, instId]
    ).catch(fallbackOnOptionalError([]));
    if (dutyRows[0]?.paper_id) {
      await query(
        `UPDATE institutional_exam_papers
         SET invigilator_id = NULL, invigilator_name = NULL, updated_at = NOW()
         WHERE id = $1 AND institution_id = $2;`,
        [dutyRows[0].paper_id, instId]
      ).catch(() => {});
    }

    await query(`DELETE FROM institutional_exam_duties WHERE id = $1 AND institution_id = $2;`, [id, instId]);
    invalidateCache('api_institution_exams_');
    invalidateCache('api_teacher_');

    return NextResponse.json({ success: true, message: 'Invigilation duty removed.' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}
