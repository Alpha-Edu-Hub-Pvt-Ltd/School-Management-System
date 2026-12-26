import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { formatTimeAgo } from '@/lib/utils';
import { isValidUUID } from '@/lib/tenant';
import { requireSuperAdminOrInstitutionAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireSuperAdminOrInstitutionAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const requestedInstId = (searchParams.get('institutionId') || '').trim();
    const moduleFilter = (searchParams.get('module') || '').trim() || null;

    if (requestedInstId && !isValidUUID(requestedInstId)) {
      return NextResponse.json({ success: false, error: 'Invalid institutionId UUID' }, { status: 400 });
    }

    // Super Admin can view global or filtered audit logs; Institution Admin is strictly scoped to own tenantId
    const scopedTenantId = auth.actor.isSuperAdmin
      ? requestedInstId || null
      : auth.actor.tenantId;

    if (!auth.actor.isSuperAdmin && (!scopedTenantId || !isValidUUID(scopedTenantId))) {
      return NextResponse.json({ success: false, error: 'Forbidden: Verified institution context required.' }, { status: 403 });
    }

    const limit = Math.min(200, Math.max(10, Number(searchParams.get('limit')) || 50));

    let logs: any[];
    try {
      logs = scopedTenantId
        ? await query(
            `SELECT id, actor_name, actor_email, actor_role, action, entity, entity_id,
                    module_key, details, ip_address, severity, metadata, created_at
             FROM audit_logs
             WHERE (institution_id = $1::uuid OR entity_id = $2)
               AND ($3::text IS NULL OR module_key = $3)
             ORDER BY created_at DESC
             LIMIT $4;`,
            [scopedTenantId, scopedTenantId, moduleFilter, limit]
          )
        : await query(
            `SELECT id, actor_name, actor_email, actor_role, action, entity, entity_id,
                    module_key, details, ip_address, severity, metadata, created_at
             FROM audit_logs
             WHERE ($1::text IS NULL OR module_key = $1)
             ORDER BY created_at DESC
             LIMIT $2;`,
            [moduleFilter, limit]
          );
    } catch (err: any) {
      if (err?.code === '42703') {
        logs = scopedTenantId
          ? await query(
              `SELECT id, actor_name, actor_email, action, entity, entity_id, details, ip_address, severity, created_at
               FROM audit_logs
               WHERE entity_id = $1
               ORDER BY created_at DESC
               LIMIT $2;`,
              [scopedTenantId, limit]
            )
          : await query(
              `SELECT id, actor_name, actor_email, action, entity, entity_id, details, ip_address, severity, created_at
               FROM audit_logs
               ORDER BY created_at DESC
               LIMIT $1;`,
              [limit]
            );
      } else {
        throw err;
      }
    }

    const formatted = logs.map((l) => ({
      ...l,
      time_ago: formatTimeAgo(l.created_at),
    }));

    return NextResponse.json({ success: true, logs: formatted });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch audit logs' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
