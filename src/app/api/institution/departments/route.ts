import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { isKnownModuleKey } from '@/lib/auth/module-registry';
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
    const rows = await query(
      `SELECT d.id, d.code, d.name, d.description, d.module_key, d.head_staff_id,
              d.is_system, d.is_active, d.created_at, d.updated_at,
              s.full_name AS head_staff_name,
              (SELECT COUNT(DISTINCT sra.staff_id)::int
                 FROM staff_role_assignments sra
                WHERE sra.institution_id = d.institution_id
                  AND sra.department_id = d.id
                  AND sra.is_active = TRUE) AS staff_count
       FROM departments d
       LEFT JOIN institutional_staff s ON s.id = d.head_staff_id
       WHERE d.institution_id = $1::uuid
       ORDER BY d.is_system DESC, d.name ASC;`,
      [auth.tenantId]
    );
    return NextResponse.json({ success: true, departments: rows });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to load departments' },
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
    const rawCode = String(body.code || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const name = String(body.name || '').trim();
    const description = body.description ? String(body.description).trim() : null;
    const moduleKey = body.module_key ? String(body.module_key).trim() : null;

    if (!rawCode || rawCode.length < 2 || !name) {
      return NextResponse.json(
        { success: false, error: 'Valid department code and name are required' },
        { status: 400 }
      );
    }
    if (moduleKey && !isKnownModuleKey(moduleKey)) {
      return NextResponse.json(
        { success: false, error: `Unknown module_key: ${moduleKey}` },
        { status: 400 }
      );
    }

    const inserted = await query(
      `INSERT INTO departments (institution_id, code, name, description, module_key, is_system, is_active)
       VALUES ($1::uuid, $2, $3, $4, $5, FALSE, TRUE)
       ON CONFLICT (institution_id, code) DO UPDATE
         SET name = EXCLUDED.name,
             description = EXCLUDED.description,
             module_key = EXCLUDED.module_key,
             is_active = TRUE,
             updated_at = NOW()
       RETURNING *;`,
      [auth.tenantId, rawCode, name, description, moduleKey]
    );

    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'rbac',
      action: 'DEPARTMENT_UPSERTED',
      entity: 'departments',
      entityId: inserted[0]?.id,
      details: `Saved department "${name}" (${rawCode})`,
    });

    return NextResponse.json({ success: true, department: inserted[0] }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to create department' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
