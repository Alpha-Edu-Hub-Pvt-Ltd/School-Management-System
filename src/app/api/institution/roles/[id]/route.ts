import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest, bumpInstitutionPermVersion } from '@/lib/auth/permissions';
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
  const { id } = await params;
  if (!auth.tenantId || !isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid role UUID is required' }, { status: 400 });
  }

  try {
    const rows = await query(
      `SELECT r.*,
              COALESCE(
                (SELECT ARRAY_AGG(p.code ORDER BY p.code)
                   FROM role_permissions rp
                   JOIN permissions p ON p.id = rp.permission_id
                  WHERE rp.role_id = r.id),
                ARRAY[]::text[]
              ) AS permission_codes
       FROM roles r
       WHERE r.id = $1::uuid
         AND (r.institution_id IS NULL OR r.institution_id = $2::uuid)
       LIMIT 1;`,
      [id, auth.tenantId]
    );
    if (!rows.length) {
      return NextResponse.json({ success: false, error: 'Role not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, role: rows[0] });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load role' }, { status: getHttpErrorStatus(error) });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, { actor, permission: 'rbac:manage' });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!auth.tenantId || !isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid role UUID is required' }, { status: 400 });
  }

  try {
    const existing = await query<{ id: string; is_system: boolean; institution_id: string | null; name: string }>(
      `SELECT id, is_system, institution_id, name FROM roles
       WHERE id = $1::uuid AND institution_id = $2::uuid LIMIT 1;`,
      [id, auth.tenantId]
    );
    if (!existing.length) {
      return NextResponse.json(
        { success: false, error: 'Custom role not found (system templates cannot be modified directly).' },
        { status: 404 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const name = body.name ? String(body.name).trim() : null;
    const description = body.description !== undefined ? String(body.description || '').trim() : null;
    const permissionCodes = Array.isArray(body.permission_codes)
      ? body.permission_codes.filter((c: unknown): c is string => typeof c === 'string')
      : null;

    const updated = await query(
      `UPDATE roles
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           updated_at = NOW()
       WHERE id = $3::uuid AND institution_id = $4::uuid
       RETURNING *;`,
      [name, description, id, auth.tenantId]
    );

    if (permissionCodes !== null) {
      await query(`DELETE FROM role_permissions WHERE role_id = $1::uuid;`, [id]);
      if (permissionCodes.length > 0) {
        await query(
          `INSERT INTO role_permissions (role_id, permission_id)
           SELECT $1::uuid, p.id FROM permissions p WHERE p.code = ANY($2::text[])
           ON CONFLICT DO NOTHING;`,
          [id, permissionCodes]
        );
      }
    }

    await bumpInstitutionPermVersion(auth.tenantId);
    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'rbac',
      action: 'CUSTOM_ROLE_UPDATED',
      entity: 'roles',
      entityId: id,
      details: `Updated custom role "${updated[0]?.name || existing[0].name}"`,
    });

    return NextResponse.json({
      success: true,
      role: { ...updated[0], ...(permissionCodes ? { permission_codes: permissionCodes } : {}) },
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to update role' }, { status: getHttpErrorStatus(error) });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, { actor, permission: 'rbac:manage' });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!auth.tenantId || !isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid role UUID is required' }, { status: 400 });
  }

  try {
    const archived = await query(
      `UPDATE roles SET is_active = FALSE, updated_at = NOW()
       WHERE id = $1::uuid AND institution_id = $2::uuid AND is_system = FALSE
       RETURNING id, name;`,
      [id, auth.tenantId]
    );
    if (!archived.length) {
      return NextResponse.json(
        { success: false, error: 'Custom role not found or is a protected system role.' },
        { status: 404 }
      );
    }

    await query(
      `UPDATE staff_role_assignments SET is_active = FALSE, updated_at = NOW()
       WHERE role_id = $1::uuid AND institution_id = $2::uuid;`,
      [id, auth.tenantId]
    );
    await bumpInstitutionPermVersion(auth.tenantId);

    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'rbac',
      action: 'CUSTOM_ROLE_ARCHIVED',
      entity: 'roles',
      entityId: id,
      details: `Archived custom role "${archived[0].name}" and revoked active assignments`,
      severity: 'warning',
    });

    return NextResponse.json({ success: true, archived: true });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to archive role' }, { status: getHttpErrorStatus(error) });
  }
}
