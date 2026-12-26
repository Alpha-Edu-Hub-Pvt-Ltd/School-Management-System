import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'finance',
    permission: 'finance:view',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const handoffs = await query(
      `SELECT a.id, a.application_number, a.admission_number, a.student_name,
              a.target_class_grade, a.parent_name, a.parent_phone,
              a.enrolled_student_id, a.finance_fee_due, a.finance_handoff_status, a.updated_at
       FROM admission_applications a
       WHERE a.institution_id = $1::uuid
         AND a.stage = 'enrolled'
         AND a.finance_handoff_status = 'queued'
       ORDER BY a.updated_at DESC
       LIMIT 100;`,
      [auth.tenantId]
    );
    return NextResponse.json({ success: true, handoffs }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load admission handoffs' }, { status: getHttpErrorStatus(error) });
  }
}

export async function POST(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'finance',
    permission: 'finance:edit',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const applicationId = String(body.application_id || '').trim();
    if (!isValidUUID(applicationId)) {
      return NextResponse.json({ success: false, error: 'Valid application_id UUID required' }, { status: 400 });
    }
    const updated = await query(
      `UPDATE admission_applications
       SET finance_handoff_status = 'completed', updated_at = NOW()
       WHERE id = $1::uuid AND institution_id = $2::uuid AND finance_handoff_status = 'queued'
       RETURNING id, admission_number, finance_handoff_status;`,
      [applicationId, auth.tenantId]
    );
    if (!updated.length) {
      return NextResponse.json({ success: false, error: 'Queued handoff not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, handoff: updated[0] });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to complete handoff' }, { status: getHttpErrorStatus(error) });
  }
}
