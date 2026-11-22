import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { formatTimeAgo } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const logs = await query(`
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
      { status: 500 }
    );
  }
}
