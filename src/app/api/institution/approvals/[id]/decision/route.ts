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
    permission: ['approval_workflows:approve', 'approval_workflows:reject'],
    mode: 'any',
  });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!auth.tenantId || !isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid approval request UUID required' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const decision = body.decision === 'approve' ? 'approved' : body.decision === 'reject' ? 'rejected' : null;
    const note = typeof body.decision_note === 'string' ? body.decision_note.trim() : null;

    if (!decision) {
      return NextResponse.json({ success: false, error: 'decision must be "approve" or "reject"' }, { status: 400 });
    }

    const existing = await query<{
      id: string;
      status: string;
      requested_by_id: string;
      module_key: string;
      entity_type: string;
      entity_id: string;
      title: string;
    }>(
      `SELECT id, status, requested_by_id, module_key, entity_type, entity_id, title
       FROM approval_requests
       WHERE id = $1::uuid AND institution_id = $2::uuid LIMIT 1;`,
      [id, auth.tenantId]
    );
    if (!existing.length) {
      return NextResponse.json({ success: false, error: 'Approval request not found' }, { status: 404 });
    }
    const reqRow = existing[0];
    if (reqRow.status !== 'pending') {
      return NextResponse.json({ success: false, error: `Request is already ${reqRow.status}` }, { status: 409 });
    }

    // Segregation of duties (maker-checker): requester cannot approve/reject their own request
    if (reqRow.requested_by_id === auth.actor.userId && !auth.actor.isSuperAdmin) {
      return NextResponse.json(
        { success: false, error: 'Segregation of duties: you cannot decide your own approval request.' },
        { status: 403 }
      );
    }

    const updated = await query(
      `UPDATE approval_requests
       SET status = $1,
           reviewed_by_id = $2,
           reviewed_by_name = $3,
           decision_note = $4,
           decided_at = NOW()
       WHERE id = $5::uuid AND institution_id = $6::uuid AND status = 'pending'
       RETURNING *;`,
      [decision, auth.actor.userId, auth.actor.name || auth.actor.email, note, id, auth.tenantId]
    );

    if (!updated.length) {
      return NextResponse.json({ success: false, error: 'Approval request was already decided' }, { status: 409 });
    }

    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: reqRow.module_key,
      action: `APPROVAL_${decision.toUpperCase()}`,
      entity: reqRow.entity_type,
      entityId: reqRow.entity_id,
      details: `${decision.toUpperCase()} request "${reqRow.title}"${note ? ` — ${note}` : ''}`,
      severity: decision === 'approved' ? 'warning' : 'info',
    });

    return NextResponse.json({ success: true, approval: updated[0] });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to process approval decision' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
