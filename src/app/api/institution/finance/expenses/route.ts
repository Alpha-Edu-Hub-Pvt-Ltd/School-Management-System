import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

const ALLOWED_STATUS = new Set(['PENDING', 'APPROVED', 'PAID', 'REJECTED']);

function isPrincipalActor(role: string): boolean {
  return role === 'institution_admin' || role === 'super_admin';
}

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
      allowFinance: true,
    });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const rows = await query(
      `SELECT id, voucher_number, category, title, vendor_name, amount, payment_mode,
              TO_CHAR(expense_date, 'YYYY-MM-DD') AS expense_date, status, reference_no, notes,
              recorded_by_name, approved_by, created_at
       FROM institutional_finance_expenses
       WHERE institution_id = $1
       ORDER BY expense_date DESC, created_at DESC
       LIMIT 250;`,
      [instId]
    );

    const categoryTotals = await query(
      `SELECT category,
              COUNT(*)::int AS count,
              COALESCE(SUM(CASE WHEN status IN ('APPROVED', 'PAID') THEN amount ELSE 0 END), 0)::numeric AS total
       FROM institutional_finance_expenses
       WHERE institution_id = $1
       GROUP BY category
       ORDER BY total DESC;`,
      [instId]
    );

    return NextResponse.json({
      success: true,
      expenses: rows.map((r: any) => ({ ...r, amount: Number(r.amount || 0) })),
      categoryTotals: categoryTotals.map((c: any) => ({
        category: c.category,
        count: Number(c.count || 0),
        total: Number(c.total || 0),
      })),
    });
  } catch (error: any) {
    console.error('[FINANCE EXPENSES GET ERROR]:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load expenses' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
      allowFinance: true,
    });
    if (!auth.ok) return auth.response;
    const { instId, actor } = auth;

    const body = await request.json();
    const category = String(body.category || '').trim() || 'Other';
    const title = String(body.title || '').trim();
    const vendorName = String(body.vendor_name || '').trim() || null;
    const amount = Number(body.amount);
    const paymentMode = String(body.payment_mode || 'BANK_TRANSFER').trim();
    const expenseDate = String(body.expense_date || '').trim() || new Date().toISOString().slice(0, 10);
    const isPrincipal = isPrincipalActor(actor.role);
    const requestedStatus = String(body.status || 'PENDING').toUpperCase();
    // Maker-Checker: Finance/Accountant can only initiate PENDING vouchers; only Principal can create pre-approved/paid payouts.
    const status = isPrincipal && ALLOWED_STATUS.has(requestedStatus) ? requestedStatus : 'PENDING';
    const approvedBy =
      isPrincipal && (status === 'APPROVED' || status === 'PAID')
        ? actor.name || actor.email
        : null;
    const referenceNo = String(body.reference_no || '').trim() || null;
    const notes = String(body.notes || '').trim() || null;

    if (!title || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { success: false, error: 'Expense title and a positive amount are required.' },
        { status: 400 }
      );
    }

    const ym = expenseDate.slice(0, 7).replace('-', '');
    const countRows = await query(
      `SELECT COUNT(*)::int AS cnt FROM institutional_finance_expenses WHERE institution_id = $1;`,
      [instId]
    );
    const seq = Number(countRows[0]?.cnt || 0) + 1;
    const voucherNumber =
      String(body.voucher_number || '').trim() ||
      `EXP-${ym}-${String(seq).padStart(3, '0')}-${Math.floor(100 + Math.random() * 899)}`;

    const inserted = await query(
      `INSERT INTO institutional_finance_expenses (
         institution_id, voucher_number, category, title, vendor_name, amount,
         payment_mode, expense_date, status, reference_no, notes,
         recorded_by, recorded_by_name, approved_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date, $9, $10, $11, $12, $13, $14)
       RETURNING id, voucher_number, category, title, vendor_name, amount, payment_mode,
                 TO_CHAR(expense_date, 'YYYY-MM-DD') AS expense_date, status, reference_no, notes,
                 recorded_by_name, approved_by, created_at;`,
      [
        instId,
        voucherNumber,
        category,
        title,
        vendorName,
        amount,
        paymentMode,
        expenseDate,
        status,
        referenceNo,
        notes,
        isValidUUID(actor.userId) ? actor.userId : null,
        actor.name || actor.email,
        approvedBy,
      ]
    );

    return NextResponse.json({
      success: true,
      expense: { ...inserted[0], amount: Number(inserted[0].amount || 0) },
    });
  } catch (error: any) {
    console.error('[FINANCE EXPENSES POST ERROR]:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to record expense' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
      allowFinance: true,
    });
    if (!auth.ok) return auth.response;
    const { instId, actor } = auth;

    const body = await request.json();
    const id = String(body.id || '').trim();
    const status = String(body.status || '').trim().toUpperCase();

    if (!isValidUUID(id) || !ALLOWED_STATUS.has(status)) {
      return NextResponse.json(
        { success: false, error: 'Valid voucher ID and status are required.' },
        { status: 400 }
      );
    }

    if (!isPrincipalActor(actor.role) && ['APPROVED', 'PAID', 'REJECTED'].includes(status)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Principal approval is required before approving, rejecting, or confirming outflow.',
        },
        { status: 403 }
      );
    }

    const existingRows = await query<{ status: string; voucher_number: string; title: string; amount: string }>(
      `SELECT status, voucher_number, title, amount::text FROM institutional_finance_expenses WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
      [id, instId]
    );
    if (existingRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Voucher not found.' }, { status: 404 });
    }

    const updated = await query(
      `UPDATE institutional_finance_expenses
       SET status = $1,
           approved_by = CASE WHEN $1 IN ('APPROVED', 'PAID') THEN COALESCE(NULLIF($4, ''), approved_by) ELSE approved_by END,
           updated_at = NOW()
       WHERE id = $2 AND institution_id = $3
       RETURNING id, status, approved_by;`,
      [status, id, instId, actor.name || actor.email]
    );

    await query(
      `INSERT INTO audit_logs (id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at)
       VALUES ($1, $2, $3, $4, 'expense', $5, $6, $7, NOW());`,
      [
        randomUUID(),
        actor.name || 'Campus Principal',
        actor.email || 'principal@alphaeduhub.in',
        `EXPENSE_${status}`,
        instId,
        `[${instId}] ${existingRows[0].voucher_number} (${existingRows[0].title}, ₹${existingRows[0].amount}) marked ${status}`,
        status === 'REJECTED' ? 'warning' : 'info',
      ]
    ).catch(() => {});

    return NextResponse.json({ success: true, expense: updated[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update voucher' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
      allowFinance: true,
    });
    if (!auth.ok) return auth.response;
    const { instId, actor } = auth;

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid voucher ID is required.' }, { status: 400 });
    }

    const existing = await query<{ status: string }>(
      `SELECT status FROM institutional_finance_expenses WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
      [id, instId]
    );
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: 'Voucher not found.' }, { status: 404 });
    }
    if (!isPrincipalActor(actor.role) && existing[0].status !== 'PENDING') {
      return NextResponse.json(
        { success: false, error: 'Only Principal can delete approved or paid vouchers.' },
        { status: 403 }
      );
    }

    await query(
      `DELETE FROM institutional_finance_expenses WHERE id = $1 AND institution_id = $2 RETURNING id;`,
      [id, instId]
    );

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to delete voucher' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
