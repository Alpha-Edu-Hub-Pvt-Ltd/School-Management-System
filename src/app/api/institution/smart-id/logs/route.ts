import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'smart_id',
    permission: 'smart_id:view',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const logs = await query(
      `SELECT l.id, l.card_id, l.student_id, l.scanner_user_id, l.scanner_role,
              l.scan_purpose, l.outcome, l.scanned_at,
              c.card_number, s.full_name AS student_name
       FROM id_card_scan_logs l
       LEFT JOIN student_id_cards c ON c.id = l.card_id
       LEFT JOIN institutional_students s ON s.id = l.student_id
       WHERE l.institution_id = $1::uuid
       ORDER BY l.scanned_at DESC
       LIMIT 200;`,
      [auth.tenantId]
    );
    return NextResponse.json({ success: true, logs }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load scan logs' }, { status: getHttpErrorStatus(error) });
  }
}
