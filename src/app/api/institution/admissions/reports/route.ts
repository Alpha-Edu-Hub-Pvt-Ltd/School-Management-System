import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'admissions',
    permission: 'admissions:view',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const [byStage, bySource, handoff] = await Promise.all([
      query(
        `SELECT stage, COUNT(*)::int AS count
         FROM admission_applications
         WHERE institution_id = $1::uuid AND deleted_at IS NULL
         GROUP BY stage;`,
        [auth.tenantId]
      ),
      query(
        `SELECT source, COUNT(*)::int AS count
         FROM admission_applications
         WHERE institution_id = $1::uuid AND deleted_at IS NULL
         GROUP BY source;`,
        [auth.tenantId]
      ),
      query(
        `SELECT finance_handoff_status, COUNT(*)::int AS count, COALESCE(SUM(finance_fee_due), 0)::numeric AS total_fee_due
         FROM admission_applications
         WHERE institution_id = $1::uuid AND deleted_at IS NULL AND stage = 'enrolled'
         GROUP BY finance_handoff_status;`,
        [auth.tenantId]
      ),
    ]);

    return NextResponse.json({
      success: true,
      report: { byStage, bySource, financeHandoff: handoff },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to load admissions report' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
