import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireStudentAccess } from '@/lib/auth/guards';
import { isValidUUID } from '@/lib/tenant';
import {
  computeSlaDueAt,
  departmentRoleLabel,
  normalizeTicketCategory,
  normalizeTicketPriority,
  resolveTargetDepartmentRole,
} from '@/lib/rms';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireStudentAccess(request);
    if (!auth.ok) return auth.response;
    const { actor, effectiveStudentId, tenant } = auth;
    const studentId = effectiveStudentId || actor.userId;
    const instId = actor.tenantId || tenant.id;

    const tickets = await query(
      `SELECT t.*,
              stf.full_name AS homeroom_teacher_name
       FROM institutional_tickets t
       LEFT JOIN institutional_staff stf ON stf.id = t.homeroom_teacher_id
       WHERE t.institution_id = $1
         AND (t.reporter_id = $2 OR t.student_id = $2)
       ORDER BY t.created_at DESC
       LIMIT 100;`,
      [instId, studentId]
    );

    const ticketIds = tickets.map((t: any) => t.id);
    let messagesByTicket: Record<string, any[]> = {};
    if (ticketIds.length > 0) {
      const msgs = await query(
        `SELECT *
         FROM institutional_ticket_messages
         WHERE institution_id = $1
           AND ticket_id = ANY($2::uuid[])
           AND is_internal_note = false
         ORDER BY created_at ASC;`,
        [instId, ticketIds]
      );
      for (const m of msgs) {
        if (!messagesByTicket[m.ticket_id]) messagesByTicket[m.ticket_id] = [];
        messagesByTicket[m.ticket_id].push(m);
      }
    }

    return NextResponse.json({
      success: true,
      tickets: tickets.map((t: any) => ({
        ...t,
        messages: messagesByTicket[t.id] || [],
      })),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load student tickets.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireStudentAccess(request);
    if (!auth.ok) return auth.response;
    const { actor, effectiveStudentId, tenant } = auth;
    const studentId = effectiveStudentId || actor.userId;
    const instId = actor.tenantId || tenant.id;

    const body = await request.json().catch(() => null);
    const subject = String(body?.subject || '').trim().slice(0, 240);
    const description = String(body?.description || '').trim();
    const category = normalizeTicketCategory(body?.category);
    const priority = normalizeTicketPriority(body?.priority);
    const isAnonymous = Boolean(body?.is_anonymous);

    if (!subject || !description) {
      return NextResponse.json(
        { success: false, error: 'Subject and description are required.' },
        { status: 400 }
      );
    }

    const stuRows = await query(
      `SELECT s.id, s.full_name, s.student_code, s.class_id, c.homeroom_teacher_id
       FROM institutional_students s
       LEFT JOIN institutional_classes c ON c.id = s.class_id
       WHERE s.id = $1 AND s.institution_id = $2 AND s.deleted_at IS NULL
       LIMIT 1;`,
      [studentId, instId]
    );
    const stu = stuRows[0];
    const homeroomTeacherId = stu?.homeroom_teacher_id || null;
    const targetDept = resolveTargetDepartmentRole(category, isAnonymous);
    const routeToHomeroomFirst = !isAnonymous && category !== 'SAFETY' && Boolean(homeroomTeacherId);
    const assignedDept = routeToHomeroomFirst ? 'HOMEROOM' : targetDept;

    const seqRes = await query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM institutional_tickets WHERE institution_id = $1;`,
      [instId]
    );
    const ticketNumber = `TKT-${new Date().getFullYear()}-${String(Number(seqRes[0]?.cnt || 0) + 1).padStart(4, '0')}`;

    const inserted = await query(
      `INSERT INTO institutional_tickets (
        institution_id, ticket_number, reporter_type, reporter_id, reporter_name, reporter_code,
        student_id, class_id, homeroom_teacher_id, category, priority,
        assigned_department_role, target_department_role, assigned_staff_id,
        is_anonymous, subject, description, status, sla_due_at
      ) VALUES (
        $1, $2, 'STUDENT', $3, $4, $5,
        $6, $7, $8, $9, $10,
        $11, $12, $13,
        $14, $15, $16, 'OPEN', $17
      )
      RETURNING *;`,
      [
        instId,
        ticketNumber,
        studentId,
        isAnonymous ? 'Anonymous' : stu?.full_name || actor.name || 'Student',
        isAnonymous ? 'HIDDEN' : stu?.student_code || null,
        studentId,
        stu?.class_id || null,
        homeroomTeacherId,
        category,
        priority,
        assignedDept,
        targetDept,
        routeToHomeroomFirst ? homeroomTeacherId : null,
        isAnonymous,
        subject,
        description,
        computeSlaDueAt(priority).toISOString(),
      ]
    );

    const ticket = inserted[0];
    await query(
      `INSERT INTO institutional_ticket_messages
       (ticket_id, institution_id, sender_role, sender_id, sender_name, body, is_internal_note)
       VALUES ($1, $2, 'SYSTEM', $3, 'RMS Router', $4, false);`,
      [
        ticket.id,
        instId,
        studentId,
        routeToHomeroomFirst
          ? `Sent to Homeroom Teacher for initial review. Can be forwarded to ${departmentRoleLabel(targetDept)}.`
          : `Auto-routed to ${departmentRoleLabel(assignedDept)} (${category}).`,
      ]
    ).catch(() => {});

    return NextResponse.json({ success: true, ticket }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to submit grievance.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireStudentAccess(request);
    if (!auth.ok) return auth.response;
    const { actor, effectiveStudentId, tenant } = auth;
    const studentId = effectiveStudentId || actor.userId;
    const instId = actor.tenantId || tenant.id;

    const body = await request.json().catch(() => null);
    const ticketId = String(body?.ticket_id || '').trim();
    if (!isValidUUID(ticketId)) {
      return NextResponse.json({ success: false, error: 'Valid ticket_id is required.' }, { status: 400 });
    }

    const existing = await query(
      `SELECT * FROM institutional_tickets
       WHERE id = $1 AND institution_id = $2 AND (reporter_id = $3 OR student_id = $3)
       LIMIT 1;`,
      [ticketId, instId, studentId]
    );
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: 'Ticket not found.' }, { status: 404 });
    }

    if (body?.rating !== undefined) {
      const rating = Number(body.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return NextResponse.json({ success: false, error: 'Rating must be 1 to 5.' }, { status: 400 });
      }
      const updated = await query(
        `UPDATE institutional_tickets
         SET rating = $1, rating_feedback = $2, status = 'CLOSED', updated_at = NOW()
         WHERE id = $3 AND institution_id = $4
         RETURNING *;`,
        [rating, String(body?.rating_feedback || '').trim() || null, ticketId, instId]
      );
      return NextResponse.json({ success: true, ticket: updated[0] });
    }

    const messageBody = String(body?.body || '').trim();
    if (!messageBody) {
      return NextResponse.json({ success: false, error: 'Message body is required.' }, { status: 400 });
    }
    await query(
      `INSERT INTO institutional_ticket_messages
       (ticket_id, institution_id, sender_role, sender_id, sender_name, body, is_internal_note)
       VALUES ($1, $2, 'STUDENT', $3, $4, $5, false);`,
      [ticketId, instId, studentId, existing[0].is_anonymous ? 'Anonymous' : actor.name || 'Student', messageBody]
    );

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update ticket.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
