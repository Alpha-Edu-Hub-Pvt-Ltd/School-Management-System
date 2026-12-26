import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest, bumpStaffPermVersion } from '@/lib/auth/permissions';
import { revokeAllUserSessions } from '@/lib/session-revocation';
import { findDisallowedPermissionsForTenant } from '@/lib/auth/staff-login';
import { isValidUUID } from '@/lib/tenant';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, { actor, permission: 'rbac:view' });
  if (!auth.ok) return auth.response;
  const { id: staffId } = await params;
  if (!auth.tenantId || !isValidUUID(staffId)) {
    return NextResponse.json({ success: false, error: 'Valid staff UUID required' }, { status: 400 });
  }

  try {
    const [staffRows, overrides] = await Promise.all([
      query(
        `SELECT id, full_name, email, status, designation, department
         FROM institutional_staff
         WHERE id = $1::uuid AND institution_id = $2::uuid LIMIT 1;`,
        [staffId, auth.tenantId]
      ),
      query(
        `SELECT spo.id, spo.effect, spo.reason, spo.expires_at, spo.created_at,
                p.code, p.module_key, p.action, p.is_sensitive
         FROM staff_permission_overrides spo
         JOIN permissions p ON p.id = spo.permission_id
         WHERE spo.institution_id = $1::uuid AND spo.staff_id = $2::uuid
         ORDER BY p.code ASC;`,
        [auth.tenantId, staffId]
      ),
    ]);

    if (!staffRows.length) {
      return NextResponse.json({ success: false, error: 'Staff member not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, staff: staffRows[0], overrides });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load staff access' }, { status: getHttpErrorStatus(error) });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, { actor, permission: 'rbac:manage' });
  if (!auth.ok) return auth.response;
  const { id: staffId } = await params;
  if (!auth.tenantId || !isValidUUID(staffId)) {
    return NextResponse.json({ success: false, error: 'Valid staff UUID required' }, { status: 400 });
  }

  try {
    const staffRows = await query<{ id: string; full_name: string }>(
      `SELECT id, full_name FROM institutional_staff
       WHERE id = $1::uuid AND institution_id = $2::uuid LIMIT 1;`,
      [staffId, auth.tenantId]
    );
    if (!staffRows.length) {
      return NextResponse.json({ success: false, error: 'Staff member not found' }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const revokeSessions = Boolean(body.revoke_sessions);
    const suspendAccount = body.status === 'suspended' || body.status === 'inactive';

    if (Array.isArray(body.overrides) && !auth.actor.isSuperAdmin) {
      const allowCodes = body.overrides
        .filter((ov: any) => ov?.effect === 'allow' && typeof ov?.code === 'string')
        .map((ov: any) => ov.code.trim());
      const violations = findDisallowedPermissionsForTenant(allowCodes, auth.context.enabledModules);
      if (violations.length > 0) {
        return NextResponse.json(
          {
            success: false,
            code: violations[0].reason === 'reserved' ? 'FORBIDDEN_PERMISSION' : 'MODULE_DISABLED',
            error: `Cannot grant permissions outside authority or for disabled modules: ${violations.map((v) => v.code).join(', ')}`,
          },
          { status: 403 }
        );
      }
    }

    if (typeof body.status === 'string' && ['active', 'suspended', 'inactive'].includes(body.status)) {
      await query(
        `UPDATE institutional_staff SET status = $1, updated_at = NOW()
         WHERE id = $2::uuid AND institution_id = $3::uuid;`,
        [body.status, staffId, auth.tenantId]
      );
    }

    if (Array.isArray(body.overrides)) {
      await query(
        `DELETE FROM staff_permission_overrides WHERE institution_id = $1::uuid AND staff_id = $2::uuid;`,
        [auth.tenantId, staffId]
      );
      for (const ov of body.overrides) {
        const code = typeof ov?.code === 'string' ? ov.code.trim() : '';
        const effect = ov?.effect === 'deny' ? 'deny' : ov?.effect === 'allow' ? 'allow' : null;
        if (!code || !effect) continue;
        const reason = typeof ov?.reason === 'string' ? ov.reason.trim() : null;
        await query(
          `INSERT INTO staff_permission_overrides
             (institution_id, staff_id, permission_id, effect, reason, granted_by)
           SELECT $1::uuid, $2::uuid, p.id, $3, $4, $5
             FROM permissions p WHERE p.code = $6
           ON CONFLICT (institution_id, staff_id, permission_id) DO UPDATE
             SET effect = EXCLUDED.effect,
                 reason = EXCLUDED.reason,
                 granted_by = EXCLUDED.granted_by;`,
          [auth.tenantId, staffId, effect, reason, auth.actor.userId, code]
        );
      }
    }

    await bumpStaffPermVersion(auth.tenantId, staffId);

    if (revokeSessions || suspendAccount) {
      await revokeAllUserSessions(staffId).catch(() => {});
      await query(
        `UPDATE auth_refresh_tokens SET revoked_at = NOW()
         WHERE subject_id = $1 AND tenant_id = $2 AND revoked_at IS NULL;`,
        [staffId, auth.tenantId]
      ).catch(fallbackOnOptionalError(undefined));
    }

    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'rbac',
      action: suspendAccount ? 'STAFF_ACCESS_SUSPENDED' : 'STAFF_ACCESS_UPDATED',
      entity: 'staff_permission_overrides',
      entityId: staffId,
      details: `Updated access overrides / status=${body.status || 'unchanged'} revoke=${revokeSessions || suspendAccount} for ${staffRows[0].full_name}`,
      severity: suspendAccount ? 'warning' : 'info',
    });

    return NextResponse.json({
      success: true,
      revokedSessions: revokeSessions || suspendAccount,
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to update staff access' }, { status: getHttpErrorStatus(error) });
  }
}
