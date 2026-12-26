import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { isValidUUID } from '@/lib/tenant';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';
const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' };

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'finance',
    permission: 'finance:view',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400, headers: PRIVATE_HEADERS });
  }

  try {
    const discounts = await query(
      `SELECT d.*, s.full_name AS student_name, s.student_code, s.class_grade
       FROM fee_discounts d
       JOIN institutional_students s ON s.id = d.student_id
       WHERE d.institution_id = $1::uuid
       ORDER BY d.created_at DESC
       LIMIT 200;`,
      [auth.tenantId]
    );
    return NextResponse.json({ success: true, discounts }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load discounts' }, { status: getHttpErrorStatus(error), headers: PRIVATE_HEADERS });
  }
}

export async function POST(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'finance',
    permission: 'finance:create',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400, headers: PRIVATE_HEADERS });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const studentId = String(body.student_id || '').trim();
    const title = String(body.title || '').trim();
    const discountType = ['fixed', 'percentage', 'scholarship'].includes(String(body.discount_type))
      ? String(body.discount_type)
      : 'fixed';
    const value = Number(body.value);

    if (!isValidUUID(studentId) || !title || !Number.isFinite(value) || value <= 0) {
      return NextResponse.json({ success: false, error: 'Valid student_id, title, and positive value are required' }, { status: 400, headers: PRIVATE_HEADERS });
    }
    if (discountType === 'percentage' && value > 100) {
      return NextResponse.json({ success: false, error: 'Percentage discount cannot exceed 100%' }, { status: 400, headers: PRIVATE_HEADERS });
    }

    const stuRows = await query<{ id: string; full_name: string; fee_amount_due: number | string }>(
      `SELECT id, full_name, COALESCE(fee_amount_due, 0) AS fee_amount_due
       FROM institutional_students
       WHERE id = $1::uuid AND institution_id = $2::uuid AND deleted_at IS NULL LIMIT 1;`,
      [studentId, auth.tenantId]
    );
    if (!stuRows.length) {
      return NextResponse.json({ success: false, error: 'Student not found' }, { status: 404, headers: PRIVATE_HEADERS });
    }

    const due = Number(stuRows[0].fee_amount_due || 0);
    const computedAmount = discountType === 'percentage' ? Math.round((due * value) / 100) : value;

    const approvalRows = await query<{ id: string }>(
      `INSERT INTO approval_requests
         (institution_id, module_key, entity_type, entity_id, action_type, title, payload,
          status, requested_by_id, requested_by_name, requested_by_role)
       VALUES ($1::uuid, 'finance', 'fee_discounts', $2, 'apply_discount', $3, $4::jsonb,
               'pending', $5, $6, $7)
       RETURNING id;`,
      [
        auth.tenantId,
        studentId,
        `Fee discount "${title}" (₹${computedAmount}) for ${stuRows[0].full_name}`,
        JSON.stringify({ studentId, title, discountType, value, computedAmount }),
        auth.actor.userId,
        auth.actor.name || auth.actor.email,
        auth.actor.role,
      ]
    );

    const inserted = await query(
      `INSERT INTO fee_discounts
         (institution_id, student_id, title, discount_type, value, computed_amount, reason, status, approval_request_id, requested_by)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, 'pending', $8::uuid, $9)
       RETURNING *;`,
      [
        auth.tenantId,
        studentId,
        title,
        discountType,
        value,
        computedAmount,
        body.reason ? String(body.reason).trim() : null,
        approvalRows[0]?.id || null,
        auth.actor.userId,
      ]
    );

    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'finance',
      action: 'FEE_DISCOUNT_REQUESTED',
      entity: 'fee_discounts',
      entityId: inserted[0]?.id,
      details: `Requested ${discountType} discount "${title}" (₹${computedAmount}) for ${stuRows[0].full_name}`,
    });

    return NextResponse.json({ success: true, discount: inserted[0] }, { status: 201, headers: PRIVATE_HEADERS });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to create discount request' }, { status: getHttpErrorStatus(error), headers: PRIVATE_HEADERS });
  }
}
