import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { authenticateRequest, hasPlatformPermission, requireInstitutionTenant } from '@/lib/auth/guards';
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
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    let instId = actor.tenantId && isValidUUID(actor.tenantId) ? actor.tenantId : '';
    if (!instId) {
      const tenantAuth = await requireInstitutionTenant(request, null, {
        platformPermission: 'support:manage',
        allowAccountant: true,
        allowExamController: true,
        allowOperations: true,
      });
      if (!tenantAuth.ok) return tenantAuth.response;
      instId = tenantAuth.instId;
    }
    const url = new URL(request.url);
    const statusFilter = String(url.searchParams.get('status') || '').trim().toUpperCase();
    const categoryFilter = String(url.searchParams.get('category') || '').trim().toUpperCase();

    const whereClauses: string[] = ['t.institution_id = $1'];
    const params: any[] = [instId];

    if (hasPlatformPermission(actor, 'support:manage') || actor.isInstitutionAdmin) {
      // Admin / Principal sees all institutional tickets
    } else if (actor.role === 'finance' || actor.role === 'accountant') {
      whereClauses.push(`t.assigned_department_role = 'FINANCE'`);
    } else if (actor.role === 'exam_controller') {
      whereClauses.push(`t.assigned_department_role = 'EXAM_CONTROLLER'`);
    } else if (actor.role === 'operations') {
      whereClauses.push(`t.assigned_department_role IN ('TRANSPORT_MANAGER', 'ADMIN') AND t.is_anonymous = false AND t.category <> 'SAFETY'`);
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
      params.push(statusFilter);
      whereClauses.push(`t.status = $${params.length}`);
    }
    if (categoryFilter && categoryFilter !== 'ALL') {
      params.push(categoryFilter);
      whereClauses.push(`t.category = $${params.length}`);
    }

    const tickets = await query(
      `SELECT t.*,
              c.class_grade,
              c.section,
              c.class_label,
              stf.full_name AS homeroom_teacher_name,
              (SELECT COUNT(*)::int FROM institutional_ticket_messages m
               WHERE m.ticket_id = t.id
                 AND ($2::boolean OR m.is_internal_note = false)) AS message_count
       FROM institutional_tickets t
       LEFT JOIN institutional_classes c ON c.id = t.class_id
       LEFT JOIN institutional_staff stf ON stf.id = t.homeroom_teacher_id
       WHERE ${whereClauses.join(' AND ')}
       ORDER BY
         CASE WHEN t.status IN ('OPEN', 'IN_REVIEW', 'FORWARDED', 'REOPENED') AND t.sla_due_at < NOW() THEN 0 ELSE 1 END ASC,
         t.created_at DESC
       LIMIT 250;`,
      [...params.slice(0, 1), actor.role !== 'student' && actor.role !== 'parent', ...params.slice(1)]
    ).catch(async () => {
      // Simpler fallback query without $2 index shift complexity
      const rows = await query(
        `SELECT t.*,
                c.class_grade,
                c.section,
                c.class_label,
                stf.full_name AS homeroom_teacher_name
         FROM institutional_tickets t
         LEFT JOIN institutional_classes c ON c.id = t.class_id
         LEFT JOIN institutional_staff stf ON stf.id = t.homeroom_teacher_id
         WHERE ${whereClauses.join(' AND ')}
         ORDER BY t.created_at DESC
         LIMIT 250;`,
        params
      );
      return rows;
    });

    const sanitized = tickets.map((t: any) => {
      if (t.is_anonymous && actor.role !== 'student' && actor.role !== 'parent') {
        return {
          ...t,
          reporter_name: 'Anonymous',
          reporter_code: 'HIDDEN',
        };
      }
      return t;
    });

    return NextResponse.json({ success: true, tickets: sanitized });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load tickets.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    let instId = actor.tenantId && isValidUUID(actor.tenantId) ? actor.tenantId : '';
    if (!instId) {
      const tenantAuth = await requireInstitutionTenant(request, null, {
        allowAccountant: true,
        allowExamController: true,
        allowOperations: true,
      });
      if (!tenantAuth.ok) return tenantAuth.response;
      instId = tenantAuth.instId;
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

    let studentId: string | null =
      actor.role === 'student'
        ? actor.userId
        : body?.student_id && isValidUUID(String(body.student_id))
        ? String(body.student_id)
        : null;
    let classId: string | null = null;
    let homeroomTeacherId: string | null = null;
    let reporterCode: string | null = null;
    let reporterName = actor.name || actor.email || 'Campus User';

    if (studentId) {
      const stuRows = await query(
        `SELECT s.id, s.full_name, s.student_code, s.class_id, c.homeroom_teacher_id
         FROM institutional_students s
         LEFT JOIN institutional_classes c ON c.id = s.class_id
         WHERE s.id = $1 AND s.institution_id = $2 AND s.deleted_at IS NULL
         LIMIT 1;`,
        [studentId, instId]
      );
      if (stuRows[0]) {
        reporterName = stuRows[0].full_name || reporterName;
        reporterCode = stuRows[0].student_code || null;
        classId = stuRows[0].class_id || null;
        homeroomTeacherId = stuRows[0].homeroom_teacher_id || null;
      }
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

    const seqRes = await query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM institutional_tickets WHERE institution_id = $1;`,
      [instId]
    );
    const seq = Number(seqRes[0]?.cnt || 0) + 1;
    const ticketNumber = `TKT-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;

    const inserted = await query(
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

    const ticket = inserted[0];

    await query(
      `INSERT INTO institutional_ticket_messages
       (ticket_id, institution_id, sender_role, sender_id, sender_name, body, is_internal_note)
       VALUES ($1, $2, 'SYSTEM', $3, 'RMS Router', $4, false);`,
      [
        ticket.id,
        instId,
        actor.userId,
        routeToHomeroomFirst
          ? `Assigned to Homeroom Teacher for initial review. If forwarded, routes automatically to ${departmentRoleLabel(targetDept)}.`
          : `Auto-routed to ${departmentRoleLabel(assignedDept)} (${category}).`,
      ]
    ).catch(() => {});

    return NextResponse.json({ success: true, ticket }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to create ticket.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
