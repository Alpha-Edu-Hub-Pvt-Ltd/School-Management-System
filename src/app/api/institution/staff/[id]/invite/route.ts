import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest, bumpStaffPermVersion } from '@/lib/auth/permissions';
import { revokeAllUserSessions } from '@/lib/session-revocation';
import { isValidUUID } from '@/lib/tenant';
import { buildInviteUrl, createInvitationToken } from '@/lib/auth/staff-login';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

function getRequestOrigin(request: Request): string {
  const fwdHost = request.headers.get('x-forwarded-host');
  const host = fwdHost || request.headers.get('host');
  const proto = request.headers.get('x-forwarded-proto') || (host?.includes('localhost') ? 'http' : 'https');
  if (host) return `${proto}://${host}`;
  return process.env.NEXT_PUBLIC_APP_URL || 'https://alphaeduhub.in';
}

/**
 * School Admin resets access and issues a new 48h single-use password setup link
 * for an existing staff member, revoking all active sessions immediately.
 */
export async function POST(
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
    const rows = await query<{ id: string; full_name: string; account_access: unknown }>(
      `SELECT id, full_name, account_access FROM institutional_staff
        WHERE id = $1::uuid AND institution_id = $2::uuid LIMIT 1;`,
      [staffId, auth.tenantId]
    );
    if (!rows.length) {
      return NextResponse.json({ success: false, error: 'Staff member not found in institution' }, { status: 404 });
    }
    const staff = rows[0];
    const acc =
      typeof staff.account_access === 'string'
        ? (() => { try { return JSON.parse(staff.account_access); } catch { return {}; } })()
        : { ...((staff.account_access as Record<string, unknown>) || {}) };

    const invite = createInvitationToken(48);
    acc.invite_token_hash = invite.tokenHash;
    acc.invite_expires_at = invite.expiresAt;
    acc.must_change_password = true;
    delete acc.temporary_password;

    await query(
      `UPDATE institutional_staff
          SET account_access = $1::jsonb, updated_at = NOW()
        WHERE id = $2::uuid AND institution_id = $3::uuid;`,
      [JSON.stringify(acc), staffId, auth.tenantId]
    );

    await bumpStaffPermVersion(auth.tenantId, staffId);
    await revokeAllUserSessions(staffId).catch(() => {});
    await query(
      `UPDATE auth_refresh_tokens SET revoked_at = NOW()
        WHERE subject_id = $1 AND tenant_id = $2 AND revoked_at IS NULL;`,
      [staffId, auth.tenantId]
    ).catch(fallbackOnOptionalError(undefined));

    const inviteUrl = buildInviteUrl(getRequestOrigin(request), invite.rawToken, 'staff');

    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'rbac',
      action: 'STAFF_ACCESS_RESET',
      entity: 'institutional_staff',
      entityId: staffId,
      details: `Issued new 48h password setup link and revoked active sessions for ${staff.full_name}`,
      severity: 'warning',
    });

    return NextResponse.json({
      success: true,
      loginId: acc.login_username || null,
      inviteUrl,
      expiresAt: invite.expiresAt,
      revokedSessions: true,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to reset staff access' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
