import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { isValidUUID } from '@/lib/tenant';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'attendance',
    permission: 'attendance:view',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const corrections = await query(
      `SELECT c.*, s.full_name AS student_name, s.student_code, s.class_grade, s.section
       FROM attendance_correction_requests c
       JOIN institutional_students s ON s.id = c.student_id
       WHERE c.institution_id = $1::uuid
       ORDER BY CASE WHEN c.status = 'pending' THEN 0 ELSE 1 END, c.requested_at DESC
       LIMIT 200;`,
      [auth.tenantId]
    );
    return NextResponse.json({ success: true, corrections });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load correction requests' }, { status: getHttpErrorStatus(error) });
  }
}

export async function POST(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'attendance',
    permission: 'attendance:create',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const studentId = String(body.student_id || '').trim();
    const attendanceDate = String(body.attendance_date || '').trim();
    const previousStatus = String(body.previous_status || 'absent').trim();
    const requestedStatus = String(body.requested_status || 'present').trim();
    const reason = String(body.reason || '').trim();

    if (!isValidUUID(studentId) || !attendanceDate || !reason) {
      return NextResponse.json({ success: false, error: 'student_id, attendance_date, and reason are required' }, { status: 400 });
    }

    const stuRows = await query<{ id: string; full_name: string; class_id: string | null }>(
      `SELECT id, full_name, class_id FROM institutional_students
       WHERE id = $1::uuid AND institution_id = $2::uuid AND deleted_at IS NULL LIMIT 1;`,
      [studentId, auth.tenantId]
    );
    if (!stuRows.length) {
      return NextResponse.json({ success: false, error: 'Student not found' }, { status: 404 });
    }

    const approvalRows = await query<{ id: string }>(
      `INSERT INTO approval_requests
         (institution_id, module_key, entity_type, entity_id, action_type, title, payload,
          status, requested_by_id, requested_by_name, requested_by_role)
       VALUES ($1::uuid, 'attendance', 'attendance_correction_requests', $2, 'correct_attendance', $3, $4::jsonb,
               'pending', $5, $6, $7)
       RETURNING id;`,
      [
        auth.tenantId,
        studentId,
        `Attendance correction for ${stuRows[0].full_name} (${attendanceDate}: ${previousStatus} → ${requestedStatus})`,
        JSON.stringify({ studentId, attendanceDate, previousStatus, requestedStatus, reason }),
        auth.actor.userId,
        auth.actor.name || auth.actor.email,
        auth.actor.role,
      ]
    );

    const inserted = await query(
      `INSERT INTO attendance_correction_requests
         (institution_id, student_id, class_id, attendance_date, period_number,
          previous_status, requested_status, reason, approval_request_id, requested_by_id, requested_by_name)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::date, $5, $6, $7, $8, $9::uuid, $10, $11)
       RETURNING *;`,
      [
        auth.tenantId,
        studentId,
        stuRows[0].class_id,
        attendanceDate,
        body.period_number ? Number(body.period_number) : null,
        previousStatus,
        requestedStatus,
        reason,
        approvalRows[0]?.id || null,
        auth.actor.userId,
        auth.actor.name || auth.actor.email,
      ]
    );

    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'attendance',
      action: 'ATTENDANCE_CORRECTION_REQUESTED',
      entity: 'attendance_correction_requests',
      entityId: inserted[0]?.id,
      details: `Requested ${previousStatus}→${requestedStatus} on ${attendanceDate} for ${stuRows[0].full_name}`,
    });

    return NextResponse.json({ success: true, correction: inserted[0] }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to submit attendance correction' }, { status: getHttpErrorStatus(error) });
  }
}
