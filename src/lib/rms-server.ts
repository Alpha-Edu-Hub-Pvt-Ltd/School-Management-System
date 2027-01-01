import { NextResponse } from 'next/server';
import { getDbPool, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID, resolveTenant } from '@/lib/tenant';
import { authenticateRequest, type VerifiedActor } from '@/lib/auth/guards';

const ALLOWED_TICKET_ROLES = new Set([
  'super_admin',
  'institution_admin',
  'finance',
  'accountant',
  'exam_controller',
  'operations',
  'faculty',
  'student',
  'parent',
]);

export type TicketAuthContext =
  | { ok: true; actor: VerifiedActor; instId: string }
  | { ok: false; response: NextResponse };

/**
 * Resolves and verifies actor + tenant isolation for all /api/institution/tickets* endpoints.
 * - Unauthenticated requests -> 401
 * - Disallowed roles -> 403
 * - Non-super-admin cross-tenant header/query spoofing -> 403
 * - Super admin -> resolves active tenant from header, query param, or switched institution cookie
 */
export async function resolveTicketContext(
  request: Request,
  verifiedActor?: VerifiedActor | null
): Promise<TicketAuthContext> {
  const actor = verifiedActor === undefined ? await authenticateRequest(request) : verifiedActor;
  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }

  if (!ALLOWED_TICKET_ROLES.has(actor.role)) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
    };
  }

  if (actor.isSuperAdmin) {
    const headerInst = request.headers.get('x-institution-id')?.trim() || null;
    let queryInst: string | null = null;
    try {
      const url = new URL(request.url);
      queryInst =
        (url.searchParams.get('institutionId') || url.searchParams.get('institution_id'))?.trim() ||
        null;
    } catch {
      // Ignore malformed URL hints
    }
    const explicitInst = headerInst || queryInst;
    if (explicitInst && !isValidUUID(explicitInst)) {
      return {
        ok: false,
        response: NextResponse.json(
          { success: false, error: 'Invalid institution ID.' },
          { status: 400 }
        ),
      };
    }

    const tenant = await resolveTenant(request, explicitInst);
    if (!tenant?.id || !isValidUUID(tenant.id)) {
      return {
        ok: false,
        response: NextResponse.json(
          { success: false, error: 'A valid institution context is required.' },
          { status: 400 }
        ),
      };
    }

    return { ok: true, actor, instId: tenant.id };
  }

  if (!actor.tenantId || !isValidUUID(actor.tenantId)) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
    };
  }

  // Explicitly reject cross-tenant spoofing via headers or query params
  const headerInst = request.headers.get('x-institution-id')?.trim() || null;
  let queryInst: string | null = null;
  try {
    const url = new URL(request.url);
    queryInst =
      (url.searchParams.get('institutionId') || url.searchParams.get('institution_id'))?.trim() ||
      null;
  } catch {
    // Ignore malformed URL hints
  }
  if (
    (headerInst && headerInst !== actor.tenantId) ||
    (queryInst && queryInst !== actor.tenantId)
  ) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
    };
  }

  return { ok: true, actor, instId: actor.tenantId };
}

export function isTicketOwner(actor: VerifiedActor, ticket: any): boolean {
  if (!actor.userId || !ticket) return false;
  if (ticket.reporter_id && ticket.reporter_id === actor.userId) return true;
  if (ticket.student_id && ticket.student_id === actor.userId) return true;
  return false;
}

export function canAccessTicket(actor: VerifiedActor, ticket: any): boolean {
  if (actor.isSuperAdmin || actor.isInstitutionAdmin) return true;
  if (actor.role === 'finance' || actor.role === 'accountant') {
    return ticket.assigned_department_role === 'FINANCE';
  }
  if (actor.role === 'exam_controller') {
    return ticket.assigned_department_role === 'EXAM_CONTROLLER';
  }
  if (actor.role === 'operations') {
    return (
      !ticket.is_anonymous &&
      ticket.category !== 'SAFETY' &&
      ['TRANSPORT_MANAGER', 'ADMIN'].includes(ticket.assigned_department_role)
    );
  }
  if (actor.role === 'faculty') {
    if (isTicketOwner(actor, ticket)) return true;
    if (ticket.is_anonymous || ticket.category === 'SAFETY') return false;
    return (
      ticket.homeroom_teacher_id === actor.userId ||
      ticket.assigned_staff_id === actor.userId
    );
  }
  if (actor.role === 'student' || actor.role === 'parent') {
    return isTicketOwner(actor, ticket);
  }
  return false;
}

/**
 * Masks reporter identity fields on anonymous tickets for every non-owner viewer.
 */
export function sanitizeTicketForViewer(ticket: any, actor: VerifiedActor): any {
  if (!ticket || !ticket.is_anonymous) return ticket;
  if (isTicketOwner(actor, ticket)) return ticket;
  return {
    ...ticket,
    reporter_name: 'Anonymous',
    reporter_code: 'HIDDEN',
    reporter_id: null,
    student_id: null,
  };
}

/**
 * Masks sender identity metadata on anonymous ticket messages for every non-owner viewer.
 */
export function sanitizeMessageForViewer(message: any, ticket: any, actor: VerifiedActor): any {
  if (!message || !ticket?.is_anonymous) return message;
  if (isTicketOwner(actor, ticket)) return message;

  const senderRole = String(message.sender_role || '').toUpperCase();
  if (senderRole === 'STUDENT' || senderRole === 'PARENT') {
    return {
      ...message,
      sender_id: null,
      sender_name: 'Anonymous',
    };
  }
  if (senderRole === 'SYSTEM') {
    return {
      ...message,
      sender_id: null,
    };
  }
  return message;
}

export async function withDbTransaction<T>(
  fn: (txQuery: <R = any>(text: string, params?: any[]) => Promise<R[]>) => Promise<T>
): Promise<T> {
  const pool = getDbPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const txQuery = async <R = any>(text: string, params?: any[]): Promise<R[]> => {
      const result = await client.query(text, params);
      return result.rows as R[];
    };
    const out = await fn(txQuery);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve original error
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Maps internal / database errors to safe client responses without exposing SQL details.
 */
export function safeTicketErrorResponse(error: unknown, fallbackMessage: string): NextResponse {
  console.error('[RMS TICKETS API ERROR]:', error);
  const pgCode = (error as { code?: string } | null)?.code;
  if (pgCode === '22P02') {
    return NextResponse.json(
      { success: false, error: 'Invalid input identifier or format.' },
      { status: 400 }
    );
  }
  if (pgCode === '23505') {
    return NextResponse.json(
      { success: false, error: 'A conflicting ticket record already exists. Please retry.' },
      { status: 409 }
    );
  }
  if (pgCode === '23503' || pgCode === '23514') {
    return NextResponse.json(
      { success: false, error: 'Invalid ticket reference or field value.' },
      { status: 400 }
    );
  }
  const status = getHttpErrorStatus(error);
  return NextResponse.json(
    {
      success: false,
      error: status === 503 ? 'Database service is temporarily unavailable.' : fallbackMessage,
    },
    { status }
  );
}
