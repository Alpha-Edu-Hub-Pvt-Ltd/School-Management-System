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
    const refunds = await query(
      `SELECT r.*, s.full_name AS student_name, s.student_code, s.class_grade
       FROM fee_refund_requests r
       JOIN institutional_students s ON s.id = r.student_id
       WHERE r.institution_id = $1::uuid
       ORDER BY r.created_at DESC
       LIMIT 200;`,
      [auth.tenantId]
    );
    return NextResponse.json({ success: true, refunds }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load refunds' }, { status: getHttpErrorStatus(error), headers: PRIVATE_HEADERS });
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
    const amount = Number(body.amount);
    const reason = String(body.reason || '').trim();
    const receiptId = body.receipt_id && isValidUUID(String(body.receipt_id)) ? String(body.receipt_id) : null;

    if (!isValidUUID(studentId) || !Number.isFinite(amount) || amount <= 0 || !reason) {
      return NextResponse.json({ success: false, error: 'Valid student_id, positive amount, and reason are required' }, { status: 400, headers: PRIVATE_HEADERS });
    }

    const stuRows = await query<{ id: string; full_name: string; fee_amount_paid: number | string }>(
      `SELECT id, full_name, COALESCE(fee_amount_paid, 0) AS fee_amount_paid
       FROM institutional_students
       WHERE id = $1::uuid AND institution_id = $2::uuid AND deleted_at IS NULL LIMIT 1;`,
      [studentId, auth.tenantId]
    );
    if (!stuRows.length) {
      return NextResponse.json({ success: false, error: 'Student not found' }, { status: 404, headers: PRIVATE_HEADERS });
    }
    if (amount > Number(stuRows[0].fee_amount_paid || 0)) {
      return NextResponse.json(
        { success: false, error: 'Refund amount cannot exceed total amount paid by student.' },
        { status: 400, headers: PRIVATE_HEADERS }
      );
    }

    const approvalRows = await query<{ id: string }>(
      `INSERT INTO approval_requests
         (institution_id, module_key, entity_type, entity_id, action_type, title, payload,
          status, requested_by_id, requested_by_name, requested_by_role)
       VALUES ($1::uuid, 'finance', 'fee_refund_requests', $2, 'approve_refund', $3, $4::jsonb,
               'pending', $5, $6, $7)
       RETURNING id;`,
      [
        auth.tenantId,
        studentId,
        `Fee refund ₹${amount} for ${stuRows[0].full_name}`,
        JSON.stringify({ studentId, receiptId, amount, reason }),
        auth.actor.userId,
        auth.actor.name || auth.actor.email,
        auth.actor.role,
      ]
    );

    const inserted = await query(
      `INSERT INTO fee_refund_requests
         (institution_id, student_id, receipt_id, receipt_number, amount, reason, refund_mode, status, approval_request_id, requested_by)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, 'pending', $8::uuid, $9)
       RETURNING *;`,
      [
        auth.tenantId,
        studentId,
        receiptId,
        body.receipt_number ? String(body.receipt_number).trim() : null,
        amount,
        reason,
        String(body.refund_mode || 'bank_transfer'),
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
      action: 'FEE_REFUND_REQUESTED',
      entity: 'fee_refund_requests',
      entityId: inserted[0]?.id,
      severity: 'warning',
      details: `Requested refund ₹${amount} for ${stuRows[0].full_name} — ${reason}`,
    });

    return NextResponse.json({ success: true, refund: inserted[0] }, { status: 201, headers: PRIVATE_HEADERS });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to submit refund request' }, { status: getHttpErrorStatus(error), headers: PRIVATE_HEADERS });
  }
}
