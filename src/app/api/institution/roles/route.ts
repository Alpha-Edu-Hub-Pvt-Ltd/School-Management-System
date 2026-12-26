import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest, bumpInstitutionPermVersion } from '@/lib/auth/permissions';
import {
  findDisallowedPermissionsForTenant,
  isWorkspaceEnabledForTenant,
} from '@/lib/auth/staff-login';
import { isValidUUID } from '@/lib/tenant';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, { actor, permission: 'rbac:view' });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const roles = await query(
      `SELECT r.id, r.institution_id, r.department_id, r.slug, r.name, r.description,
              r.workspace_key, r.is_system, r.is_active, r.created_at,
              COALESCE(
                (SELECT ARRAY_AGG(p.code ORDER BY p.code)
                   FROM role_permissions rp
                   JOIN permissions p ON p.id = rp.permission_id
                  WHERE rp.role_id = r.id),
                ARRAY[]::text[]
              ) AS permission_codes,
              (SELECT COUNT(*)::int
                 FROM staff_role_assignments sra
                WHERE sra.institution_id = $1::uuid
                  AND sra.role_id = r.id
                  AND sra.is_active = TRUE) AS assigned_staff_count
       FROM roles r
       WHERE (r.institution_id IS NULL OR r.institution_id = $1::uuid)
         AND r.is_active = TRUE
       ORDER BY r.is_system DESC, r.name ASC;`,
      [auth.tenantId]
    );
    return NextResponse.json({ success: true, roles });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to load roles' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, { actor, permission: 'rbac:manage' });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body.name || '').trim();
    const rawSlug = String(body.slug || name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const description = body.description ? String(body.description).trim() : null;
    const workspaceKey = String(body.workspace_key || 'institution').trim();
    const departmentId = body.department_id && isValidUUID(String(body.department_id))
      ? String(body.department_id)
      : null;
    const permissionCodes = Array.isArray(body.permission_codes)
      ? body.permission_codes.filter((c: unknown): c is string => typeof c === 'string')
      : [];

    if (!name || !rawSlug || ['super_admin', 'institution_admin'].includes(rawSlug)) {
      return NextResponse.json(
        { success: false, error: 'Valid custom role name/slug is required (reserved slugs blocked).' },
        { status: 400 }
      );
    }

    if (!auth.actor.isSuperAdmin) {
      if (!isWorkspaceEnabledForTenant(workspaceKey, auth.context.enabledModules)) {
        return NextResponse.json(
          {
            success: false,
            code: 'MODULE_DISABLED',
            error: `Cannot create role for workspace "${workspaceKey}" because its module is disabled for this institution.`,
          },
          { status: 403 }
        );
      }
      const violations = findDisallowedPermissionsForTenant(permissionCodes, auth.context.enabledModules);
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

    const inserted = await query(
      `INSERT INTO roles (institution_id, department_id, slug, name, description, workspace_key, is_system, is_active)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, FALSE, TRUE)
       RETURNING *;`,
      [auth.tenantId, departmentId, rawSlug, name, description, workspaceKey]
    );
    const role = inserted[0];

    if (permissionCodes.length > 0) {
      await query(
        `INSERT INTO role_permissions (role_id, permission_id)
         SELECT $1::uuid, p.id
           FROM permissions p
          WHERE p.code = ANY($2::text[])
         ON CONFLICT (role_id, permission_id) DO NOTHING;`,
        [role.id, permissionCodes]
      );
    }

    await bumpInstitutionPermVersion(auth.tenantId);
    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'rbac',
      action: 'CUSTOM_ROLE_CREATED',
      entity: 'roles',
      entityId: role.id,
      details: `Created custom role "${name}" (${rawSlug}) with ${permissionCodes.length} permissions`,
    });

    return NextResponse.json({ success: true, role: { ...role, permission_codes: permissionCodes } }, { status: 201 });
  } catch (error: any) {
    if (error?.code === '23505') {
      return NextResponse.json({ success: false, error: 'A role with this slug already exists.' }, { status: 409 });
    }
    return NextResponse.json(
      { success: false, error: 'Failed to create role' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
