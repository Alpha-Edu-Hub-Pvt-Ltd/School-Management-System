import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache, withCachedQuery } from '@/lib/cache';
import { timeRangesOverlap } from '@/lib/examUtils';
import {
  dispatchInstitutionalPush,
  formatNotificationDate,
  formatNotificationTime,
} from '@/lib/pushNotifications';

export const dynamic = 'force-dynamic';

const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: true, duties: [], placeholderCount: 0 });
    }

    const { searchParams } = new URL(request.url);
    const examId = searchParams.get('exam_id');
    const cacheKey = `api_institution_exams_duties_${instId}_${examId || 'all'}`;

    const { data: payload, hit } = await withCachedQuery(cacheKey, 20, async () => {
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

      const duties = await query(sql, params);
      const placeholderCount = duties.filter(
        (d: any) => !d.staff_id || d.staff_id === ZERO_UUID
      ).length;

      return {
        success: true,
        duties,
        placeholderCount,
      };
    });

    return NextResponse.json(payload, {
      headers: { 'X-Cache': hit ? 'HIT' : 'MISS' },
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Active institution required' }, { status: 400 });
    }

    const body = await request.json();

    // Round-robin clash-free auto-assignment of faculty to uncovered papers in an exam
    if (body.action === 'auto_assign') {
      const { exam_id, default_role = 'Room Invigilator' } = body;
      if (!exam_id || !isValidUUID(exam_id)) {
        return NextResponse.json({ success: false, error: 'Valid exam_id is required.' }, { status: 400 });
      }

      const [uncoveredPapers, staffList, existingDuties] = await Promise.all([
        query(
          `SELECT id, room_id, room_number, exam_date, start_time, end_time, class_grade, section, subject
           FROM institutional_exam_papers
           WHERE institution_id = $1 AND exam_id = $2 AND invigilator_id IS NULL
           ORDER BY exam_date ASC, start_time ASC, class_grade ASC;`,
          [instId, exam_id]
        ),
        query(
          `SELECT id, full_name, email FROM institutional_staff
           WHERE institution_id = $1 AND status = 'active'
           ORDER BY full_name ASC;`,
          [instId]
        ),
        query(
          `SELECT staff_id, exam_date, start_time, end_time
           FROM institutional_exam_duties
           WHERE institution_id = $1;`,
          [instId]
        ),
      ]);

      if (staffList.length === 0) {
        return NextResponse.json({ success: false, error: 'No active faculty available for duty assignment.' }, { status: 400 });
      }
      if (uncoveredPapers.length === 0) {
        return NextResponse.json({ success: true, assignedCount: 0, message: 'All scheduled papers already have invigilators.' });
      }

      const occupied = [...existingDuties];
      let pointer = 0;
      let assignedCount = 0;
      const notifiedStaffIds = new Set<string>();

      for (const p of uncoveredPapers) {
        const pDate = p.exam_date ? String(p.exam_date).slice(0, 10) : '';
        let chosen: any = null;
        for (let offset = 0; offset < staffList.length; offset++) {
          const candidate = staffList[(pointer + offset) % staffList.length];
          const busy = occupied.some(
            (d) =>
              d.staff_id === candidate.id &&
              String(d.exam_date || '').slice(0, 10) === pDate &&
              timeRangesOverlap(p.start_time, p.end_time, d.start_time, d.end_time)
          );
          if (!busy) {
            chosen = candidate;
            pointer = (pointer + offset + 1) % staffList.length;
            break;
          }
        }
        if (!chosen) continue;

        await query(
          `INSERT INTO institutional_exam_duties (
             institution_id, exam_id, paper_id, staff_id, staff_name, staff_email,
             role, room_id, room_number, exam_date, start_time, end_time, status
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'Assigned');`,
          [
            instId,
            exam_id,
            p.id,
            chosen.id,
            chosen.full_name,
            chosen.email || null,
            default_role,
            p.room_id || null,
            p.room_number || 'TBD',
            pDate || new Date().toISOString().slice(0, 10),
            p.start_time || '09:00 AM',
            p.end_time || '12:00 PM',
          ]
        );
        await query(
          `UPDATE institutional_exam_papers SET invigilator_id = $1, invigilator_name = $2, updated_at = NOW() WHERE id = $3 AND institution_id = $4;`,
          [chosen.id, chosen.full_name, p.id, instId]
        );
        occupied.push({ staff_id: chosen.id, exam_date: pDate, start_time: p.start_time, end_time: p.end_time });
        notifiedStaffIds.add(chosen.id);
        assignedCount++;
      }

      invalidateCache('api_institution_exams_');
      invalidateCache('api_teacher_');

      if (notifiedStaffIds.size > 0) {
        void dispatchInstitutionalPush({
          institutionId: instId,
          title: 'Exam Duty Assigned',
          body: `You have ${assignedCount > 1 ? `${assignedCount} invigilation duties` : 'an invigilation duty'} scheduled.`,
          category: 'exam',
          targetRoles: ['TEACHER'],
          targetUserIds: Array.from(notifiedStaffIds),
          route: '/(teacher)/notices',
          data: { examId: exam_id },
        });
      }

      return NextResponse.json({
        success: true,
        assignedCount,
        uncoveredRemaining: uncoveredPapers.length - assignedCount,
        message: `Auto-assigned ${assignedCount} invigilation ${assignedCount === 1 ? 'duty' : 'duties'} without time clashes.`,
      });
    }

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
    );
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
      );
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

    const dateFmt = formatNotificationDate(exam_date);
    const startFmt = formatNotificationTime(start_time);
    const endFmt = formatNotificationTime(end_time);
    void dispatchInstitutionalPush({
      institutionId: instId,
      title: `Exam Duty: Room ${room_number}`,
      body: `${role} • ${dateFmt}, ${startFmt}–${endFmt}`,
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
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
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

    const patchDateFmt = formatNotificationDate(updated[0].exam_date);
    const patchStartFmt = formatNotificationTime(updated[0].start_time);
    const patchEndFmt = formatNotificationTime(updated[0].end_time);
    void dispatchInstitutionalPush({
      institutionId: instId,
      title: `Exam Duty: Room ${updated[0].room_number || 'TBD'}`,
      body: `${updated[0].role || 'Invigilator'} • ${patchDateFmt || 'TBD'}, ${patchStartFmt}–${patchEndFmt}`,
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
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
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
    );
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
