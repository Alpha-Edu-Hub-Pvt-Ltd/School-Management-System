import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { formatTimeAgo } from '@/lib/utils';
import { requireSuperAdminOrInstitutionAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireSuperAdminOrInstitutionAdmin(request, undefined, {
    platformPermission: 'audit:read',
  });
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const requestedInstId = (searchParams.get('institutionId') || '').trim();

    // Super Admin can view global or filtered audit logs; Institution Admin is strictly scoped to own tenantId
    const scopedTenantId = auth.actor.isSuperAdmin
      ? requestedInstId || null
      : auth.actor.tenantId;

    const logs = scopedTenantId
      ? await query(
          `
          SELECT id, actor_name, actor_email, action, entity, entity_id, details, ip_address, severity, created_at
          FROM audit_logs
          WHERE entity_id = $1 OR details ILIKE $2
          ORDER BY created_at DESC
          LIMIT 50;
        `,
          [scopedTenantId, `%[${scopedTenantId}]%`]
        )
      : await query(`
          SELECT id, actor_name, actor_email, action, entity, entity_id, details, ip_address, severity, created_at
          FROM audit_logs
          ORDER BY created_at DESC
          LIMIT 50;
        `);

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
