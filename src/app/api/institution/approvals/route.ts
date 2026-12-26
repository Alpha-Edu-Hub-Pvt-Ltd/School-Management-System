import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { isKnownModuleKey } from '@/lib/auth/module-registry';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    permission: ['approval_workflows:view', 'approval_workflows:approve'],
    mode: 'any',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || 'all';
    const moduleFilter = searchParams.get('module') || null;
    const allowedStatuses = new Set(['pending', 'approved', 'rejected', 'cancelled']);
    const statusParam = allowedStatuses.has(status) ? status : null;
    const moduleParam = moduleFilter && isKnownModuleKey(moduleFilter) ? moduleFilter : null;

    const approvals = await query(
      `SELECT id, module_key, entity_type, entity_id, action_type, title, payload,
              status, requested_by_id, requested_by_name, requested_by_role,
              reviewed_by_id, reviewed_by_name, decision_note, requested_at, decided_at
       FROM approval_requests
       WHERE institution_id = $1::uuid
         AND ($2::text IS NULL OR status = $2)
         AND ($3::text IS NULL OR module_key = $3)
       ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, requested_at DESC
       LIMIT 200;`,
      [auth.tenantId, statusParam, moduleParam]
    );

    return NextResponse.json({ success: true, approvals });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to load approval requests' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, { actor });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const moduleKey = String(body.module_key || '').trim();
    const entityType = String(body.entity_type || '').trim();
    const entityId = String(body.entity_id || '').trim();
    const actionType = String(body.action_type || '').trim();
    const title = String(body.title || '').trim();
    const payload = body.payload && typeof body.payload === 'object' ? body.payload : {};

    if (!moduleKey || !isKnownModuleKey(moduleKey) || !entityType || !entityId || !actionType || !title) {
      return NextResponse.json(
        { success: false, error: 'module_key, entity_type, entity_id, action_type, and title are required' },
        { status: 400 }
      );
    }

    const inserted = await query(
      `INSERT INTO approval_requests
         (institution_id, module_key, entity_type, entity_id, action_type, title, payload,
          status, requested_by_id, requested_by_name, requested_by_role)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::jsonb, 'pending', $8, $9, $10)
       RETURNING *;`,
      [
        auth.tenantId,
        moduleKey,
        entityType,
        entityId,
        actionType,
        title,
        JSON.stringify(payload),
        auth.actor.userId,
        auth.actor.name || auth.actor.email,
        auth.actor.role,
      ]
    );

    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey,
      action: 'APPROVAL_REQUEST_CREATED',
      entity: entityType,
      entityId,
      details: `Submitted approval request: ${title}`,
    });

    return NextResponse.json({ success: true, approval: inserted[0] }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to submit approval request' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
