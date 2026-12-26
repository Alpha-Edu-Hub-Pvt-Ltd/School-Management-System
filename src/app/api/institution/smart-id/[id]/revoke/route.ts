import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { isValidUUID } from '@/lib/tenant';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'smart_id',
    permission: 'smart_id:archive',
  });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!auth.tenantId || !isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid card UUID required' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const status = body.lost === true ? 'lost' : 'revoked';
    const reason = typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : status;

    const updated = await query(
      `UPDATE student_id_cards
       SET status = $1, revoked_at = NOW(), revoked_reason = $2
       WHERE id = $3::uuid AND institution_id = $4::uuid AND status = 'active'
       RETURNING id, card_number, status, revoked_at;`,
      [status, reason, id, auth.tenantId]
    );
    if (!updated.length) {
      return NextResponse.json({ success: false, error: 'Active card not found' }, { status: 404 });
    }

    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'smart_id',
      action: 'SMART_ID_REVOKED',
      entity: 'student_id_cards',
      entityId: id,
      severity: 'warning',
      details: `Deactivated Smart ID ${updated[0].card_number} (${status}: ${reason})`,
    });

    return NextResponse.json({ success: true, card: updated[0] });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to revoke Smart ID card' }, { status: getHttpErrorStatus(error) });
  }
}
