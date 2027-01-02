import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { authenticateRequest } from '@/lib/auth/guards';
import { logInstitutionAudit } from '@/lib/audit';
import {
  ALLOWED_TICKET_DEPARTMENTS,
  ALLOWED_TICKET_STATUSES,
  departmentRoleLabel,
} from '@/lib/rms';
import {
  canAccessTicket,
  isTicketOwner,
  resolveTicketContext,
  safeTicketErrorResponse,
  sanitizeMessageForViewer,
  sanitizeTicketForViewer,
  withDbTransaction,
} from '@/lib/rms-server';

export const dynamic = 'force-dynamic';

const VALID_STATUS_SET = new Set<string>(ALLOWED_TICKET_STATUSES);
const VALID_DEPT_SET = new Set<string>(ALLOWED_TICKET_DEPARTMENTS);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await resolveTicketContext(request, await authenticateRequest(request));
    if (!auth.ok) return auth.response;
    const { actor, instId } = auth;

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
       LEFT JOIN institutional_classes c ON c.id = t.class_id AND c.institution_id = t.institution_id
       LEFT JOIN institutional_staff stf ON stf.id = t.homeroom_teacher_id AND stf.institution_id = t.institution_id
       WHERE t.id = $1 AND t.institution_id = $2
       LIMIT 1;`,
      [id, instId]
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
      [id, instId, !isStudentOrParent]
    );

    return NextResponse.json(
      {
        success: true,
        ticket: sanitizeTicketForViewer(ticket, actor),
        messages: messages.map((m: any) => sanitizeMessageForViewer(m, ticket, actor)),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: unknown) {
    return safeTicketErrorResponse(error, 'Failed to load ticket thread.');
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await resolveTicketContext(request, await authenticateRequest(request));
    if (!auth.ok) return auth.response;
    const { actor, instId } = auth;

    const { id } = await params;
    if (!isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Invalid ticket ID.' }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const action = String(body?.action || 'reply').trim().toLowerCase();
    const isStaffOrAdmin = !['student', 'parent'].includes(actor.role);
    const isAdminOrSuperAdmin = actor.isSuperAdmin || actor.isInstitutionAdmin;
    const safeActorSenderId = actor.userId && isValidUUID(actor.userId) ? actor.userId : null;

    if (action === 'forward') {
      if (!isStaffOrAdmin) {
        return NextResponse.json(
          { success: false, error: 'Only faculty or admin can forward tickets.' },
          { status: 403 }
        );
      }

      const note = String(body?.note || '').trim().slice(0, 2000);
      const txResult = await withDbTransaction(async (txQuery) => {
        const lockedRows = await txQuery(
          `SELECT * FROM institutional_tickets WHERE id = $1 AND institution_id = $2 FOR UPDATE;`,
          [id, instId]
        );
        if (lockedRows.length === 0) {
          return { status: 404 as const, error: 'Ticket not found.' };
        }
        const ticket = lockedRows[0];
        if (!canAccessTicket(actor, ticket)) {
          return { status: 403 as const, error: 'Forbidden' };
        }

        if (ticket.status === 'RESOLVED' || ticket.status === 'CLOSED') {
          return {
            status: 409 as const,
            error: 'Resolved or closed tickets cannot be forwarded.',
          };
        }

        if (
          actor.role === 'faculty' &&
          ticket.assigned_department_role !== 'HOMEROOM' &&
          ticket.assigned_staff_id !== actor.userId
        ) {
          return {
            status: 403 as const,
            error: 'This ticket has already been assigned to another department.',
          };
        }

        const rawTargetDept =
          ticket.is_anonymous || ticket.category === 'SAFETY'
            ? 'ADMIN'
            : String(ticket.target_department_role || 'ADMIN').trim().toUpperCase();
        const nextDept = VALID_DEPT_SET.has(rawTargetDept) ? rawTargetDept : 'ADMIN';

        if (String(ticket.assigned_department_role || '').toUpperCase() === nextDept) {
          return {
            status: 409 as const,
            error: `Ticket is already assigned to ${departmentRoleLabel(nextDept)}.`,
          };
        }

        const updated = await txQuery(
          `UPDATE institutional_tickets
           SET assigned_department_role = $1,
               assigned_staff_id = NULL,
               forwarded_by_teacher = true,
               forwarded_at = NOW(),
               status = 'FORWARDED',
               updated_at = NOW()
           WHERE id = $2
             AND institution_id = $3
             AND assigned_department_role <> $1
             AND status NOT IN ('RESOLVED', 'CLOSED')
           RETURNING *;`,
          [nextDept, id, instId]
        );

        if (updated.length === 0) {
          return {
            status: 409 as const,
            error: 'Ticket state changed concurrently. Please refresh and try again.',
          };
        }

        const msgRows = await txQuery(
          `INSERT INTO institutional_ticket_messages
           (ticket_id, institution_id, sender_role, sender_id, sender_name, body, is_internal_note)
           VALUES ($1, $2, $3, $4, $5, $6, false)
           RETURNING *;`,
          [
            id,
            instId,
            actor.role.toUpperCase(),
            safeActorSenderId,
            actor.name || actor.email || 'Staff',
            note
              ? `Forwarded to ${departmentRoleLabel(nextDept)} (${ticket.category}): ${note}`
              : `Forwarded to ${departmentRoleLabel(nextDept)} based on grievance category (${ticket.category}).`,
          ]
        );

        return {
          status: 200 as const,
          ticket: updated[0],
          message: msgRows[0] || null,
          prevDept: ticket.assigned_department_role,
          nextDept,
        };
      });

      if (txResult.status !== 200) {
        return NextResponse.json(
          { success: false, error: txResult.error },
          { status: txResult.status }
        );
      }

      await logInstitutionAudit({
        institutionId: instId,
        actorName: actor.name || actor.email || 'Staff',
        actorEmail: actor.email || undefined,
        action: 'TICKET_FORWARDED',
        entity: 'institutional_tickets',
        entityId: id,
        details: `Forwarded ticket ${txResult.ticket.ticket_number || id} from ${txResult.prevDept} to ${txResult.nextDept}`,
      });

      return NextResponse.json({
        success: true,
        ticket: sanitizeTicketForViewer(txResult.ticket, actor),
        message: txResult.message
          ? sanitizeMessageForViewer(txResult.message, txResult.ticket, actor)
          : null,
      });
    }

    if (action === 'rate') {
      const rating = Number(body?.rating);
      const feedback = String(body?.rating_feedback || '').trim().slice(0, 1000);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return NextResponse.json(
          { success: false, error: 'Rating must be between 1 and 5.' },
          { status: 400 }
        );
      }

      const txResult = await withDbTransaction(async (txQuery) => {
        const lockedRows = await txQuery(
          `SELECT * FROM institutional_tickets WHERE id = $1 AND institution_id = $2 FOR UPDATE;`,
          [id, instId]
        );
        if (lockedRows.length === 0) {
          return { status: 404 as const, error: 'Ticket not found.' };
        }
        const ticket = lockedRows[0];
        if (!canAccessTicket(actor, ticket)) {
          return { status: 403 as const, error: 'Forbidden' };
        }
        if (!isTicketOwner(actor, ticket)) {
          return {
            status: 403 as const,
            error: 'Only the ticket reporter can submit a resolution rating.',
          };
        }
        if (ticket.status !== 'RESOLVED' && ticket.status !== 'CLOSED') {
          return {
            status: 400 as const,
            error: 'Only resolved or closed tickets can be rated.',
          };
        }

        const updated = await txQuery(
          `UPDATE institutional_tickets
           SET rating = $1,
               rating_feedback = $2,
               status = 'CLOSED',
               updated_at = NOW()
           WHERE id = $3 AND institution_id = $4
           RETURNING *;`,
          [rating, feedback || null, id, instId]
        );
        return { status: 200 as const, ticket: updated[0] };
      });

      if (txResult.status !== 200) {
        return NextResponse.json(
          { success: false, error: txResult.error },
          { status: txResult.status }
        );
      }

      return NextResponse.json({
        success: true,
        ticket: sanitizeTicketForViewer(txResult.ticket, actor),
      });
    }

    if (action === 'status') {
      if (!isStaffOrAdmin) {
        return NextResponse.json(
          { success: false, error: 'Only staff or admin can update ticket status.' },
          { status: 403 }
        );
      }
      const nextStatus = String(body?.status || '').trim().toUpperCase();
      if (!VALID_STATUS_SET.has(nextStatus)) {
        return NextResponse.json({ success: false, error: 'Invalid status.' }, { status: 400 });
      }
      const reason = String(body?.note || body?.reason || '').trim().slice(0, 1000);

      const txResult = await withDbTransaction(async (txQuery) => {
        const lockedRows = await txQuery(
          `SELECT * FROM institutional_tickets WHERE id = $1 AND institution_id = $2 FOR UPDATE;`,
          [id, instId]
        );
        if (lockedRows.length === 0) {
          return { status: 404 as const, error: 'Ticket not found.' };
        }
        const ticket = lockedRows[0];
        if (!canAccessTicket(actor, ticket)) {
          return { status: 403 as const, error: 'Forbidden' };
        }

        if (
          actor.role === 'faculty' &&
          ticket.assigned_department_role !== 'HOMEROOM' &&
          ticket.assigned_staff_id !== actor.userId &&
          ticket.reporter_id !== actor.userId
        ) {
          return {
            status: 403 as const,
            error: 'Only the assigned department or admin can update this ticket status.',
          };
        }

        const isReopeningClosed = ticket.status === 'CLOSED' && nextStatus !== 'CLOSED';
        if (isReopeningClosed && !isAdminOrSuperAdmin) {
          return {
            status: 403 as const,
            error: 'Only an Institution Admin can reopen a closed ticket.',
          };
        }

        const resolvedAtSql =
          nextStatus === 'RESOLVED' || nextStatus === 'CLOSED'
            ? 'COALESCE(resolved_at, NOW())'
            : 'NULL';

        const updated = await txQuery(
          `UPDATE institutional_tickets
           SET status = $1::varchar,
               resolved_at = ${resolvedAtSql},
               updated_at = NOW()
           WHERE id = $2 AND institution_id = $3
           RETURNING *;`,
          [nextStatus, id, instId]
        );

        let auditMessage: any = null;
        if (isReopeningClosed) {
          const msgRows = await txQuery(
            `INSERT INTO institutional_ticket_messages
             (ticket_id, institution_id, sender_role, sender_id, sender_name, body, is_internal_note)
             VALUES ($1, $2, 'SYSTEM', $3, 'Audit Log', $4, false)
             RETURNING *;`,
            [
              id,
              instId,
              safeActorSenderId,
              reason
                ? `Ticket reopened by ${actor.name || actor.email || 'Admin'} (CLOSED → ${nextStatus}): ${reason}`
                : `Ticket reopened by ${actor.name || actor.email || 'Admin'} (CLOSED → ${nextStatus}).`,
            ]
          );
          auditMessage = msgRows[0] || null;
        }

        return {
          status: 200 as const,
          ticket: updated[0],
          message: auditMessage,
          prevStatus: ticket.status,
          isReopeningClosed,
        };
      });

      if (txResult.status !== 200) {
        return NextResponse.json(
          { success: false, error: txResult.error },
          { status: txResult.status }
        );
      }

      if (txResult.isReopeningClosed) {
        await logInstitutionAudit({
          institutionId: instId,
          actorName: actor.name || actor.email || 'Admin',
          actorEmail: actor.email || undefined,
          action: 'TICKET_REOPENED',
          entity: 'institutional_tickets',
          entityId: id,
          details: `Reopened ticket ${txResult.ticket.ticket_number || id} from CLOSED to ${nextStatus}${reason ? `: ${reason}` : ''}`,
          severity: 'warning',
        });
      }

      return NextResponse.json({
        success: true,
        ticket: sanitizeTicketForViewer(txResult.ticket, actor),
        message: txResult.message
          ? sanitizeMessageForViewer(txResult.message, txResult.ticket, actor)
          : null,
      });
    }

    if (action !== 'reply') {
      return NextResponse.json(
        { success: false, error: 'Unsupported ticket action.' },
        { status: 400 }
      );
    }

    // Default: reply / message
    const messageBody = String(body?.body || '').trim();
    if (!messageBody) {
      return NextResponse.json({ success: false, error: 'Message body is required.' }, { status: 400 });
    }
    if (messageBody.length > 5000) {
      return NextResponse.json(
        { success: false, error: 'Message body cannot exceed 5000 characters.' },
        { status: 400 }
      );
    }

    const requestedStatus =
      isStaffOrAdmin && body?.status !== undefined && body?.status !== null && String(body.status).trim() !== ''
        ? String(body.status).trim().toUpperCase()
        : null;

    if (requestedStatus && !VALID_STATUS_SET.has(requestedStatus)) {
      return NextResponse.json({ success: false, error: 'Invalid status.' }, { status: 400 });
    }

    const isInternalNote = isStaffOrAdmin && Boolean(body?.is_internal_note);
    const senderRole = actor.role.toUpperCase();

    const txResult = await withDbTransaction(async (txQuery) => {
      const lockedRows = await txQuery(
        `SELECT * FROM institutional_tickets WHERE id = $1 AND institution_id = $2 FOR UPDATE;`,
        [id, instId]
      );
      if (lockedRows.length === 0) {
        return { status: 404 as const, error: 'Ticket not found.' };
      }
      const ticket = lockedRows[0];
      if (!canAccessTicket(actor, ticket)) {
        return { status: 403 as const, error: 'Forbidden' };
      }

      const nextStatus = isStaffOrAdmin
        ? requestedStatus || (ticket.status === 'OPEN' ? 'IN_REVIEW' : ticket.status)
        : ticket.status === 'AWAITING_USER'
        ? 'IN_REVIEW'
        : ticket.status;

      const isReopeningClosed = ticket.status === 'CLOSED' && nextStatus !== 'CLOSED';
      if (isReopeningClosed && !isAdminOrSuperAdmin) {
        return {
          status: 403 as const,
          error: 'Only an Institution Admin can reopen a closed ticket.',
        };
      }

      const isAnonReporterMessage = Boolean(ticket.is_anonymous) && !isStaffOrAdmin;
      const effectiveSenderId = isAnonReporterMessage ? null : safeActorSenderId;
      const effectiveSenderName = isAnonReporterMessage
        ? 'Anonymous'
        : actor.name || actor.email || 'Campus User';

      // Prevent duplicate messages from concurrent double-submits or rapid retries
      const dupRows = await txQuery(
        `SELECT *
         FROM institutional_ticket_messages
         WHERE ticket_id = $1
           AND institution_id = $2
           AND sender_role = $3
           AND sender_id IS NOT DISTINCT FROM $4::uuid
           AND is_internal_note = $5
           AND body = $6
           AND created_at >= NOW() - INTERVAL '10 seconds'
         ORDER BY created_at DESC
         LIMIT 1;`,
        [id, instId, senderRole, effectiveSenderId, isInternalNote, messageBody]
      );

      if (dupRows.length > 0) {
        return {
          status: 200 as const,
          ticket,
          message: dupRows[0],
          deduplicated: true,
          isReopeningClosed: false,
        };
      }

      const msgRows = await txQuery(
        `INSERT INTO institutional_ticket_messages
         (ticket_id, institution_id, sender_role, sender_id, sender_name, body, is_internal_note)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *;`,
        [id, instId, senderRole, effectiveSenderId, effectiveSenderName, messageBody, isInternalNote]
      );

      const updated = await txQuery(
        `UPDATE institutional_tickets
         SET status = $1::varchar,
             resolved_at = CASE WHEN $1::varchar IN ('RESOLVED', 'CLOSED') THEN COALESCE(resolved_at, NOW()) ELSE NULL END,
             updated_at = NOW()
         WHERE id = $2 AND institution_id = $3
         RETURNING *;`,
        [nextStatus, id, instId]
      );

      if (isReopeningClosed) {
        await txQuery(
          `INSERT INTO institutional_ticket_messages
           (ticket_id, institution_id, sender_role, sender_id, sender_name, body, is_internal_note)
           VALUES ($1, $2, 'SYSTEM', $3, 'Audit Log', $4, false);`,
          [
            id,
            instId,
            safeActorSenderId,
            `Ticket reopened by ${actor.name || actor.email || 'Admin'} via reply (CLOSED → ${nextStatus}).`,
          ]
        );
      }

      return {
        status: 200 as const,
        ticket: updated[0],
        message: msgRows[0] || null,
        deduplicated: false,
        isReopeningClosed,
      };
    });

    if (txResult.status !== 200) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    if (txResult.isReopeningClosed) {
      await logInstitutionAudit({
        institutionId: instId,
        actorName: actor.name || actor.email || 'Admin',
        actorEmail: actor.email || undefined,
        action: 'TICKET_REOPENED',
        entity: 'institutional_tickets',
        entityId: id,
        details: `Reopened ticket ${txResult.ticket.ticket_number || id} from CLOSED to ${txResult.ticket.status} via reply`,
        severity: 'warning',
      });
    }

    return NextResponse.json({
      success: true,
      ticket: sanitizeTicketForViewer(txResult.ticket, actor),
      message: txResult.message
        ? sanitizeMessageForViewer(txResult.message, txResult.ticket, actor)
        : null,
      deduplicated: txResult.deduplicated,
    });
  } catch (error: unknown) {
    return safeTicketErrorResponse(error, 'Failed to update ticket.');
  }
}
