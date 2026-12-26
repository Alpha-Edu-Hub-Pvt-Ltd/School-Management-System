import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest, bumpStaffPermVersion } from '@/lib/auth/permissions';
import { isWorkspaceEnabledForTenant } from '@/lib/auth/staff-login';
import { revokeAllUserSessions } from '@/lib/session-revocation';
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
    const assignments = await query(
      `SELECT sra.id, sra.role_id, sra.department_id, sra.class_scope,
              sra.is_primary, sra.is_active, sra.expires_at, sra.created_at,
              r.slug AS role_slug, r.name AS role_name, r.workspace_key,
              d.name AS department_name
       FROM staff_role_assignments sra
       JOIN roles r ON r.id = sra.role_id
       LEFT JOIN departments d ON d.id = sra.department_id
       WHERE sra.institution_id = $1::uuid AND sra.staff_id = $2::uuid
       ORDER BY sra.is_primary DESC, r.name ASC;`,
      [auth.tenantId, staffId]
    );
    return NextResponse.json({ success: true, assignments });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load staff roles' }, { status: getHttpErrorStatus(error) });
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
    const staffCheck = await query<{ id: string; full_name: string }>(
      `SELECT id, full_name FROM institutional_staff
       WHERE id = $1::uuid AND institution_id = $2::uuid LIMIT 1;`,
      [staffId, auth.tenantId]
    );
    if (!staffCheck.length) {
      return NextResponse.json({ success: false, error: 'Staff member not found in institution' }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const rawAssignments = Array.isArray(body.assignments) ? body.assignments : [];

    // Validate all supplied role_ids belong to global templates or this tenant
    const roleIds = rawAssignments
      .map((a: any) => String(a?.role_id || ''))
      .filter((r: string) => isValidUUID(r));

    if (roleIds.length !== rawAssignments.length) {
      return NextResponse.json({ success: false, error: 'All assignments require valid role_id UUIDs' }, { status: 400 });
    }

    if (roleIds.length > 0) {
      const validRoles = await query<{ id: string; slug: string; workspace_key: string | null }>(
        `SELECT id, slug, workspace_key FROM roles
         WHERE id = ANY($1::uuid[])
           AND is_active = TRUE
           AND (institution_id IS NULL OR institution_id = $2::uuid);`,
        [roleIds, auth.tenantId]
      );
      if (validRoles.length !== new Set(roleIds).size) {
        return NextResponse.json({ success: false, error: 'One or more role IDs are invalid or belong to another institution.' }, { status: 400 });
      }
      if (validRoles.some((r) => r.slug === 'super_admin' || r.slug === 'institution_admin')) {
        return NextResponse.json({ success: false, error: 'Cannot assign super_admin or institution_admin role.' }, { status: 403 });
      }
      // Prevent School Admin from granting roles tied to modules disabled by Super Admin
      if (!auth.actor.isSuperAdmin) {
        const disabledRole = validRoles.find(
          (r) => !isWorkspaceEnabledForTenant(r.workspace_key, auth.context.enabledModules)
        );
        if (disabledRole) {
          return NextResponse.json(
            {
              success: false,
              code: 'MODULE_DISABLED',
              error: `Cannot assign "${disabledRole.slug}" because its module is disabled for this institution.`,
            },
            { status: 403 }
          );
        }
      }
    }

    await query(
      `DELETE FROM staff_role_assignments WHERE institution_id = $1::uuid AND staff_id = $2::uuid;`,
      [auth.tenantId, staffId]
    );

    for (const entry of rawAssignments) {
      const deptId = entry.department_id && isValidUUID(String(entry.department_id))
        ? String(entry.department_id)
        : null;
      const classScope = Array.isArray(entry.class_scope)
        ? entry.class_scope.filter((c: unknown): c is string => typeof c === 'string' && isValidUUID(c))
        : [];
      const expiresAt = entry.expires_at ? new Date(String(entry.expires_at)) : null;

      await query(
        `INSERT INTO staff_role_assignments
           (institution_id, staff_id, role_id, department_id, class_scope, is_primary, is_active, assigned_by, expires_at)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::jsonb, $6, TRUE, $7, $8)
         ON CONFLICT (institution_id, staff_id, role_id) DO UPDATE
           SET department_id = EXCLUDED.department_id,
               class_scope = EXCLUDED.class_scope,
               is_primary = EXCLUDED.is_primary,
               is_active = TRUE,
               assigned_by = EXCLUDED.assigned_by,
               expires_at = EXCLUDED.expires_at,
               updated_at = NOW();`,
        [
          auth.tenantId,
          staffId,
          String(entry.role_id),
          deptId,
          JSON.stringify(classScope),
          Boolean(entry.is_primary),
          auth.actor.userId,
          expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt.toISOString() : null,
        ]
      );
    }

    await bumpStaffPermVersion(auth.tenantId, staffId);
    await revokeAllUserSessions(staffId).catch(() => {});
    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'rbac',
      action: 'STAFF_ROLES_UPDATED',
      entity: 'staff_role_assignments',
      entityId: staffId,
      details: `Updated ${rawAssignments.length} role assignments for ${staffCheck[0].full_name}`,
    });

    return NextResponse.json({ success: true, assignedCount: rawAssignments.length });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to update staff roles' }, { status: getHttpErrorStatus(error) });
  }
}
