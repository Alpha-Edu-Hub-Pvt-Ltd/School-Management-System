import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { authenticateRequest } from '@/lib/auth/guards';
import {
  ALLOWED_TICKET_STATUSES,
  computeSlaDueAt,
  departmentRoleLabel,
  normalizeTicketCategory,
  normalizeTicketPriority,
  resolveTargetDepartmentRole,
} from '@/lib/rms';
import {
  resolveTicketContext,
  safeTicketErrorResponse,
  sanitizeTicketForViewer,
  withDbTransaction,
} from '@/lib/rms-server';

export const dynamic = 'force-dynamic';

const VALID_STATUS_SET = new Set<string>(ALLOWED_TICKET_STATUSES);

export async function GET(request: Request) {
  try {
    const auth = await resolveTicketContext(request, await authenticateRequest(request));
    if (!auth.ok) return auth.response;
    const { actor, instId } = auth;

    const url = new URL(request.url);
    const statusFilter = String(url.searchParams.get('status') || '').trim().toUpperCase();
    const categoryFilter = String(url.searchParams.get('category') || '').trim().toUpperCase();

    const whereClauses: string[] = ['t.institution_id = $1'];
    const params: any[] = [instId];

    if (actor.isSuperAdmin || actor.isInstitutionAdmin) {
      // Admin / Principal / Super Admin sees all tickets within the active institution
    } else if (actor.role === 'finance' || actor.role === 'accountant') {
      whereClauses.push(`t.assigned_department_role = 'FINANCE'`);
    } else if (actor.role === 'exam_controller') {
      whereClauses.push(`t.assigned_department_role = 'EXAM_CONTROLLER'`);
    } else if (actor.role === 'operations') {
      whereClauses.push(
        `t.assigned_department_role IN ('TRANSPORT_MANAGER', 'ADMIN') AND t.is_anonymous = false AND t.category <> 'SAFETY'`
      );
    } else if (actor.role === 'faculty') {
      params.push(actor.userId);
      whereClauses.push(
        `((t.homeroom_teacher_id = $${params.length} AND t.is_anonymous = false AND t.category <> 'SAFETY') OR t.assigned_staff_id = $${params.length} OR t.reporter_id = $${params.length})`
      );
    } else if (actor.role === 'student' || actor.role === 'parent') {
      params.push(actor.userId);
      whereClauses.push(`(t.reporter_id = $${params.length} OR t.student_id = $${params.length})`);
    } else {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    if (statusFilter && statusFilter !== 'ALL') {
      if (!VALID_STATUS_SET.has(statusFilter)) {
        return NextResponse.json({ success: false, error: 'Invalid status filter.' }, { status: 400 });
      }
      params.push(statusFilter);
      whereClauses.push(`t.status = $${params.length}`);
    }
    if (categoryFilter && categoryFilter !== 'ALL') {
      const normalizedCat = normalizeTicketCategory(categoryFilter);
      params.push(normalizedCat);
      whereClauses.push(`t.category = $${params.length}`);
    }

    // Append includeInternalNotes AFTER all whereClauses params so placeholder indices stay aligned
    const includeInternalNotes = actor.role !== 'student' && actor.role !== 'parent';
    const queryParams = [...params, includeInternalNotes];
    const includeNotesParamIdx = queryParams.length;

    const tickets = await query(
      `SELECT t.*,
              c.class_grade,
              c.section,
              c.class_label,
              stf.full_name AS homeroom_teacher_name,
              (SELECT COUNT(*)::int
               FROM institutional_ticket_messages m
               WHERE m.ticket_id = t.id
                 AND m.institution_id = t.institution_id
                 AND ($${includeNotesParamIdx}::boolean OR m.is_internal_note = false)) AS message_count
       FROM institutional_tickets t
       LEFT JOIN institutional_classes c ON c.id = t.class_id AND c.institution_id = t.institution_id
       LEFT JOIN institutional_staff stf ON stf.id = t.homeroom_teacher_id AND stf.institution_id = t.institution_id
       WHERE ${whereClauses.join(' AND ')}
       ORDER BY
         CASE WHEN t.status IN ('OPEN', 'IN_REVIEW', 'FORWARDED', 'REOPENED') AND t.sla_due_at < NOW() THEN 0 ELSE 1 END ASC,
         t.created_at DESC
       LIMIT 250;`,
      queryParams
    );

    const sanitized = tickets.map((t: any) => sanitizeTicketForViewer(t, actor));

    return NextResponse.json(
      { success: true, tickets: sanitized },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: unknown) {
    return safeTicketErrorResponse(error, 'Failed to load tickets.');
  }
}

export async function POST(request: Request) {
  try {
    const auth = await resolveTicketContext(request, await authenticateRequest(request));
    if (!auth.ok) return auth.response;
    const { actor, instId } = auth;

    if (!actor.userId || !isValidUUID(actor.userId)) {
      return NextResponse.json(
        { success: false, error: 'A valid user identifier is required to submit a ticket.' },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => null);
    const subject = String(body?.subject || '').trim().slice(0, 240);
    const description = String(body?.description || '').trim();
    const category = normalizeTicketCategory(body?.category);
    const priority = normalizeTicketPriority(body?.priority);
    const isAnonymous = Boolean(body?.is_anonymous);
    const attachmentKey = body?.attachment_key ? String(body.attachment_key).trim() : null;

    if (!subject || !description) {
      return NextResponse.json(
        { success: false, error: 'Subject and description are required.' },
        { status: 400 }
      );
    }

    const reporterType: 'STUDENT' | 'PARENT' | 'TEACHER' =
      actor.role === 'parent'
        ? 'PARENT'
        : actor.role === 'student'
        ? 'STUDENT'
        : 'TEACHER';

    let studentId: string | null = null;
    if (actor.role === 'student') {
      studentId = actor.userId;
    } else if (body?.student_id) {
      const candidate = String(body.student_id).trim();
      if (!isValidUUID(candidate)) {
        return NextResponse.json({ success: false, error: 'Invalid student_id.' }, { status: 400 });
      }
      studentId = candidate;
    }

    let classId: string | null = null;
    let homeroomTeacherId: string | null = null;
    let reporterCode: string | null = null;
    let reporterName = actor.name || actor.email || 'Campus User';

    if (studentId) {
      const stuRows = await query(
        `SELECT s.id, s.full_name, s.student_code, s.class_id, c.homeroom_teacher_id
         FROM institutional_students s
         LEFT JOIN institutional_classes c ON c.id = s.class_id AND c.institution_id = s.institution_id
         WHERE s.id = $1 AND s.institution_id = $2 AND s.deleted_at IS NULL
         LIMIT 1;`,
        [studentId, instId]
      );
      if (stuRows.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Student not found in this institution.' },
          { status: 404 }
        );
      }
      reporterName = stuRows[0].full_name || reporterName;
      reporterCode = stuRows[0].student_code || null;
      classId = stuRows[0].class_id || null;
      homeroomTeacherId = stuRows[0].homeroom_teacher_id || null;
    } else if (actor.role === 'faculty') {
      const stfRows = await query(
        `SELECT full_name, staff_code FROM institutional_staff WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [actor.userId, instId]
      );
      if (stfRows[0]) {
        reporterName = stfRows[0].full_name || reporterName;
        reporterCode = stfRows[0].staff_code || null;
      }
    }

    const targetDept = resolveTargetDepartmentRole(category, isAnonymous);

    // Route student/parent non-anonymous & non-safety tickets to Homeroom Teacher first (when assigned)
    const routeToHomeroomFirst =
      (reporterType === 'STUDENT' || reporterType === 'PARENT') &&
      !isAnonymous &&
      category !== 'SAFETY' &&
      Boolean(homeroomTeacherId);

    const assignedDept = routeToHomeroomFirst ? 'HOMEROOM' : targetDept;
    const assignedStaffId = routeToHomeroomFirst ? homeroomTeacherId : null;
    const slaDueAt = computeSlaDueAt(priority);

    const ticket = await withDbTransaction(async (txQuery) => {
      const seqRes = await txQuery<{ next_seq: number }>(
        `SELECT COALESCE(MAX(NULLIF(regexp_replace(ticket_number, '^.*-(\\d+)$', '\\1'), ticket_number)::int), 0) + 1 AS next_seq
         FROM institutional_tickets
         WHERE institution_id = $1;`,
        [instId]
      );
      const seq = Number(seqRes[0]?.next_seq || 1);
      const ticketNumber = `TKT-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;

      const inserted = await txQuery(
        `INSERT INTO institutional_tickets (
          institution_id, ticket_number, reporter_type, reporter_id, reporter_name, reporter_code,
          student_id, class_id, homeroom_teacher_id, category, priority,
          assigned_department_role, target_department_role, assigned_staff_id,
          is_anonymous, subject, description, attachment_key, status, sla_due_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11,
          $12, $13, $14,
          $15, $16, $17, $18, 'OPEN', $19
        )
        RETURNING *;`,
        [
          instId,
          ticketNumber,
          reporterType,
          actor.userId,
          isAnonymous ? 'Anonymous' : reporterName,
          isAnonymous ? 'HIDDEN' : reporterCode,
          studentId,
          classId,
          homeroomTeacherId,
          category,
          priority,
          assignedDept,
          targetDept,
          assignedStaffId,
          isAnonymous,
          subject,
          description,
          attachmentKey,
          slaDueAt.toISOString(),
        ]
      );

      const createdTicket = inserted[0];
      await txQuery(
        `INSERT INTO institutional_ticket_messages
         (ticket_id, institution_id, sender_role, sender_id, sender_name, body, is_internal_note)
         VALUES ($1, $2, 'SYSTEM', $3, 'RMS Router', $4, false);`,
        [
          createdTicket.id,
          instId,
          isAnonymous ? null : actor.userId,
          routeToHomeroomFirst
            ? `Assigned to Homeroom Teacher for initial review. If forwarded, routes automatically to ${departmentRoleLabel(targetDept)}.`
            : `Auto-routed to ${departmentRoleLabel(assignedDept)} (${category}).`,
        ]
      );

      return createdTicket;
    });

    return NextResponse.json(
      { success: true, ticket: sanitizeTicketForViewer(ticket, actor) },
      { status: 201 }
    );
  } catch (error: unknown) {
    return safeTicketErrorResponse(error, 'Failed to create ticket.');
  }
}
