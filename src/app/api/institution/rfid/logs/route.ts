import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
    });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const [punches, auditEvents] = await Promise.all([
      query(
        `SELECT id, card_uid, holder_type, holder_id, holder_name, holder_code,
                source, location, direction, punched_at
         FROM institutional_punch_logs
         WHERE institution_id = $1
         ORDER BY punched_at DESC
         LIMIT 200;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at
         FROM audit_logs
         WHERE (entity = 'rfid' OR action LIKE 'RFID%' OR action LIKE 'NFC%' OR action LIKE 'PUNCH%')
           AND (entity_id = $1 OR entity_id IS NULL)
         ORDER BY created_at DESC
         LIMIT 200;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    return NextResponse.json({
      success: true,
      punches,
      auditEvents,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load RFID logs.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
