import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { authenticateRequest, hasPlatformPermission } from '@/lib/auth/guards';
import { departmentRoleLabel } from '@/lib/rms';

export const dynamic = 'force-dynamic';

function canAccessTicket(actor: NonNullable<Awaited<ReturnType<typeof authenticateRequest>>>, t: any): boolean {
  if (hasPlatformPermission(actor, 'support:manage') || actor.isInstitutionAdmin) return true;
  if (actor.role === 'finance' || actor.role === 'accountant') return t.assigned_department_role === 'FINANCE';
  if (actor.role === 'exam_controller') return t.assigned_department_role === 'EXAM_CONTROLLER';
  if (actor.role === 'operations') {
    return !t.is_anonymous && t.category !== 'SAFETY' && ['TRANSPORT_MANAGER', 'ADMIN'].includes(t.assigned_department_role);
  }
  if (actor.role === 'faculty') {
    if (t.reporter_id === actor.userId) return true;
    if (t.is_anonymous || t.category === 'SAFETY') return false;
    return t.homeroom_teacher_id === actor.userId || t.assigned_staff_id === actor.userId;
  }
  if (actor.role === 'student' || actor.role === 'parent') {
    return t.reporter_id === actor.userId || t.student_id === actor.userId;
  }
  return false;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor || !actor.tenantId || !isValidUUID(actor.tenantId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const { id } = await params;
    if (!isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Invalid ticket ID.' }, { status: 400 });
    }

    const rows = await query(
      `SELECT t.*,
              c.class_grade,
              c.section,
              c.class_label,
              stf.full_name AS homeroom_teacher_name
       FROM institutional_tickets t
       LEFT JOIN institutional_classes c ON c.id = t.class_id
       LEFT JOIN institutional_staff stf ON stf.id = t.homeroom_teacher_id
       WHERE t.id = $1 AND t.institution_id = $2
       LIMIT 1;`,
      [id, actor.tenantId]
    );

    if (rows.length === 0) {
      return NextResponse.json({ success: false, error: 'Ticket not found.' }, { status: 404 });
    }
    const ticket = rows[0];
    if (!canAccessTicket(actor, ticket)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const isStudentOrParent = actor.role === 'student' || actor.role === 'parent';
    const messages = await query(
      `SELECT *
       FROM institutional_ticket_messages
       WHERE ticket_id = $1
         AND institution_id = $2
         AND ($3::boolean OR is_internal_note = false)
       ORDER BY created_at ASC;`,
      [id, actor.tenantId, !isStudentOrParent]
    );

    return NextResponse.json({
      success: true,
      ticket:
        ticket.is_anonymous && !isStudentOrParent
          ? { ...ticket, reporter_name: 'Anonymous', reporter_code: 'HIDDEN' }
          : ticket,
      messages,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load ticket thread.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor || !actor.tenantId || !isValidUUID(actor.tenantId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const { id } = await params;
    if (!isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Invalid ticket ID.' }, { status: 400 });
    }

    const rows = await query(
      `SELECT * FROM institutional_tickets WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
      [id, actor.tenantId]
    );
    if (rows.length === 0) {
      return NextResponse.json({ success: false, error: 'Ticket not found.' }, { status: 404 });
    }
    const ticket = rows[0];
    if (!canAccessTicket(actor, ticket)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const action = String(body?.action || 'reply').trim().toLowerCase();
    const isStaffOrAdmin = !['student', 'parent'].includes(actor.role);

    if (action === 'forward') {
      if (!isStaffOrAdmin) {
        return NextResponse.json({ success: false, error: 'Only faculty or admin can forward tickets.' }, { status: 403 });
      }
      const nextDept = ticket.target_department_role || 'ADMIN';
      const note = String(body?.note || '').trim();

      const updated = await query(
        `UPDATE institutional_tickets
         SET assigned_department_role = $1,
             assigned_staff_id = NULL,
             forwarded_by_teacher = true,
             forwarded_at = NOW(),
             status = 'FORWARDED',
             updated_at = NOW()
         WHERE id = $2 AND institution_id = $3
         RETURNING *;`,
        [nextDept, id, actor.tenantId]
      );

      await query(
        `INSERT INTO institutional_ticket_messages
         (ticket_id, institution_id, sender_role, sender_id, sender_name, body, is_internal_note)
         VALUES ($1, $2, $3, $4, $5, $6, false);`,
        [
          id,
          actor.tenantId,
          actor.role.toUpperCase(),
          actor.userId,
          actor.name || actor.email || 'Homeroom Teacher',
          note
            ? `Forwarded to ${departmentRoleLabel(nextDept)} (${ticket.category}): ${note}`
            : `Forwarded to ${departmentRoleLabel(nextDept)} based on grievance category (${ticket.category}).`,
        ]
      );

      return NextResponse.json({ success: true, ticket: updated[0] });
    }

    if (action === 'rate') {
      const rating = Number(body?.rating);
      const feedback = String(body?.rating_feedback || '').trim();
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return NextResponse.json({ success: false, error: 'Rating must be between 1 and 5.' }, { status: 400 });
      }
      if (ticket.status !== 'RESOLVED' && ticket.status !== 'CLOSED') {
        return NextResponse.json({ success: false, error: 'Only resolved or closed tickets can be rated.' }, { status: 400 });
      }

      const updated = await query(
        `UPDATE institutional_tickets
         SET rating = $1,
             rating_feedback = $2,
             status = 'CLOSED',
             updated_at = NOW()
         WHERE id = $3 AND institution_id = $4
         RETURNING *;`,
        [rating, feedback || null, id, actor.tenantId]
      );
      return NextResponse.json({ success: true, ticket: updated[0] });
    }

    if (action === 'status') {
      if (!isStaffOrAdmin) {
        return NextResponse.json({ success: false, error: 'Only staff or admin can update ticket status.' }, { status: 403 });
      }
      const nextStatus = String(body?.status || '').trim().toUpperCase();
      const allowedStatuses = ['OPEN', 'IN_REVIEW', 'AWAITING_USER', 'FORWARDED', 'RESOLVED', 'CLOSED', 'REOPENED'];
      if (!allowedStatuses.includes(nextStatus)) {
        return NextResponse.json({ success: false, error: 'Invalid status.' }, { status: 400 });
      }
      const resolvedAtSql =
        nextStatus === 'RESOLVED' || nextStatus === 'CLOSED'
          ? 'COALESCE(resolved_at, NOW())'
          : 'NULL';

      const updated = await query(
        `UPDATE institutional_tickets
         SET status = $1,
             resolved_at = ${resolvedAtSql},
             updated_at = NOW()
         WHERE id = $2 AND institution_id = $3
         RETURNING *;`,
        [nextStatus, id, actor.tenantId]
      );
      return NextResponse.json({ success: true, ticket: updated[0] });
    }

    // Default: reply / message
    const messageBody = String(body?.body || '').trim();
    if (!messageBody) {
      return NextResponse.json({ success: false, error: 'Message body is required.' }, { status: 400 });
    }
    const isInternalNote = isStaffOrAdmin && Boolean(body?.is_internal_note);
    const nextStatus = isStaffOrAdmin
      ? String(body?.status || (ticket.status === 'OPEN' ? 'IN_REVIEW' : ticket.status)).toUpperCase()
      : ticket.status === 'AWAITING_USER'
      ? 'IN_REVIEW'
      : ticket.status;

    await query(
      `INSERT INTO institutional_ticket_messages
       (ticket_id, institution_id, sender_role, sender_id, sender_name, body, is_internal_note)
       VALUES ($1, $2, $3, $4, $5, $6, $7);`,
      [
        id,
        actor.tenantId,
        actor.role.toUpperCase(),
        actor.userId,
        actor.name || actor.email || 'Campus User',
        messageBody,
        isInternalNote,
      ]
    );

    const updated = await query(
      `UPDATE institutional_tickets
       SET status = $1,
           resolved_at = CASE WHEN $1 IN ('RESOLVED', 'CLOSED') THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END,
           updated_at = NOW()
       WHERE id = $2 AND institution_id = $3
       RETURNING *;`,
      [nextStatus, id, actor.tenantId]
    );

    return NextResponse.json({ success: true, ticket: updated[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update ticket.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
